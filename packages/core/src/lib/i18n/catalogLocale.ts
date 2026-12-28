import { resolvePremiumDecision } from "../license/entitlement";
import { normalizeCatalogLocale } from "./catalogTranslation";

/**
 * Catalog locale for one workspace plan.
 * English is always allowed. Any other shipped locale is returned only when
 * resolvePremiumDecision allows it.
 */
export function assertCatalogLocale(
  locale: string | null | undefined,
  planTier: string | null | undefined,
): string {
  const requested = normalizeCatalogLocale(locale);
  const decision = resolvePremiumDecision(planTier);
  if (requested === "en" || !decision.allowed) return "en";
  return requested;
}
