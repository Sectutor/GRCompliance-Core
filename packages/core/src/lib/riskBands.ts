/**
 * Score bands for a 1–25 likelihood × impact product.
 *
 * The product default is the existing five-band scale:
 *   Low 1–3, Medium 4–7, High 8–14, Very High 15–19, Critical 20–25.
 * A client's riskSettings.riskAppetite replaces that only when it states a
 * contiguous 1–25 scale with no gaps: four bands (Low, Medium, High, Critical)
 * or five (plus Very High). Anything else keeps the default. LaTorre's
 * statement is the four-band scale Low 1–4, Medium 5–9, High 10–15, Critical 16–25.
 */

export type RiskBandName = "Low" | "Medium" | "High" | "Very High" | "Critical";

export interface RiskBandThresholds {
    /** Inclusive maximum score that is still Low. */
    lowMax: number;
    /** Inclusive maximum score that is still Medium. */
    mediumMax: number;
    /** Inclusive maximum score that is still High. */
    highMax: number;
    /** Inclusive maximum of Very High. Null means the scale has no Very High band. */
    veryHighMax: number | null;
}

export const DEFAULT_RISK_BAND_THRESHOLDS: RiskBandThresholds = {
    lowMax: 3,
    mediumMax: 7,
    highMax: 14,
    veryHighMax: 19,
};

const BAND_RANGE = /\b(very high|low|medium|high|critical)\s*\(\s*(\d+)\s*[\u2013\u2014-]\s*(\d+)\s*\)/gi;

export type RiskBandLog = (message: string) => void;

const DEFAULT_LOG: RiskBandLog = (message) => {
    console.warn(message);
};

const BAND_FALLBACK = "[riskBands] appetite ranges are not a contiguous 1–25 scale; using default bands";

/** One warning per tenant (or per appetite text when no client id is known) for this process. */
const warnedAppetite = new Set<string>();

interface ParsedRange {
    min: number;
    max: number;
}

function parseRanges(text: string): { ranges: Map<string, ParsedRange>; invalid: boolean } {
    const ranges = new Map<string, ParsedRange>();
    for (const match of text.matchAll(BAND_RANGE)) {
        const name = match[1].toLowerCase();
        const min = Number(match[2]);
        const max = Number(match[3]);
        if (!Number.isInteger(min) || !Number.isInteger(max) || min > max || ranges.has(name)) {
            return { ranges, invalid: true };
        }
        ranges.set(name, { min, max });
    }
    return { ranges, invalid: false };
}

function warnOnce(
    settings: { clientId?: number | null } | null | undefined,
    text: string,
    log: RiskBandLog,
): void {
    const key = `${settings?.clientId ?? "na"}:${text}`;
    if (warnedAppetite.has(key)) return;
    warnedAppetite.add(key);
    log(BAND_FALLBACK);
}

function contiguous(parts: ParsedRange[]): boolean {
    if (parts.length === 0 || parts[0].min !== 1) return false;
    for (const part of parts) {
        if (part.min < 1 || part.max > 25 || part.min > part.max) return false;
    }
    for (let index = 1; index < parts.length; index += 1) {
        if (parts[index].min !== parts[index - 1].max + 1) return false;
    }
    return parts[parts.length - 1].max === 25;
}

/**
 * Read band cutoffs from a riskSettings appetite statement.
 * A prose statement with no ranges keeps the default and is not logged.
 * Duplicate names, reversed ranges, gaps, or a scale that is not 1–25 are
 * logged once per tenant for this process, and the default scale is used.
 * Pass clientId on the settings object so two tenants do not share a warning.
 */
export function bandThresholdsFromSettings(
    settings?: { riskAppetite?: string | null; clientId?: number | null } | null,
    log: RiskBandLog = DEFAULT_LOG,
): RiskBandThresholds {
    const text = settings?.riskAppetite;
    if (!text || typeof text !== "string" || !text.trim()) return DEFAULT_RISK_BAND_THRESHOLDS;
    const parsed = parseRanges(text);
    if (parsed.invalid) {
        warnOnce(settings, text, log);
        return DEFAULT_RISK_BAND_THRESHOLDS;
    }
    const found = parsed.ranges;
    if (found.size === 0) return DEFAULT_RISK_BAND_THRESHOLDS;

    const low = found.get("low");
    const medium = found.get("medium");
    const high = found.get("high");
    const veryHigh = found.get("very high");
    const critical = found.get("critical");
    const names = ["low", "medium", "high", "very high", "critical"].filter((name) => found.has(name));
    const four = !veryHigh && names.length === 4 && low && medium && high && critical;
    const five = Boolean(veryHigh) && names.length === 5 && low && medium && high && veryHigh && critical;
    const parts = five && veryHigh
        ? [low!, medium!, high!, veryHigh, critical!]
        : four
            ? [low!, medium!, high!, critical!]
            : null;
    if (!parts || !contiguous(parts)) {
        warnOnce(settings, text, log);
        return DEFAULT_RISK_BAND_THRESHOLDS;
    }
    return {
        lowMax: low!.max,
        mediumMax: medium!.max,
        highMax: high!.max,
        veryHighMax: five && veryHigh ? veryHigh.max : null,
    };
}

/** A partial set (a missing cutoff) is not a scale. Callers then keep the product default. */
function resolveThresholds(thresholds?: Partial<RiskBandThresholds> | null): RiskBandThresholds {
    if (!thresholds) return DEFAULT_RISK_BAND_THRESHOLDS;
    const lowMax = Number(thresholds.lowMax);
    const mediumMax = Number(thresholds.mediumMax);
    const highMax = Number(thresholds.highMax);
    if (!Number.isFinite(lowMax) || !Number.isFinite(mediumMax) || !Number.isFinite(highMax)) {
        return DEFAULT_RISK_BAND_THRESHOLDS;
    }
    if (thresholds.veryHighMax == null) return { lowMax, mediumMax, highMax, veryHighMax: null };
    const veryHighMax = Number(thresholds.veryHighMax);
    if (!Number.isFinite(veryHighMax)) return DEFAULT_RISK_BAND_THRESHOLDS;
    return { lowMax, mediumMax, highMax, veryHighMax };
}

export function scoreToRiskBand(
    score: number,
    thresholds?: Partial<RiskBandThresholds> | null,
): RiskBandName {
    const bands = resolveThresholds(thresholds);
    const value = Number(score);
    if (!Number.isFinite(value) || value <= bands.lowMax) return "Low";
    if (value <= bands.mediumMax) return "Medium";
    if (value <= bands.highMax) return "High";
    if (bands.veryHighMax != null && value <= bands.veryHighMax) return "Very High";
    return "Critical";
}

export function isHighOrCriticalBand(band: RiskBandName): boolean {
    return band === "High" || band === "Very High" || band === "Critical";
}

export type RiskBandTone = "low" | "medium" | "high" | "very-high" | "critical";

export function riskBandTone(
    score: number,
    thresholds?: Partial<RiskBandThresholds> | null,
): RiskBandTone {
    const band = scoreToRiskBand(score, thresholds);
    if (band === "Very High") return "very-high";
    return band.toLowerCase() as RiskBandTone;
}

export interface RiskBandRange {
    band: RiskBandName;
    tone: RiskBandTone;
    min: number;
    max: number;
}

/** Inclusive ranges for a legend. Low starts at 1. Critical ends at 25. */
export function riskBandRanges(thresholds?: Partial<RiskBandThresholds> | null): RiskBandRange[] {
    const bands = resolveThresholds(thresholds);
    const ranges: RiskBandRange[] = [
        { band: "Low", tone: "low", min: 1, max: bands.lowMax },
        { band: "Medium", tone: "medium", min: bands.lowMax + 1, max: bands.mediumMax },
        { band: "High", tone: "high", min: bands.mediumMax + 1, max: bands.highMax },
    ];
    if (bands.veryHighMax != null) {
        ranges.push({ band: "Very High", tone: "very-high", min: bands.highMax + 1, max: bands.veryHighMax });
        ranges.push({ band: "Critical", tone: "critical", min: bands.veryHighMax + 1, max: 25 });
    } else {
        ranges.push({ band: "Critical", tone: "critical", min: bands.highMax + 1, max: 25 });
    }
    return ranges;
}
