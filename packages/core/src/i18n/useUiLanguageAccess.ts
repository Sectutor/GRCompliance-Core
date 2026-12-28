import { useEffect } from "react";
import { changeLanguage, getCurrentLanguage, isLocaleBundleLoaded } from "./config";
import { detectPreAuthLanguage, normalizeUiLanguage, PRE_AUTH_LANGUAGE_STORAGE_KEY } from "./preAuthLocale";
import type { UiLanguageAccess } from "../lib/i18n/uiLanguageAccess";

/**
 * Interface-language access hook.
 * Multilingual UI support is a Core Open Source feature, so every install
 * has `open` access to all shipped languages immediately.
 */
export function useUiLanguageAccess(): UiLanguageAccess {
    const access: UiLanguageAccess = "open";

    useEffect(() => {
        if (typeof window === "undefined") return;
        const languages = window.navigator?.languages;
        const stored = window.localStorage.getItem(PRE_AUTH_LANGUAGE_STORAGE_KEY);
        const next = detectPreAuthLanguage({
            stored,
            query: new URLSearchParams(window.location.search).get("lang"),
            navigatorLanguages: languages ? Array.from(languages) : [],
            access: "open",
        });
        // Record the query choice before any account language effect reads storage.
        if (!normalizeUiLanguage(stored) && next !== "en") {
            window.localStorage.setItem(PRE_AUTH_LANGUAGE_STORAGE_KEY, next);
        }
        if (normalizeUiLanguage(getCurrentLanguage()) === next && isLocaleBundleLoaded(next)) return;
        void changeLanguage(next, { persist: false });
    }, []);

    return access;
}
