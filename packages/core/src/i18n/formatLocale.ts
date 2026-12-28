import { localeMeta } from "./languages";
import { getCurrentLanguage } from "./config";

/** BCP 47 tag for the signed-in account language. */
export function accountDateLocale(): string {
    const code = (getCurrentLanguage() || "en").split("-")[0];
    return localeMeta(code)?.dateLocale ?? "en-GB";
}

export function formatAccountDate(
    value: Date | string | number | null | undefined,
    options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
    if (value == null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(accountDateLocale(), options).format(date);
}

/** Chart axis. Accepts `YYYY-MM` from the server or an already formatted label. */
export function formatAccountMonth(value: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
    if (!match) return value;
    return formatAccountDate(new Date(Number(match[1]), Number(match[2]) - 1, 1), { month: "short" });
}

export function formatAccountTime(
    value: Date | string | number | null | undefined,
    options: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" },
): string {
    return formatAccountDate(value, options);
}
