/**
 * Risk Calculation Utilities
 * Provides automated residual risk calculation based on inherent risk and control effectiveness
 */

import { isHighOrCriticalBand, scoreToRiskBand, type RiskBandThresholds } from "./riskBands";

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Very High' | 'Critical';

// Support both database format (effective, partially_effective, ineffective) 
// and UI format (Effective, Partially Effective, Ineffective)
export type ControlEffectiveness = 'effective' | 'partially_effective' | 'ineffective' | 'Effective' | 'Partially Effective' | 'Ineffective' | '';

/**
 * Map risk levels to numeric scores for calculation (1-5 scale)
 */
const RISK_SCORES: Record<RiskLevel, number> = {
    'Low': 1,
    'Medium': 2,
    'High': 3,
    'Very High': 4,
    'Critical': 5,
};

/**
 * Map control effectiveness to reduction values (percentage-based for 1-25 scale)
 * Effective: 40% reduction, Partially Effective: 20% reduction, Ineffective: 0%
 */
const CONTROL_REDUCTION: Record<string, number> = {
    'effective': 0.40,
    'partially_effective': 0.20,
    'ineffective': 0,
    'Effective': 0.40,
    'Partially Effective': 0.20,
    'Ineffective': 0,
    '': 0,
};

/**
 * Normalize control effectiveness to handle both DB and UI formats
 */
export function normalizeControlEffectiveness(value: string | null | undefined): string {
    if (!value) return '';
    
    const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (normalized === 'effective' || normalized === 'partially_effective' || normalized === 'ineffective') {
        return normalized;
    }
    // Fallback: try original value
    if (value in CONTROL_REDUCTION) {
        return value;
    }
    return '';
}

/**
 * Safely convert likelihood/impact to number (handles string values from VARCHAR fields)
 */
export function parseLikelihoodImpact(value: string | number | null | undefined): number {
    if (value === null || value === undefined || value === '') return 0;
    
    const num = typeof value === 'number' ? value : parseInt(String(value).trim(), 10);
    if (isNaN(num)) return 0;
    
    // Clamp to valid range (1-5)
    return Math.max(1, Math.min(5, num));
}

/**
 * Convert numeric score back to risk level
 */
export function scoreToRiskLevel(score: number): RiskLevel {
    if (score <= 1) return 'Low';
    if (score <= 2) return 'Medium';
    if (score <= 3) return 'High';
    if (score <= 4) return 'Very High';
    return 'Critical';
}

/**
 * Product default for a 1–25 score: Low 1–3, Medium 4–7, High 8–14,
 * Very High 15–19, Critical 20–25. A client appetite is applied by
 * scoreToRiskBand(score, thresholds), not by this helper.
 */
export function getMatrixScoreLevel(score: number): RiskLevel {
    return scoreToRiskBand(score);
}

/** "High, score: 8" — same band as the badge, not the 1–5 scale. */
export function formatMatrixScore(score: number): string {
    return `${getMatrixScoreLevel(score)}, score: ${score}`;
}

/**
 * Map a residual 1–25 score onto the 5×5 diagonal (likelihood = impact).
 * Multi-digit scores must not be read as their first digit ("15" → 1).
 */
export function residualScoreToScale(score: number | string | null | undefined): number {
    const s = typeof score === 'number' ? score : Number(score);
    if (!Number.isFinite(s) || s <= 0) return 0;
    if (s >= 20) return 5;
    if (s >= 12) return 4;
    if (s >= 8) return 3;
    if (s >= 4) return 2;
    return 1;
}

const RESIDUAL_LABEL_SCALE: Array<[RegExp, number]> = [
    [/critical|extreme|catastrophic/, 5],
    [/very high|almost certain/, 4],
    [/\bhigh\b|likely|major/, 3],
    [/medium|moderate|possible/, 2],
    [/low|unlikely|minor|rare|insignificant/, 1],
];

/**
 * Cell for the residual heat map. Prefers the numeric residual score.
 * A qualitative label is mapped by name. A numeric string is a score, not a 1–5 axis.
 */
export function residualHeatmapCell(assessment: {
    residualScore?: number | string | null;
    residualRisk?: string | number | null;
}): { likelihood: number; impact: number } | null {
    const fromScore = residualScoreToScale(assessment.residualScore);
    if (fromScore > 0) return { likelihood: fromScore, impact: fromScore };

    const raw = assessment.residualRisk;
    if (raw === null || raw === undefined || raw === '') return null;
    const label = String(raw).trim().toLowerCase();
    if (!label) return null;

    if (/^\d+(\.\d+)?$/.test(label)) {
        const scale = residualScoreToScale(Number(label));
        return scale > 0 ? { likelihood: scale, impact: scale } : null;
    }

    for (const [pattern, scale] of RESIDUAL_LABEL_SCALE) {
        if (pattern.test(label)) return { likelihood: scale, impact: scale };
    }
    return null;
}

/** "1 high risk" / "2 high risks". */
export function countNoun(count: number, singular: string, plural?: string): string {
    const n = Number.isFinite(count) ? count : 0;
    const word = n === 1 ? singular : (plural ?? `${singular}s`);
    return `${n} ${word}`;
}

/**
 * Calculate residual risk based on inherent risk and control effectiveness
 */
export function calculateResidualRisk(
    inherentRisk: RiskLevel | '',
    controlEffectiveness: ControlEffectiveness
): RiskLevel | '' {
    if (!inherentRisk) return '';

    const inherentScore = RISK_SCORES[inherentRisk];
    
    // Normalize control effectiveness and get reduction
    const normalizedEffectiveness = normalizeControlEffectiveness(controlEffectiveness);
    const reduction = CONTROL_REDUCTION[normalizedEffectiveness] || 0;

    // Calculate residual score using percentage-based reduction (minimum of 1)
    const residualScore = Math.max(1, Math.round(inherentScore * (1 - reduction)));

    return scoreToRiskLevel(residualScore);
}

/**
 * Calculate residual score (numeric) based on inherent score and control effectiveness
 * Uses percentage-based reduction for 1-25 scale
 */
export function calculateResidualScore(
    inherentScore: number,
    controlEffectiveness: ControlEffectiveness
): number {
    // Normalize the control effectiveness value
    const normalizedEffectiveness = normalizeControlEffectiveness(controlEffectiveness);
    const reduction = CONTROL_REDUCTION[normalizedEffectiveness] || 0;
    
    // Calculate residual score using percentage-based reduction (minimum of 1)
    const result = Math.max(1, Math.round(inherentScore * (1 - reduction)));
    
    return result;
}

/**
 * Calculate inherent score from likelihood and impact
 * @param likelihood - 1-5
 * @param impact - 1-5
 * @returns 1-25
 */
export function calculateInherentScore(likelihood: number, impact: number): number {
    return likelihood * impact;
}

/**
 * Get risk level color for UI display
 */
export function getRiskLevelColor(riskLevel: string): string {
    switch (riskLevel) {
        case 'Critical':
            return 'bg-red-800 text-white';
        case 'Very High':
            return 'bg-red-600 text-white';
        case 'High':
            return 'bg-orange-500 text-white';
        case 'Medium':
            return 'bg-amber-400 text-amber-950';
        case 'Low':
            return 'bg-green-600 text-white';
        default:
            return 'bg-gray-100 text-gray-800 dark:bg-slate-800 dark:text-slate-400';
    }
}

export function getRiskLevelTextColor(riskLevel: RiskLevel | ''): string {
    switch (riskLevel) {
        case 'Critical':
            return 'text-red-900';
        case 'Very High':
            return 'text-red-700';
        case 'High':
            return 'text-orange-700';
        case 'Medium':
            return 'text-amber-700';
        case 'Low':
            return 'text-green-700';
        default:
            return 'text-gray-900';
    }
}

/**
 * Calculate risk score (numeric) for sorting and filtering
 */
export function getRiskScore(riskLevel: RiskLevel | ''): number {
    return riskLevel ? RISK_SCORES[riskLevel] : 0;
}

/**
 * Axis used by the register heat map.
 * A leading digit 1–5 wins ("3", "4 - Likely"). Otherwise the English word band
 * matches the assessment editor: Low/Rare = 1 … Critical/Almost Certain = 5,
 * including negligible, minor, moderate, major and catastrophic.
 * Rows that do not land on an axis are unplaced and are not a high/critical cell.
 */
export function heatmapAxis(val: unknown): number {
    if (val === null || val === undefined || val === "") return 0;
    const strVal = String(val).toLowerCase().trim();
    if (!strVal) return 0;
    const leading = parseInt(strVal.charAt(0), 10);
    if (!Number.isNaN(leading) && leading >= 1 && leading <= 5) return leading;
    // Likelihood words match the assessment editor (storedScaleChoice).
    // "unlikely" is checked before "likely", and "almost certain" before "very high".
    if (/\brare\b/.test(strVal)) return 1;
    if (/\bunlikely\b/.test(strVal)) return 2;
    if (/\bpossible\b/.test(strVal)) return 3;
    if (/\blikely\b/.test(strVal)) return 4;
    if (/almost certain/.test(strVal)) return 5;
    if (/critical|extreme|catastrophic/.test(strVal)) return 5;
    if (/very high/.test(strVal)) return 4;
    if (/\bhigh\b|major/.test(strVal)) return 3;
    if (/medium|moderate/.test(strVal)) return 2;
    if (/low|minor|insignificant|negligible/.test(strVal)) return 1;
    return 0;
}

/** Likelihood × impact for a row the inherent heat map can place. 0 when either axis is missing. */
export function placedInherentProduct(row: { likelihood?: unknown; impact?: unknown }): number {
    const likelihood = heatmapAxis(row.likelihood);
    const impact = heatmapAxis(row.impact);
    if (likelihood <= 0 || impact <= 0) return 0;
    return likelihood * impact;
}

/**
 * The band shown on the register and in risk details.
 * A placed likelihood × impact wins over a stored label, so the two screens
 * cannot disagree. A stored score is used only when an axis is missing.
 */
export function displayInherentBand(
    row: { likelihood?: unknown; impact?: unknown; inherentScore?: number | null; inherentRisk?: string | null },
    thresholds?: Partial<RiskBandThresholds> | null,
): string {
    const product = placedInherentProduct(row);
    const storedScore = Number(row.inherentScore);
    const score = product > 0 ? product : (Number.isFinite(storedScore) && storedScore > 0 ? storedScore : 0);
    if (score > 0) return scoreToRiskBand(score, thresholds);
    return String(row.inherentRisk ?? "").trim();
}

/**
 * Score used for band counts. A placed likelihood × impact wins.
 * A row with no axes still uses a positive stored inherent score, so it
 * stays in the high/critical total instead of disappearing from the count.
 */
export function assessmentBandScore(row: {
    likelihood?: unknown;
    impact?: unknown;
    inherentScore?: unknown;
}): number {
    const placed = placedInherentProduct(row);
    if (placed > 0) return placed;
    const stored = Number(row.inherentScore);
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
}

const LIKELIHOOD_CHOICE: Record<string, string> = {
    rare: "1",
    unlikely: "2",
    possible: "3",
    likely: "4",
    "almost certain": "5",
};

const IMPACT_CHOICE: Record<string, string> = {
    negligible: "1",
    insignificant: "1",
    minor: "1",
    low: "1",
    moderate: "2",
    medium: "2",
    major: "3",
    high: "3",
    "very high": "4",
    extreme: "5",
    catastrophic: "5",
    critical: "5",
};

/**
 * Value for the analysis-tab likelihood/impact selects.
 * Stored numbers ("3") and the English words the heat map places both become "1"–"5".
 * Empty input stays empty so a blank row is not given a score on view.
 */
export function storedScaleChoice(value: unknown, kind: "likelihood" | "impact"): string {
    if (value === null || value === undefined) return "";
    const raw = String(value).trim();
    if (!raw) return "";
    const numeric = raw.match(/^([1-5])\b/);
    if (numeric) return numeric[1];
    const table = kind === "likelihood" ? LIKELIHOOD_CHOICE : IMPACT_CHOICE;
    return table[raw.toLowerCase()] || "";
}

export interface InherentBandCounts {
    total: number;
    critical: number;
    veryHigh: number;
    high: number;
    medium: number;
    low: number;
    /** High, Very High, and Critical (default score >= 8). */
    highOrCritical: number;
    unplaced: number;
}

export function countInherentBands(
    rows: Array<{ likelihood?: unknown; impact?: unknown; inherentScore?: unknown }>,
    thresholds?: Partial<RiskBandThresholds> | null,
): InherentBandCounts {
    const counts: InherentBandCounts = {
        total: rows.length,
        critical: 0,
        veryHigh: 0,
        high: 0,
        medium: 0,
        low: 0,
        highOrCritical: 0,
        unplaced: 0,
    };
    for (const row of rows) {
        const placed = placedInherentProduct(row);
        const score = assessmentBandScore(row);
        if (placed <= 0) counts.unplaced += 1;
        if (score <= 0) continue;
        const level = scoreToRiskBand(score, thresholds);
        if (level === "Critical") counts.critical += 1;
        else if (level === "Very High") counts.veryHigh += 1;
        else if (level === "High") counts.high += 1;
        else if (level === "Medium") counts.medium += 1;
        else counts.low += 1;
        if (isHighOrCriticalBand(level)) counts.highOrCritical += 1;
    }
    return counts;
}

export function averageResidualScore(scores: Array<number | string | null | undefined>): number {
    const values = scores
        .map((score) => Number(score))
        .filter((score) => Number.isFinite(score) && score > 0);
    if (values.length === 0) return 0;
    return Math.round(values.reduce((sum, score) => sum + score, 0) / values.length);
}

function controlIdList(value: unknown): number[] {
    if (value == null || value === "") return [];
    let list: unknown = value;
    if (typeof value === "string") {
        try {
            list = JSON.parse(value);
        } catch {
            return [];
        }
    }
    if (!Array.isArray(list)) return [];
    return list.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0);
}

export interface RiskPosture {
    bands: InherentBandCounts;
    highOrCritical: number;
    avgResidualScore: number;
    linkedControlsCount: number;
    unmitigatedHighOrCritical: number;
}

/**
 * One definition for the risk dashboard, the ISO dashboard, the board summary,
 * the KRI cards and the Word report. High/critical is High, Very High or
 * Critical. A placed likelihood × impact wins. A row the map cannot place
 * still counts a positive stored inherent score. Thresholds come from the
 * client's riskSettings when the caller has them.
 */
export function riskPostureFromRows(input: {
    assessments: Array<{
        id?: number | null;
        likelihood?: unknown;
        impact?: unknown;
        inherentScore?: unknown;
        residualScore?: number | string | null;
        controlIds?: unknown;
    }>;
    treatments?: Array<{ riskAssessmentId?: number | null; controlId?: number | null }>;
}, thresholds?: Partial<RiskBandThresholds> | null): RiskPosture {
    const bands = countInherentBands(input.assessments, thresholds);
    const treated = new Set<number>();
    const controlIds = new Set<number>();
    for (const treatment of input.treatments ?? []) {
        if (treatment.riskAssessmentId != null && Number.isFinite(Number(treatment.riskAssessmentId))) {
            treated.add(Number(treatment.riskAssessmentId));
        }
        if (treatment.controlId != null && Number(treatment.controlId) > 0) {
            controlIds.add(Number(treatment.controlId));
        }
    }
    for (const assessment of input.assessments) {
        for (const id of controlIdList(assessment.controlIds)) controlIds.add(id);
    }
    let unmitigatedHighOrCritical = 0;
    for (const assessment of input.assessments) {
        const score = assessmentBandScore(assessment);
        if (score <= 0 || !isHighOrCriticalBand(scoreToRiskBand(score, thresholds))) continue;
        const id = assessment.id == null ? null : Number(assessment.id);
        if (id == null || !treated.has(id)) unmitigatedHighOrCritical += 1;
    }
    return {
        bands,
        highOrCritical: bands.highOrCritical,
        avgResidualScore: averageResidualScore(input.assessments.map((row) => row.residualScore)),
        linkedControlsCount: controlIds.size,
        unmitigatedHighOrCritical,
    };
}
