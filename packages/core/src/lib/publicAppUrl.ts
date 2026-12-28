/**
 * Public base URL for emails, invites, and other absolute links.
 *
 * An install uses its own APP_URL. When that is unset, a request's own
 * origin is used. In production there is no localhost fallback and no
 * fallback to grcompliance.com. Background jobs without APP_URL therefore
 * cannot invent a host.
 *
 * NEXT_PUBLIC_APP_URL, VITE_APP_URL, and APP_BASE_URL are legacy names for
 * the same operator setting. They are not a hosted-domain default.
 */

export type PublicUrlRequest = {
    protocol?: string;
    hostname?: string;
    headers?: Record<string, unknown>;
    get?(name: string): string | undefined;
};

const CONFIGURED_URL_KEYS = ["APP_URL", "NEXT_PUBLIC_APP_URL", "VITE_APP_URL", "APP_BASE_URL"] as const;

const DEV_FALLBACK = "http://localhost:5173";

let warnedAppUrlUnset = false;

export function resetPublicAppUrlWarningForTests(): void {
    warnedAppUrlUnset = false;
}

function headerValue(req: PublicUrlRequest, name: string): string {
    if (typeof req.get === "function") {
        const value = req.get(name);
        if (value) return value.split(",")[0].trim();
    }
    const headers = req.headers;
    if (!headers) return "";
    const raw = headers[name] ?? headers[name.toLowerCase()];
    if (Array.isArray(raw)) return String(raw[0] ?? "").split(",")[0].trim();
    if (typeof raw === "string") return raw.split(",")[0].trim();
    return "";
}

/** Host or absolute URL from CANONICAL_HOST. Null when unset or not an http(s) host. */
export function normalizeCanonicalOrigin(value: string | null | undefined): string | null {
    const raw = (value || "").trim();
    if (!raw) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
        const url = new URL(withScheme);
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;
        if (url.username || url.password) return null;
        const host = url.hostname.toLowerCase();
        if (!host || !/^[a-z0-9.-]+$/.test(host)) return null;
        const port = url.port ? `:${url.port}` : "";
        return `${url.protocol}//${host}${port}`;
    } catch {
        return null;
    }
}

export function normalizeConfiguredBase(value: string | null | undefined): string {
    const raw = (value || "").trim();
    if (!raw) return "";
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
        const url = new URL(withScheme);
        if (url.protocol !== "http:" && url.protocol !== "https:") return "";
        if (url.username || url.password) return "";
        const path = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");
        return `${url.origin}${path}`;
    } catch {
        return "";
    }
}

function configuredBase(): string {
    for (const key of CONFIGURED_URL_KEYS) {
        const value = normalizeConfiguredBase(process.env[key]);
        if (value) return value;
    }
    return "";
}

function warnIfAppUrlUnset(): void {
    if ((process.env.APP_URL || "").trim()) return;
    if (warnedAppUrlUnset) return;
    warnedAppUrlUnset = true;
    console.warn(
        "[publicAppUrl] APP_URL is unset. Set APP_URL to this install's public URL. " +
        "Production does not fall back to localhost or grcompliance.com."
    );
}

function hostnameOf(origin: string): string {
    try {
        return new URL(origin).hostname.toLowerCase();
    } catch {
        return "";
    }
}

function isLocalHostname(hostname: string): boolean {
    const host = hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function isOurHostname(hostname: string): boolean {
    const host = hostname.toLowerCase();
    return host === "grcompliance.com" || host.endsWith(".grcompliance.com");
}

export function originFromRequest(req: PublicUrlRequest | null | undefined): string {
    if (!req) return "";
    const forwardedHost = headerValue(req, "x-forwarded-host");
    const host = forwardedHost || headerValue(req, "host") || (req.hostname || "").trim();
    if (!host) return "";
    const hostname = host.replace(/^\[|\]$/g, "").split(":")[0].toLowerCase();
    let proto = (headerValue(req, "x-forwarded-proto") || req.protocol || "").replace(/:$/, "").toLowerCase();
    if (proto !== "http" && proto !== "https") {
        proto = isLocalHostname(hostname) ? "http" : "https";
    }
    return `${proto}://${host}`.replace(/\/+$/, "");
}

function requestOriginAllowed(origin: string): boolean {
    const hostname = hostnameOf(origin);
    if (!hostname) return false;
    if (process.env.NODE_ENV !== "production") return true;
    if (isLocalHostname(hostname)) return false;
    if (isOurHostname(hostname)) return false;
    return true;
}

/** Absolute origin with no trailing slash, or "" when production has nowhere safe to point. */
export function publicAppBaseUrl(req?: PublicUrlRequest | null): string {
    warnIfAppUrlUnset();
    const configured = configuredBase();
    if (configured) return configured;

    // A missing operator URL must not take the host from the request.
    // X-Forwarded-Host is client-controlled unless a proxy replaces it, and
    // this function does not know which proxy is trusted.
    if (process.env.NODE_ENV === "production") return "";

    const origin = originFromRequest(req);
    if (origin && requestOriginAllowed(origin)) return origin;

    if (process.env.NODE_ENV === "production") return "";
    return DEV_FALLBACK;
}

/** Join a path onto the public base. With no base, the path is returned alone. */
export function publicAppUrl(path: string, req?: PublicUrlRequest | null): string {
    const suffix = path.startsWith("/") ? path : `/${path}`;
    const base = publicAppBaseUrl(req);
    if (!base) return suffix;
    return `${base}${suffix}`;
}

/** Browser links use the page's own origin. Server code should call publicAppUrl. */
export function browserAppOrigin(): string {
    if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
        return window.location.origin;
    }
    return publicAppBaseUrl();
}
