import { changeLanguage, getCurrentLanguage } from "./config";
import { isUiLanguage, type UiLanguage } from "./languages";
import type { UiLanguageAccess } from "./uiLanguageAccess";

const STORAGE_KEY = "language";

/** Set on a successful sign-in. A route change must not apply the server language. */
export const APPLY_ACCOUNT_LANGUAGE_FLAG = "grc_apply_account_language";

/**
 * The account language replaces the browser choice only at login.
 * A choice the person just made stays put when the save has not finished
 * or has failed, including on the next route change.
 */
export function shouldApplyServerLanguage(options: {
    applyOnLogin: boolean;
    pendingChoice: string | null | undefined;
}): boolean {
    if (options.pendingChoice) return false;
    return options.applyOnLogin;
}

/**
 * The account value wins when it is one of the shipped languages.
 * A null account value means the person has not chosen yet, so the
 * browser cache is the fallback (logged-out pages use that cache alone).
 *
 * A known lock forces English and does not write that fallback back onto
 * the account. `loading` is not a lock: callers should not apply a
 * language change until the server has answered.
 */
export function resolveUiLanguage(
    account: string | null | undefined,
    cached: string | null | undefined,
    access: UiLanguageAccess = "open",
): UiLanguage {
    const chosen = isUiLanguage(account) ? account : isUiLanguage(cached) ? cached : "en";
    if (access === "locked" && chosen !== "en") return "en";
    return chosen;
}

export async function applyAccountLanguage(
    account: string | null | undefined,
    access: UiLanguageAccess = "open",
): Promise<{ language: UiLanguage; persistAccount: boolean }> {
    if (access === "loading") {
        const current = getCurrentLanguage();
        return {
            language: isUiLanguage(current) ? current : "en",
            persistAccount: false,
        };
    }
    const cached = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    const language = resolveUiLanguage(account, cached, access);
    if (getCurrentLanguage() !== language) {
        await changeLanguage(language);
    } else if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, language);
    }
    return {
        language,
        persistAccount: access === "open" && !isUiLanguage(account) && isUiLanguage(cached),
    };
}
