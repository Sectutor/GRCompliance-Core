/**
 * Single premium decision point.
 *
 * The edition is baked at image build (`getGrcEdition`). It is not an
 * environment variable.
 *
 * Hosted public demo (one deployment; CANONICAL_HOST is optional and
 * unset on self-hosted installs): a request is premium only when one of these is true:
 *   1. The server operator set an instance entitlement
 *      (`INSTANCE_LICENSE_TIER=enterprise` or `DEMO_INSTANCE=true`).
 *      This is read only from process.env. It is not derived from
 *      AUTH_MODE, NODE_ENV, request input, headers, or a plan row a
 *      tenant can edit.
 *   2. This build is premium-enabled (`VITE_ENABLE_PREMIUM` is exactly
 *      `true`) AND the workspace plan is on the paid allow-list.
 *
 * Self-hosted: those switches are ignored. `INSTANCE_LICENSE_TIER`,
 * `DEMO_INSTANCE`, `VITE_ENABLE_PREMIUM`, and `BUILD_TYPE` (including
 * `COMMERCIAL`) do not grant premium. This function stays fail-closed.
 * A verified v2 activation is applied by readWorkspacePremiumDecision
 * and the SSO start route, which call resolveSelfHostedInstallDecision.
 *
 * Anything else is community. Local login (`AUTH_MODE=local`) does not
 * grant premium, including when NODE_ENV=production.
 */

import { logger } from "../logger";
import { isSelfHostedEdition } from "./edition";

/**
 * Paid workspace labels. `lifetime` is a live one-time SKU.
 * `professional` is the stored-tier alias for the Professional checkout
 * (the row is usually `pro`). `consultant` is not paid.
 * `lifetime_support` is a support renewal and is not a product tier.
 */
export const PAID_PLAN_TIERS = ["enterprise", "pro", "lifetime", "professional"] as const;

export type PremiumDecision =
  | { allowed: true; source: "instance" | "plan" }
  | { allowed: false; source: "community" | "unpaid" };

let instanceLogged = false;

/**
 * Operator override for a whole instance (demo.grcompliance.com).
 * Exact matches only. `TRUE`, `1`, `Enterprise`, and an empty string are off.
 */
export function isInstancePremium(): boolean {
  if (isSelfHostedEdition()) return false;
  if (process.env.INSTANCE_LICENSE_TIER === "enterprise") return true;
  if (process.env.DEMO_INSTANCE === "true") return true;
  return false;
}

/** Log the instance decision once per process. Does not print other env values. */
export function logInstanceLicenseOnce(): void {
  if (instanceLogged) return;
  instanceLogged = true;
  if (isSelfHostedEdition()) {
    logger.info("[License] Edition is self-hosted. Instance env entitlement is ignored.");
    return;
  }
  if (isInstancePremium()) {
    logger.info("[License] Instance entitlement is enterprise (set by the server operator).");
    return;
  }
  logger.info("[License] Instance entitlement is off.");
}

export function resetInstanceLicenseLogForTests(): void {
  instanceLogged = false;
}

/**
 * Commercial build flag. Only the exact string `true` enables paid plans,
 * and only on the hosted edition. Self-hosted ignores VITE_ENABLE_PREMIUM
 * and BUILD_TYPE.
 */
export function isPremiumBuildEnabled(): boolean {
  if (isSelfHostedEdition()) return false;
  return process.env.VITE_ENABLE_PREMIUM === "true";
}

export function isPaidPlanTier(planTier: string | null | undefined): boolean {
  if (!planTier) return false;
  return (PAID_PLAN_TIERS as readonly string[]).includes(planTier);
}

/**
 * Decide premium for a workspace plan.
 * The instance flag is checked first and does not look at planTier.
 * Self-hosted skips both the instance flag and the paid-plan flag.
 *
 * `build` is only for routes that have no workspace (SSO start). On the
 * hosted edition it still requires the instance flag or an exact
 * VITE_ENABLE_PREMIUM=true. It does not read AUTH_MODE, NODE_ENV,
 * BUILD_TYPE, or a tenant plan row.
 */
export function resolvePremiumDecision(
  planTier: string | null | undefined,
  scope: "workspace" | "build" = "workspace",
): PremiumDecision {
  if (isInstancePremium()) {
    return { allowed: true, source: "instance" };
  }
  if (!isPremiumBuildEnabled()) {
    return { allowed: false, source: "community" };
  }
  if (scope === "build" || isPaidPlanTier(planTier)) {
    return { allowed: true, source: "plan" };
  }
  return { allowed: false, source: "unpaid" };
}

export function premiumDenialMessage(decision: PremiumDecision): string {
  if (decision.allowed) return "";
  if (decision.source === "community") {
    return "Premium features are disabled in this environment. Please upgrade to Premium.";
  }
  return "This feature requires Premium.";
}
