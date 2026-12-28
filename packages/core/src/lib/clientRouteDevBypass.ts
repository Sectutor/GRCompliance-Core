/**
 * The premium page gate is skipped on the Vite dev server only.
 * Production builds leave this false. Tests can mock this module;
 * the expression is the same check UnifiedClientGuard used inline.
 */
export function isClientRouteDevBypass(): boolean {
  return import.meta.env.DEV || import.meta.env.MODE === "development";
}
