import { translateUi } from "./ui";

export function chromeLocale(): string {
    return "en";
}

export function uiText(
    locale: string | null | undefined,
    key: string,
    options?: Record<string, unknown>,
): string {
    return translateUi(locale || "en", key, options);
}
