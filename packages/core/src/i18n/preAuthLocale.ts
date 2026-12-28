import { isUiLanguage, type UiLanguage } from "./languages";
import type { UiLanguageAccess } from "../lib/i18n/uiLanguageAccess";

/** Sent on API calls so server chrome can follow the pre-auth choice. */
export const UI_LANGUAGE_HEADER = "x-ui-language";

/** localStorage key already used by changeLanguage and the account fallback. */
export const PRE_AUTH_LANGUAGE_STORAGE_KEY = "language";

/** Cookie so the choice survives a reload of the login page even when storage is empty. */
export const UI_LANGUAGE_COOKIE = "grc_lang";

export function readLanguageCookie(cookieHeader: string | null | undefined): string | null {
    if (!cookieHeader) return null;
    const parts = cookieHeader.split(";");
    for (const part of parts) {
        const trimmed = part.trim();
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        if (trimmed.slice(0, eq) !== UI_LANGUAGE_COOKIE) continue;
        try {
            return decodeURIComponent(trimmed.slice(eq + 1));
        } catch {
            return trimmed.slice(eq + 1);
        }
    }
    return null;
}

/** One year, sent on same-site navigations including the login page. */
export function languageCookieAssignment(lang: string): string {
    return `${UI_LANGUAGE_COOKIE}=${encodeURIComponent(lang)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

/**
 * Accept a shipped code (`de`) or a language tag (`de-DE`, `de_DE`).
 * Unknown tags return null so the next source in the precedence list can run.
 */
export function normalizeUiLanguage(value: unknown): UiLanguage | null {
    if (typeof value !== "string") return null;
    const lowered = value.trim().toLowerCase().replace(/_/g, "-");
    if (!lowered) return null;
    // Read the primary tag before the manifest check. UiLanguage is string,
    // so a failed isUiLanguage() check would otherwise narrow this value to never.
    const primary = lowered.split("-")[0];
    if (isUiLanguage(lowered)) return lowered;
    return primary !== lowered && isUiLanguage(primary) ? primary : null;
}

/**
 * Pre-auth default, in order:
 * saved choice, `?lang=` query, navigator.languages, then English.
 * `?lang=` is a Premium override. It is read only when access is `open`.
 * A known lock returns English. Loading does not force English, and it
 * does not apply the query, so a Community install does not flash another
 * language before the server-wide decision arrives.
 */
export function detectPreAuthLanguage(input: {
    stored?: unknown;
    query?: unknown;
    navigatorLanguages?: readonly string[] | null;
    access?: UiLanguageAccess;
}): UiLanguage {
    const access = input.access ?? "open";
    const stored = normalizeUiLanguage(input.stored);
    const query = access === "open" ? normalizeUiLanguage(input.query) : null;
    let detected: UiLanguage = "en";
    if (stored) detected = stored;
    else if (query) detected = query;
    else {
        for (const entry of input.navigatorLanguages ?? []) {
            const match = normalizeUiLanguage(entry);
            if (match) {
                detected = match;
                break;
            }
        }
    }
    if (access === "locked" && detected !== "en") return "en";
    return detected;
}

/** Language to write when the account has not chosen yet. Undefined means leave the stored value. */
export function languageToStore(existing: unknown, chosen: unknown): UiLanguage | undefined {
    if (isUiLanguage(existing)) return undefined;
    return normalizeUiLanguage(chosen) ?? undefined;
}

/** Append `lang` without dropping a token or hash already on the path. */
export function withLangQuery(path: string, locale: UiLanguage): string {
    const hashAt = path.indexOf("#");
    const hash = hashAt >= 0 ? path.slice(hashAt) : "";
    const withoutHash = hashAt >= 0 ? path.slice(0, hashAt) : path;
    const join = withoutHash.includes("?") ? "&" : "?";
    return `${withoutHash}${join}lang=${encodeURIComponent(locale)}${hash}`;
}
