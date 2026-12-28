/**
 * Shipped UI languages. The list is the keys of locales/manifest.json.
 * Adding a language is a new catalog directory plus one manifest entry.
 * Do not hard-code the language list anywhere else.
 */
import manifest from "./locales/manifest.json";

export type LocaleMeta = {
    name: string;
    nativeName: string;
    flag: string;
    dateLocale: string;
    dir?: "ltr" | "rtl";
};

export const LOCALE_MANIFEST: Record<string, LocaleMeta> = manifest;

/** Manifest order. English stays first. */
export const UI_LANGUAGES: readonly string[] = Object.keys(LOCALE_MANIFEST);

export type UiLanguage = string;

export function isUiLanguage(value: unknown): value is UiLanguage {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(LOCALE_MANIFEST, value);
}

export function localeMeta(code: string): LocaleMeta | undefined {
    return LOCALE_MANIFEST[code];
}
