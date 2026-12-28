import { shippedLabel } from "../../i18n/shippedLabels";
import prose from "./shownProse.data.json";

type LocaleCode = "de" | "fr" | "nl" | "es" | "it" | "pl" | "sv";

const TABLE = prose as Record<string, Partial<Record<LocaleCode, string>>>;

/** Product wording for a stored English sentence. Unknown text stays English. */
export function shownProse(locale: string | null | undefined, text: string | null | undefined): string {
  if (text == null) return "";
  const code = (locale ?? "").trim().toLowerCase().split("-")[0];
  if (!code || code === "en") return text;
  const trimmed = text.trim();
  const row = TABLE[text] ?? TABLE[trimmed];
  return row?.[code as LocaleCode] || shippedLabel(undefined, trimmed);
}

function copyField<T extends Record<string, unknown>>(row: T, locale: string, field: string): T {
  const value = row[field];
  if (typeof value !== "string") return row;
  const next = shownProse(locale, value);
  if (next === value) return row;
  return { ...row, [field]: next };
}

/** Translate known product sentences on catalog rows without touching customer text. */
export function overlayShownCopy<T>(rows: T[], locale: string | null | undefined): T[] {
  if (!locale || locale === "en") return rows;
  return rows.map((row) => {
    if (!row || typeof row !== "object") return row;
    let next = row as Record<string, unknown>;
    for (const field of ["name", "title", "description", "summary", "requirement", "note", "article21Title", "guidance", "implementationGuidance", "officialGuidance"]) {
      next = copyField(next, locale, field);
    }
    const nested = next.control;
    if (nested && typeof nested === "object") {
      let control = nested as Record<string, unknown>;
      for (const field of ["name", "title", "description", "guidance", "implementationGuidance", "officialGuidance"]) {
        control = copyField(control, locale, field);
      }
      next = { ...next, control };
    }
    return next as T;
  });
}
