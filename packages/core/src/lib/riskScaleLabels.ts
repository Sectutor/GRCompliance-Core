import { storedScaleChoice } from "./riskCalculations";
import { scaleNameLabel } from "@/i18n/enumLabels";

/**
 * Likelihood and impact choice labels.
 * A named level on the client's riskSettings criteria replaces the translated
 * fallback. A missing row, an empty list, or a blank name keeps the fallback.
 * The select value stays "1"–"5", so a saved score does not change.
 */

export interface ScaleCriterion {
    level?: number | null;
    name?: string | null;
}

export interface ScaleChoice {
    value: string;
    label: string;
    /** True when this label came from the client's criteria, not the fallback. */
    fromCriteria: boolean;
}

export function scaleChoices(
    criteria: ScaleCriterion[] | null | undefined,
    fallbacks: string[],
    kind?: "likelihood" | "impact",
): ScaleChoice[] {
    const byLevel = new Map<number, string>();
    for (const row of criteria ?? []) {
        const level = Number(row?.level);
        const name = String(row?.name ?? "").trim();
        if (!Number.isInteger(level) || level < 1 || level > 5 || !name) continue;
        if (!byLevel.has(level)) byLevel.set(level, name);
    }
    return [1, 2, 3, 4, 5].map((level, index) => {
        const custom = byLevel.get(level);
        return {
            value: String(level),
            label: custom ? (kind ? scaleNameLabel(custom, kind) : custom) : (fallbacks[index] || String(level)),
            fromCriteria: Boolean(custom),
        };
    });
}

function namedLevel(stored: string, criteria: ScaleCriterion[] | null | undefined): number | null {
    const match = (criteria ?? []).find((row) => String(row?.name ?? "").trim().toLowerCase() === stored.toLowerCase());
    const level = Number(match?.level);
    return Number.isInteger(level) && level >= 1 && level <= 5 ? level : null;
}

/** Criteria name for a stored likelihood or impact, or null when the client has no name for it. */
export function criteriaScaleName(
    stored: unknown,
    kind: "likelihood" | "impact",
    criteria: ScaleCriterion[] | null | undefined,
): string | null {
    const raw = stored == null ? "" : String(stored).trim();
    if (!raw) return null;
    const level = namedLevel(raw, criteria) ?? Number(storedScaleChoice(raw, kind) || 0);
    if (level < 1 || level > 5) return null;
    const name = (criteria ?? []).find((row) => Number(row?.level) === level);
    const text = String(name?.name ?? "").trim();
    return text || null;
}

/**
 * Register cell text. A criteria name replaces the raw stored token.
 * Without one, the stored token is returned unchanged.
 */
export function displayScaleValue(
    stored: unknown,
    kind: "likelihood" | "impact",
    criteria: ScaleCriterion[] | null | undefined,
): string {
    const raw = stored == null ? "" : String(stored).trim();
    if (!raw) return "";
    return scaleNameLabel(criteriaScaleName(stored, kind, criteria) || raw, kind);
}

export function criteriaFromChoices(choices: ScaleChoice[]): ScaleCriterion[] {
    return choices
        .filter((choice) => choice.fromCriteria)
        .map((choice) => ({ level: Number(choice.value), name: choice.label }));
}
