import { UI_LANGUAGES } from "../../i18n/languages";

/** Locales that can carry a system-catalog translation. English stays on the source column. */
export const SHIPPED_UI_LOCALES: readonly string[] = UI_LANGUAGES;
export const CATALOG_LOCALES: readonly string[] = SHIPPED_UI_LOCALES.filter((locale) => locale !== "en");
export type CatalogLocale = string;

/**
 * A locale row is shown only in one of these statuses.
 * `draft` and `stale` stay off the read path. `reviewed` is the plan's name
 * for a row a person has accepted. `published` is the catalog display status.
 * `verified` is a legal-locale review and does not sign off the English module.
 */
export const DISPLAYABLE_CATALOG_STATUSES = new Set(["published", "verified", "reviewed"]);

export type CatalogTranslationStatus = "draft" | "published" | "verified" | "reviewed" | "stale";

export interface ResolvedCatalogText {
  text: string;
  status: CatalogTranslationStatus | "source";
  untranslated: boolean;
}

export interface CatalogTranslationRow {
  text: string;
  status: string;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotateRight(value: number, bits: number): number {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

/** SHA-256 hex of the UTF-8 source. Pure JS so the client bundle can import this module. */
export function sourceHash(text: string): string {
  const input = new TextEncoder().encode(text ?? "");
  const remainder = input.length % 64;
  const padLen = remainder < 56 ? 56 - remainder : 120 - remainder;
  const data = new Uint8Array(input.length + padLen + 8);
  data.set(input);
  data[input.length] = 0x80;
  const view = new DataView(data.buffer);
  const bitLen = input.length * 8;
  view.setUint32(data.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(data.length - 4, bitLen >>> 0);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const words = new Uint32Array(64);

  for (let offset = 0; offset < data.length; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotateRight(words[i - 15], 7) ^ rotateRight(words[i - 15], 18) ^ (words[i - 15] >>> 3);
      const s1 = rotateRight(words[i - 2], 17) ^ rotateRight(words[i - 2], 19) ^ (words[i - 2] >>> 10);
      words[i] = (words[i - 16] + s0 + words[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + words[i]) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((word) => word.toString(16).padStart(8, "0")).join("");
}

export function normalizeCatalogLocale(locale: string | null | undefined): string {
  if (!locale) return "en";
  const primary = locale.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
  if ((SHIPPED_UI_LOCALES as readonly string[]).includes(primary)) return primary;
  return "en";
}

/**
 * Resolve one catalog field.
 * Unpaid callers (`entitled: false`) and missing or unpublished locale rows
 * receive the English source. `untranslated` is true whenever the requested
 * non-English locale was not applied.
 */
export function resolveCatalogField(input: {
  source: string | null | undefined;
  locale?: string | null;
  entitled: boolean;
  translation?: CatalogTranslationRow | null;
}): ResolvedCatalogText {
  const source = input.source ?? "";
  const locale = normalizeCatalogLocale(input.locale);
  if (locale === "en" || !input.entitled) {
    return {
      text: source,
      status: "source",
      untranslated: locale !== "en",
    };
  }
  const row = input.translation;
  if (!row || !DISPLAYABLE_CATALOG_STATUSES.has(row.status)) {
    return {
      text: source,
      status: row && isCatalogStatus(row.status) ? row.status : "source",
      untranslated: true,
    };
  }
  return {
    text: row.text,
    status: row.status as CatalogTranslationStatus,
    untranslated: false,
  };
}

function isCatalogStatus(status: string): status is CatalogTranslationStatus {
  return status === "draft" || status === "published" || status === "verified" || status === "reviewed" || status === "stale";
}

export interface CatalogSeed {
  entityType: string;
  entityKey: string;
  field: string;
  locale: string;
  text: string;
  sourceText: string;
}

/** English source to compare against existing rows. Does not insert a row. */
export interface CatalogWatch {
  entityType: string;
  entityKey: string;
  field: string;
  sourceText: string;
}

export interface StoredCatalogTranslation {
  id?: number;
  entityType: string;
  entityKey: string;
  field: string;
  locale: string;
  text: string;
  status: string;
  origin?: string | null;
  sourceHash?: string | null;
  reviewedBy?: string | null;
}

export interface CatalogSyncPlan {
  inserts: Array<CatalogSeed & { sourceHash: string; status: "published"; origin: "machine" }>;
  stale: Array<{
    id?: number;
    entityType: string;
    entityKey: string;
    field: string;
    locale: string;
    sourceHash: string;
  }>;
}

function translationKey(row: { entityType: string; entityKey: string; field: string; locale: string }): string {
  return `${row.entityType}\0${row.entityKey}\0${row.field}\0${row.locale}`;
}

function fieldKey(row: { entityType: string; entityKey: string; field: string }): string {
  return `${row.entityType}\0${row.entityKey}\0${row.field}`;
}

/**
 * Insert-only plan. A changed English source marks the locale row `stale`
 * and records the new hash. The stored translation text is never replaced.
 */
export function planCatalogTranslationSync(
  existing: readonly StoredCatalogTranslation[],
  seeds: readonly CatalogSeed[],
  watches: readonly CatalogWatch[] = [],
): CatalogSyncPlan {
  const byKey = new Map(existing.map((row) => [translationKey(row), row]));
  const inserts: CatalogSyncPlan["inserts"] = [];
  const stale: CatalogSyncPlan["stale"] = [];
  const staleKeys = new Set<string>();

  const markStale = (row: StoredCatalogTranslation, hash: string) => {
    if ((row.sourceHash ?? "") === hash) return;
    const key = translationKey(row);
    if (staleKeys.has(key)) return;
    staleKeys.add(key);
    stale.push({
      id: row.id,
      entityType: row.entityType,
      entityKey: row.entityKey,
      field: row.field,
      locale: row.locale,
      sourceHash: hash,
    });
  };

  for (const seed of seeds) {
    const hash = sourceHash(seed.sourceText);
    const row = byKey.get(translationKey(seed));
    if (!row) {
      inserts.push({ ...seed, sourceHash: hash, status: "published", origin: "machine" });
      continue;
    }
    markStale(row, hash);
  }

  const watched = new Map<string, string>();
  for (const watch of watches) {
    watched.set(fieldKey(watch), sourceHash(watch.sourceText));
  }
  for (const seed of seeds) {
    watched.set(fieldKey(seed), sourceHash(seed.sourceText));
  }
  for (const row of existing) {
    const hash = watched.get(fieldKey(row));
    if (!hash) continue;
    markStale(row, hash);
  }

  return { inserts, stale };
}

export function controlEntityKey(framework: string, controlId: string): string {
  return `${framework}|${controlId}`;
}

/** Customer text is shown as stored. The catalog loader never rewrites it. */
export function workspaceCustomDescription(value: string | null | undefined): string {
  return value ?? "";
}
