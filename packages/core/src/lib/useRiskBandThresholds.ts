import { useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { ui } from "@/i18n/ui";
import {
    bandThresholdsFromSettings,
    DEFAULT_RISK_BAND_THRESHOLDS,
    type RiskBandThresholds,
} from "@/lib/riskBands";
import { scaleChoices, type ScaleChoice, type ScaleCriterion } from "@/lib/riskScaleLabels";

/**
 * Scale read used by labels and band colours. This is risks.getScale, a
 * normal client read, so a non-premium tenant with a saved appetite gets the
 * same thresholds as the server. riskSettings.get stays premium.
 * A missing row leaves data unset and callers keep the translated fallbacks.
 */
export function useSilentRiskSettings(clientId: number) {
    return trpc.risks.getScale.useQuery(
        { clientId: clientId > 0 ? clientId : 0 },
        { enabled: clientId > 0, retry: false },
    );
}

/**
 * Client-side bands for pages that colour or label a score.
 * A refused read keeps the default bands. Server counts read the row directly.
 */
export function useRiskBandThresholds(clientId: number): RiskBandThresholds {
    const query = useSilentRiskSettings(clientId);
    return useMemo(
        () => (query.data
            ? bandThresholdsFromSettings({ riskAppetite: query.data.riskAppetite, clientId })
            : DEFAULT_RISK_BAND_THRESHOLDS),
        [query.data, clientId],
    );
}

export function defaultLikelihoodLabels(): string[] {
    return [
        ui("risk:likelihood.rare"),
        ui("risk:likelihood.unlikely"),
        ui("risk:likelihood.possible"),
        ui("risk:likelihood.likely"),
        ui("risk:likelihood.almostCertain"),
    ];
}

export function defaultImpactLabels(): string[] {
    return [
        ui("risk:levels.low"),
        ui("risk:levels.medium"),
        ui("risk:levels.high"),
        ui("veryHigh"),
        ui("risk:levels.critical"),
    ];
}

export function useRiskScaleChoices(clientId: number): { likelihood: ScaleChoice[]; impact: ScaleChoice[] } {
    const query = useSilentRiskSettings(clientId);
    const likelihoodCriteria = (query.data?.likelihoodCriteria ?? null) as ScaleCriterion[] | null;
    const impactCriteria = (query.data?.impactCriteria ?? null) as ScaleCriterion[] | null;
    return {
        likelihood: scaleChoices(likelihoodCriteria, defaultLikelihoodLabels(), "likelihood"),
        impact: scaleChoices(impactCriteria, defaultImpactLabels(), "impact"),
    };
}

export interface RiskMatrixDimensions {
    likelihoodMax: number;
    impactMax: number;
    maxScore: number;
    likelihoodLevels: { level: number; label: string; fromCriteria: boolean }[];
    impactLevels: { level: number; label: string; fromCriteria: boolean }[];
}

/**
 * Resolves the organization's configured Likelihood × Impact matrix dimensions
 * (e.g. 3×3, 4×4, 5×5) from riskSettings.likelihoodCriteria / impactCriteria.
 * Defaults to 5×5 when no custom criteria are configured.
 */
export function useRiskMatrixDimensions(clientId: number): RiskMatrixDimensions {
    const query = useSilentRiskSettings(clientId);
    const choices = useRiskScaleChoices(clientId);

    return useMemo(() => {
        const lCriteria = (query.data?.likelihoodCriteria ?? null) as ScaleCriterion[] | null;
        const iCriteria = (query.data?.impactCriteria ?? null) as ScaleCriterion[] | null;

        const validLevels = (criteria: ScaleCriterion[] | null) => {
            if (!Array.isArray(criteria) || criteria.length === 0) return null;
            const nums = criteria
                .map((c) => Number(c?.level))
                .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
            if (nums.length === 0) return null;
            return Math.max(...nums);
        };

        const likelihoodMax = validLevels(lCriteria) ?? 5;
        const impactMax = validLevels(iCriteria) ?? 5;

        const buildLevels = (
            max: number,
            criteria: ScaleCriterion[] | null,
            fallbackChoices: ScaleChoice[],
        ) =>
            Array.from({ length: max }, (_, idx) => {
                const level = idx + 1;
                const match = Array.isArray(criteria)
                    ? criteria.find((c) => Number(c?.level) === level)
                    : undefined;
                const customName = String(match?.name ?? "").trim();
                const fallback = fallbackChoices[idx]?.label || String(level);
                return {
                    level,
                    label: customName || fallback,
                    fromCriteria: Boolean(customName),
                };
            });

        return {
            likelihoodMax,
            impactMax,
            maxScore: likelihoodMax * impactMax,
            likelihoodLevels: buildLevels(likelihoodMax, lCriteria, choices.likelihood),
            impactLevels: buildLevels(impactMax, iCriteria, choices.impact),
        };
    }, [query.data, choices.likelihood, choices.impact]);
}
