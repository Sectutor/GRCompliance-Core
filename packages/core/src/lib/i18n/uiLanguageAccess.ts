/**
 * Interface-language entitlement, as the menu sees it.
 *
 * Multilingual UI support is a Core Open Source feature, so live installs
 * always resolve to `open`. `loading` and `locked` remain supported by the
 * helper for backwards compatibility with component props and tests.
 */
export type UiLanguageAccess = "loading" | "open" | "locked";

export function uiLanguageAccess(input: {
    allowed: boolean | undefined;
    pending: boolean;
}): UiLanguageAccess {
    if (input.pending || input.allowed === undefined) return "loading";
    return input.allowed ? "open" : "locked";
}

/** English can always be stored. Any other interface language needs an open decision. */
export function uiLanguageMayPersist(language: string, allowed: boolean): boolean {
    return language === "en" || allowed;
}
