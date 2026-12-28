import { and, eq, inArray } from "drizzle-orm";
import { ANNEX_A_FRAMEWORK } from "../data/annexACatalog";
import {
  controlEntityKey,
  normalizeCatalogLocale,
  resolveCatalogField,
  type ResolvedCatalogText,
} from "../lib/i18n/catalogTranslation";
import { catalogTranslations } from "../schema";

export interface CatalogReadOptions {
  locale?: string | null;
  /** Premium catalog access. PR 5 sets this from assertCatalogLocale. */
  entitled: boolean;
}

type TranslationHit = { text: string; status: string };

const TOPIC_NAME: Record<string, (id: string) => string> = {
  de: (id) => `Thema ${id}`,
  fr: (id) => `Sujet ${id}`,
  nl: (id) => `Onderwerp ${id}`,
  es: (id) => `Tema ${id}`,
  it: (id) => `Argomento ${id}`,
};

const TOPIC_BODY: Record<string, (id: string) => string> = {
  de: (id) => `Arbeitsthema ${id}. Halten Sie die verantwortliche Person und die Nachweise fest, die diese Organisation aufbewahrt. Der Lizenztext ist hier nicht gespeichert.`,
  fr: (id) => `Sujet de travail ${id}. Notez le responsable et les preuves que cette organisation conserve. Le texte sous licence n'est pas stocké ici.`,
  nl: (id) => `Werkonderwerp ${id}. Noteer de eigenaar en het bewijs dat deze organisatie bewaart. De gelicentieerde tekst staat hier niet.`,
  es: (id) => `Tema de trabajo ${id}. Anote al responsable y las evidencias que esta organización conserva. El texto con licencia no se guarda aquí.`,
  it: (id) => `Argomento di lavoro ${id}. Annoti il responsabile e le evidenze che questa organizzazione conserva. Il testo con licenza non è archiviato qui.`,
};

/** PCI, CIS, and similar rows store an ID label plus original guidance, not the licensed sentence. */
export function localizeNeutralTopic(locale: string, text: string, field: string): string {
  if (locale === "en" || !text) return text;
  const topic = /^Topic ([A-Za-z0-9.]+)$/.exec(text);
  if (topic && field === "name" && TOPIC_NAME[locale]) return TOPIC_NAME[locale](topic[1]);
  const body = /^Workspace topic ([^.]+)\./.exec(text);
  if (body && (field === "description" || field === "content") && TOPIC_BODY[locale]) return TOPIC_BODY[locale](body[1]);
  return text;
}

function fieldOf(row: Record<string, unknown>, name: string): string {
  const value = row[name];
  return value == null ? "" : String(value);
}

async function loadTranslationMap(
  db: any,
  entityType: string,
  entityKeys: string[],
  locale: string,
): Promise<Map<string, TranslationHit>> {
  const map = new Map<string, TranslationHit>();
  if (!db || entityKeys.length === 0) return map;
  try {
    const rows = await db.select({
      entityKey: catalogTranslations.entityKey,
      field: catalogTranslations.field,
      text: catalogTranslations.text,
      status: catalogTranslations.status,
    }).from(catalogTranslations).where(and(
      eq(catalogTranslations.entityType, entityType),
      eq(catalogTranslations.locale, locale),
      inArray(catalogTranslations.entityKey, entityKeys),
    ));
    for (const row of rows as { entityKey: string; field: string; text: string; status: string }[]) {
      map.set(`${row.entityKey}\0${row.field}`, { text: row.text, status: row.status });
    }
  } catch (err) {
    console.warn("[CatalogRead] Translations unavailable, English source kept:", (err as Error)?.message || err);
  }
  return map;
}

function applyFields(
  row: Record<string, unknown>,
  fields: string[],
  entityKey: string,
  locale: string,
  entitled: boolean,
  translations: Map<string, TranslationHit>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...row };
  const catalog: Record<string, ResolvedCatalogText> = {};
  for (const field of fields) {
    const resolved = resolveCatalogField({
      source: fieldOf(row, field),
      locale,
      entitled,
      translation: translations.get(`${entityKey}\0${field}`) ?? null,
    });
    const localized = localizeNeutralTopic(locale, resolved.text, field);
    next[field] = localized;
    catalog[field] = { ...resolved, text: localized };
  }
  next.catalog = catalog;
  return next;
}

/**
 * Overlay published locale text onto global catalog rows.
 * Rows with a workspace id keep the stored strings, including custom descriptions.
 */
export async function presentControlRows<T extends { clientId?: number | null; framework?: string | null; controlId?: string | null; name?: string | null; description?: string | null }>(
  db: any,
  rows: T[],
  options: CatalogReadOptions,
): Promise<T[]> {
  const locale = normalizeCatalogLocale(options.locale);
  if (!options.locale || locale === "en") return rows;
  const globalKeys = rows
    .filter((row) => row.clientId == null && row.framework && row.controlId)
    .map((row) => controlEntityKey(String(row.framework), String(row.controlId)));
  const translations = options.entitled
    ? await loadTranslationMap(db, "control", globalKeys, locale)
    : new Map<string, TranslationHit>();
  return rows.map((row) => {
    if (row.clientId != null || !row.framework || !row.controlId) return row;
    return applyFields(row as unknown as Record<string, unknown>, ["name", "description"], controlEntityKey(String(row.framework), String(row.controlId)), locale, options.entitled, translations) as T;
  });
}

export async function presentFrameworkRows<T extends { shortCode?: string | null; name?: string | null; description?: string | null }>(
  db: any,
  rows: T[],
  options: CatalogReadOptions,
): Promise<T[]> {
  const locale = normalizeCatalogLocale(options.locale);
  if (!options.locale || locale === "en") return rows;
  const keys = rows.map((row) => String(row.shortCode || "")).filter(Boolean);
  const translations = options.entitled
    ? await loadTranslationMap(db, "compliance_framework", keys, locale)
    : new Map<string, TranslationHit>();
  return rows.map((row) => {
    if (!row.shortCode) return row;
    return applyFields(row as unknown as Record<string, unknown>, ["name", "description"], String(row.shortCode), locale, options.entitled, translations) as T;
  });
}

export async function presentPolicyTemplateRows<T extends { clientId?: number | null; templateId?: string | null; name?: string | null; content?: string | null }>(
  db: any,
  rows: T[],
  options: CatalogReadOptions,
): Promise<T[]> {
  const locale = normalizeCatalogLocale(options.locale);
  if (!options.locale || locale === "en") return rows;
  const keys = rows.filter((row) => row.clientId == null && row.templateId).map((row) => String(row.templateId));
  const translations = options.entitled
    ? await loadTranslationMap(db, "policy_template", keys, locale)
    : new Map<string, TranslationHit>();
  return rows.map((row) => {
    if (row.clientId != null || !row.templateId) return row;
    return applyFields(row as unknown as Record<string, unknown>, ["name", "content"], String(row.templateId), locale, options.entitled, translations) as T;
  });
}

function annexEntityKey(controlId: string | null | undefined): string | null {
  if (!controlId) return null;
  const id = controlId.trim();
  if (/^A\.\d+(?:\.\d+)*$/.test(id)) return controlEntityKey(ANNEX_A_FRAMEWORK, id);
  if (/^\d+\.\d+$/.test(id)) return controlEntityKey(ANNEX_A_FRAMEWORK, `A.${id}`);
  return null;
}

/**
 * Annex topic labels follow the UI language.
 * A missing translation keeps the English source. This does not unlock other premium catalog rows.
 */
export async function presentAuthoredAnnex<T extends { controlId?: string | null; name?: string | null; description?: string | null }>(
  db: any,
  rows: T[],
  locale: string | null | undefined,
): Promise<T[]> {
  const code = normalizeCatalogLocale(locale);
  if (!locale || code === "en") return rows;
  const keys = rows.map((row) => annexEntityKey(row.controlId)).filter((key): key is string => Boolean(key));
  const translations = await loadTranslationMap(db, "control", keys, code);
  return rows.map((row) => {
    const key = annexEntityKey(row.controlId);
    if (!key) return row;
    return applyFields(row as unknown as Record<string, unknown>, ["name", "description"], key, code, true, translations) as T;
  });
}

/** Locale rows for one entity type. Empty when the caller is not entitled. */
export async function loadCatalogTranslationMap(
  db: any,
  entityType: string,
  entityKeys: string[],
  locale: string,
  entitled: boolean,
): Promise<Map<string, TranslationHit>> {
  if (!entitled) return new Map();
  return loadTranslationMap(db, entityType, entityKeys, normalizeCatalogLocale(locale));
}
