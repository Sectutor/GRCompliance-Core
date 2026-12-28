/**
 * Which hosts serve this application, and which marketing hosts send
 * visitors to the configured canonical origin.
 *
 * demo.grcompliance.com is the public demo only when the operator sets
 * CANONICAL_HOST. app.grcompliance.com, www.app.grcompliance.com, and
 * www.demo.grcompliance.com are aliases of that same install. The server
 * 301s those aliases when CANONICAL_HOST is set. Self-hosted installs leave
 * CANONICAL_HOST unset, so nothing here redirects to a hosted domain.
 *
 * localhost, 127.0.0.1, and sslip.io (Coolify preview hostnames) serve the
 * app and are never redirected.
 *
 * Any other host whose name contains grcompliance.com, including the apex
 * and www, is the marketing site. App routes there go to the configured
 * canonical origin, and only when one is configured.
 */

import { normalizeCanonicalOrigin } from "./publicAppUrl";

/** Hosts that 301 to CANONICAL_HOST. Exact match, after the port is stripped. */
export const CANONICAL_ALIAS_HOSTS = [
    "app.grcompliance.com",
    "www.app.grcompliance.com",
    "www.demo.grcompliance.com",
] as const;

/** Prefix match. `app.` and `demo.` serve this app when the alias redirect is off. */
export const APP_SERVING_HOST_PREFIXES = ["app.", "demo."] as const;

/** Substring match. Preview and local hosts serve the app and are never redirected. */
export const APP_SERVING_HOST_FRAGMENTS = ["localhost", "127.0.0.1", "sslip.io"] as const;

export type AppLocation = {
    hostname: string;
    pathname: string;
    search: string;
};

export function stripHostname(hostname: string): string {
    return (hostname || "")
        .trim()
        .toLowerCase()
        .replace(/:\d+$/, "")
        .replace(/\.$/, "");
}

export function isAppServingHost(hostname: string): boolean {
    const host = stripHostname(hostname);
    if (!host) return false;
    if (APP_SERVING_HOST_PREFIXES.some((prefix) => host.startsWith(prefix))) return true;
    if (APP_SERVING_HOST_FRAGMENTS.some((fragment) => host.includes(fragment))) return true;
    return false;
}

/**
 * True when this host is a marketing host that should leave for the
 * canonical app, once a canonical origin is configured.
 * App-serving hosts, including demo.grcompliance.com, are never redirected here.
 */
export function shouldRedirectToCanonicalApp(hostname: string): boolean {
    const host = stripHostname(hostname);
    if (!host || isAppServingHost(host)) return false;
    return host.includes("grcompliance.com");
}

/** Operator-configured public origin, or null when CANONICAL_HOST is unset. */
export function configuredCanonicalOrigin(env: NodeJS.ProcessEnv = process.env): string | null {
    return normalizeCanonicalOrigin(env.CANONICAL_HOST);
}

/** Browser copy of the origin the server injected. Null when the install did not set one. */
export function browserCanonicalOrigin(): string | null {
    if (typeof document !== "undefined") {
        const meta = document.querySelector('meta[name="grc-canonical-host"]')?.getAttribute("content");
        const fromMeta = normalizeCanonicalOrigin(meta);
        if (fromMeta) return fromMeta;
    }
    return configuredCanonicalOrigin();
}

/**
 * Destination for a marketing-host app route.
 * Null when this host serves the app, or when no canonical origin is configured.
 */
export function canonicalAppRedirectHref(loc: AppLocation, canonicalOrigin: string | null): string | null {
    const origin = normalizeCanonicalOrigin(canonicalOrigin);
    if (!origin) return null;
    if (!shouldRedirectToCanonicalApp(loc.hostname)) return null;
    return `${origin}${loc.pathname}${loc.search || ""}`;
}

/** Health and API routes stay on the host that received them. */
export function isCanonicalRedirectExemptPath(pathname: string): boolean {
    const path = (pathname || "/").split("?")[0] || "/";
    if (path === "/healthz" || path === "/health" || path === "/metrics" || path === "/version") return true;
    if (path === "/api" || path.startsWith("/api/")) return true;
    return false;
}

/**
 * 301 target for the alias hosts, or null when the redirect is off,
 * the path is exempt, or the host is local / sslip.io / already canonical.
 */
export function aliasHostRedirectTarget(input: {
    hostname: string;
    pathname: string;
    search?: string;
    canonicalHost?: string | null;
}): string | null {
    const origin = normalizeCanonicalOrigin(input.canonicalHost);
    if (!origin) return null;
    if (isCanonicalRedirectExemptPath(input.pathname)) return null;
    const host = stripHostname(input.hostname);
    if (!host) return null;
    if (host === "localhost" || host === "127.0.0.1" || host.includes("sslip.io")) return null;
    if (!CANONICAL_ALIAS_HOSTS.includes(host as (typeof CANONICAL_ALIAS_HOSTS)[number])) return null;
    let targetHost = "";
    try {
        targetHost = new URL(origin).hostname;
    } catch {
        return null;
    }
    if (host === targetHost) return null;
    const path = input.pathname.startsWith("/") ? input.pathname : `/${input.pathname}`;
    const rawSearch = input.search || "";
    const search = rawSearch ? (rawSearch.startsWith("?") ? rawSearch : `?${rawSearch}`) : "";
    return `${origin}${path}${search}`;
}
