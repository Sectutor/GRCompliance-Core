/**
 * Build-time product edition.
 *
 * The assignment below is the fail-closed default. `scripts/bake-edition.mjs`
 * rewrites that one line during `docker build`. The Coolify image
 * (`Dockerfile`) bakes `hosted`. The published self-hosted image
 * (`Dockerfile.selfhost`) bakes `self-hosted`.
 *
 * Runtime environment variables cannot change the edition. This module does
 * not read GRC_EDITION, INSTANCE_LICENSE_TIER, DEMO_INSTANCE,
 * VITE_ENABLE_PREMIUM, or BUILD_TYPE.
 *
 * `setEditionForTests` applies only when Vitest sets VITEST=true. Production
 * never calls it, and setting VITEST on a container does not select an edition
 * by itself.
 */

export const GRC_EDITIONS = ["hosted", "self-hosted"] as const;

export type GrcEdition = (typeof GRC_EDITIONS)[number];

/**
 * Bake target. Keep this on one line. The default is self-hosted so a build
 * that forgets to bake fails closed.
 */
export const BAKED_GRC_EDITION: GrcEdition = "hosted";

let testEdition: GrcEdition | undefined;

/** Test-only. No-op unless Vitest set VITEST=true. */
export function setEditionForTests(edition: GrcEdition | undefined): void {
  if (process.env.VITEST !== "true") return;
  testEdition = edition;
}

export function resetEditionForTests(): void {
  if (process.env.VITEST !== "true") return;
  testEdition = undefined;
}

export function getGrcEdition(): GrcEdition {
  if (process.env.VITEST === "true" && testEdition) return testEdition;
  return BAKED_GRC_EDITION;
}

export function isSelfHostedEdition(): boolean {
  return getGrcEdition() === "self-hosted";
}
