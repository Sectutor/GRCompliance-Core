/**
 * Product text lives in locales/<language>/product/messages.json.
 * Each entry has a fixed name, such as policy.38635.title.
 * English is the source file. Other languages keep the same names.
 *
 * A translator adds a language by copying the English folder, translating
 * the copy, and adding the language to locales/manifest.json.
 * A translator changes a sentence by editing that language's file.
 * scripts/sync-product-language.ts marks the other languages when the
 * English sentence changes. Checked sentences are left as written.
 * A change that exists only in one language is not copied to the others.
 *
 * Date formats for the eight languages already shipped are still chosen
 * in i18n/config.ts for date-fns. Calendar dates shown with Intl follow
 * the dateLocale on the manifest entry.
 */
import { sourceHash } from "../lib/i18n/catalogTranslation";

export type ProductStatus = "current" | "needs-translation" | "needs-retranslation";

export type ProductEntry = {
    text: string;
    checked?: boolean;
    sourceHash?: string;
    status?: ProductStatus;
    /** Previous text kept when English changed, so a later edit can be told apart. */
    staleText?: string;
};

export type ProductFile = Record<string, ProductEntry>;

export type ProductCatalogs = {
    en: ProductFile;
    locale: ProductFile;
};

export function productLocale(locale: string | null | undefined): string {
    return (locale ?? "").trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
}

export function policyTitleKey(templateId: string): string {
    return `policy.${templateId}.title`;
}

export function policyBodyKey(templateId: string): string {
    return `policy.${templateId}.body`;
}

export function policySummaryKey(templateId: string): string {
    return `policy.${templateId}.summary`;
}

export function policySectionTitleKey(templateId: string, sectionKey: string): string {
    return `policy.${templateId}.section.${sectionKey}.title`;
}

export function policySectionBodyKey(templateId: string, sectionKey: string): string {
    return `policy.${templateId}.section.${sectionKey}.body`;
}

export function controlTitleKey(controlId: string): string {
    return `control:${controlId}`;
}

export function controlGuidanceKey(controlId: string): string {
    return `control:${controlId}:guidance`;
}

/** Stable section name. An id on the section wins. Otherwise the position. */
export function sectionStableKey(section: unknown, index: number): string {
    if (section && typeof section === "object" && "id" in section) {
        const id = (section as { id?: unknown }).id;
        if (typeof id === "string" && id.trim()) return id.trim();
        if (typeof id === "number" && Number.isFinite(id)) return String(id);
    }
    return `n${index}`;
}

function entryText(entry: ProductEntry | undefined): string {
    return entry?.text ?? "";
}

/**
 * The sentence to show for one fixed name.
 * Missing, empty, and not-yet-retranslated sentences return undefined
 * so the caller keeps the stored English.
 * A checked sentence is shown even when the English source has moved.
 */
export function shownProductText(
    english: ProductFile,
    localeFile: ProductFile | undefined,
    key: string,
): string | undefined {
    const entry = localeFile?.[key];
    const text = entryText(entry).trim();
    if (!entry || !text) return undefined;
    if (entry.checked) return entry.text;
    if (entry.status === "needs-translation") return undefined;
    if (entry.status === "needs-retranslation") {
        if (entry.staleText != null && entry.text !== entry.staleText) return entry.text;
        return undefined;
    }
    const source = english[key];
    if (!source) return entry.text;
    const hash = sourceHash(source.text ?? "");
    if (entry.sourceHash && entry.sourceHash !== hash) return undefined;
    return entry.text;
}

/**
 * Replace a stored product sentence only when it is still the English source
 * this fixed name owns. A different stored sentence, including a workspace
 * edit or a full policy body, stays as stored.
 */
export function productField(
    english: ProductFile,
    localeFile: ProductFile | undefined,
    key: string,
    stored: string | null | undefined,
): string {
    const value = stored ?? "";
    const source = english[key]?.text;
    if (source == null || value.trim() !== source.trim()) return value;
    return shownProductText(english, localeFile, key) ?? value;
}

export type PolicyProductRow = {
    clientId?: number | null;
    templateId?: string | null;
    name?: string | null;
    content?: string | null;
    sections?: unknown;
};

function isWorkspaceTemplate(row: { clientId?: number | null }): boolean {
    return row.clientId != null;
}

/** Product policy name, body, and section title/body from the language file. */
export function applyPolicyProductLanguage<T extends PolicyProductRow>(
    row: T,
    locale: string | null | undefined,
    catalogs: ProductCatalogs,
): T {
    const code = productLocale(locale);
    if (!code || code === "en") return row;
    if (isWorkspaceTemplate(row) || !row.templateId) return row;
    const { en, locale: localeFile } = catalogs;
    const templateId = String(row.templateId);
    let changed = false;
    const next: PolicyProductRow = { ...row };
    const name = productField(en, localeFile, policyTitleKey(templateId), row.name ?? "");
    if (name !== (row.name ?? "")) {
        next.name = name;
        changed = true;
    }
    const content = productField(en, localeFile, policyBodyKey(templateId), row.content ?? "");
    if (content !== (row.content ?? "")) {
        next.content = content;
        changed = true;
    }
    if (Array.isArray(row.sections)) {
        const sections = row.sections.map((section, index) => {
            if (!section || typeof section !== "object") return section;
            const current = section as { title?: string; content?: string };
            const sectionKey = sectionStableKey(section, index);
            const title = productField(en, localeFile, policySectionTitleKey(templateId, sectionKey), current.title ?? "");
            const body = productField(en, localeFile, policySectionBodyKey(templateId, sectionKey), current.content ?? "");
            if (title === (current.title ?? "") && body === (current.content ?? "")) return section;
            changed = true;
            return { ...current, title, content: body };
        });
        if (changed) next.sections = sections;
    }
    return (changed ? next : row) as T;
}

export type ControlProductRow = {
    clientId?: number | null;
    controlId?: string | null;
    name?: string | null;
    description?: string | null;
};

/** Product control title and guidance from the language file. Customer rows stay as stored. */
export function applyControlProductLanguage<T extends ControlProductRow>(
    row: T,
    locale: string | null | undefined,
    catalogs: ProductCatalogs,
): T {
    const code = productLocale(locale);
    if (!code || code === "en") return row;
    if (row.clientId != null || !row.controlId) return row;
    const { en, locale: localeFile } = catalogs;
    const controlId = String(row.controlId);
    let changed = false;
    const next: ControlProductRow = { ...row };
    const name = productField(en, localeFile, controlTitleKey(controlId), row.name ?? "");
    if (name !== (row.name ?? "")) {
        next.name = name;
        changed = true;
    }
    const description = productField(en, localeFile, controlGuidanceKey(controlId), row.description ?? "");
    if (description !== (row.description ?? "")) {
        next.description = description;
        changed = true;
    }
    return (changed ? next : row) as T;
}

export type ProductSyncChange = {
    locale: string;
    key: string;
    action: "needs-translation" | "needs-retranslation" | "translated";
};

/** Turns the English sentence into one language. The sync step calls this once per language. */
export type ProductTranslator = (english: string, locale: string) => string;

function stampCurrent(existing: ProductEntry, hash: string): ProductEntry {
    const next: ProductEntry = {
        text: existing.text,
        checked: existing.checked === true,
        sourceHash: hash,
        status: existing.text.trim() ? "current" : "needs-translation",
    };
    return next;
}

function translatedEntry(text: string, hash: string): ProductEntry {
    return { text, checked: false, sourceHash: hash, status: "current" };
}

/**
 * Bring other languages in line with the English file.
 * Unchanged English sentences keep their translation, including a correction
 * made in only one language.
 * A checked sentence is not overwritten.
 * Keys that exist only in one language stay in that language.
 * When `translate` is provided, a new or rewritten English sentence is
 * translated into that language and stored. Without it, the sentence is
 * only marked so the screen keeps English until a translation is written.
 */
export function syncProductCatalog(
    english: ProductFile,
    locales: Readonly<Record<string, ProductFile>>,
    translate?: ProductTranslator,
): { locales: Record<string, ProductFile>; changes: ProductSyncChange[] } {
    const changes: ProductSyncChange[] = [];
    const nextLocales: Record<string, ProductFile> = {};
    const writeTranslation = (locale: string, key: string, sourceText: string, hash: string, fallback: ProductEntry): ProductEntry => {
        if (!translate || !sourceText.trim()) return fallback;
        const text = translate(sourceText, locale).trim();
        if (!text || text === sourceText.trim()) return fallback;
        changes.push({ locale, key, action: "translated" });
        return translatedEntry(text, hash);
    };
    for (const [locale, current] of Object.entries(locales)) {
        if (locale === "en") continue;
        const next: ProductFile = {};
        for (const key of Object.keys(english)) {
            const sourceText = english[key]?.text ?? "";
            const hash = sourceHash(sourceText);
            const existing = current[key];
            if (existing?.checked) {
                next[key] = existing;
                continue;
            }
            if (!existing) {
                const marked: ProductEntry = { text: "", checked: false, sourceHash: hash, status: "needs-translation" };
                next[key] = writeTranslation(locale, key, sourceText, hash, marked);
                if (next[key] === marked) changes.push({ locale, key, action: "needs-translation" });
                continue;
            }
            const sameHash = (existing.sourceHash ?? "") === hash;
            const copiedEnglish = !existing.sourceHash && existing.text === sourceText;
            if (sameHash || copiedEnglish) {
                if (
                    existing.status === "needs-retranslation"
                    && (existing.staleText ?? existing.text) === existing.text
                ) {
                    const marked = existing;
                    next[key] = writeTranslation(locale, key, sourceText, hash, marked);
                    if (next[key] === marked) next[key] = existing;
                    continue;
                }
                if (!existing.text.trim()) {
                    const marked: ProductEntry = { text: "", checked: false, sourceHash: hash, status: "needs-translation" };
                    next[key] = writeTranslation(locale, key, sourceText, hash, marked);
                    if (next[key] === marked && existing.status !== "needs-translation") {
                        changes.push({ locale, key, action: "needs-translation" });
                    }
                    continue;
                }
                next[key] = stampCurrent(existing, hash);
                continue;
            }
            if (!existing.text.trim()) {
                const marked: ProductEntry = { text: "", checked: false, sourceHash: hash, status: "needs-translation" };
                next[key] = writeTranslation(locale, key, sourceText, hash, marked);
                if (next[key] === marked) changes.push({ locale, key, action: "needs-translation" });
                continue;
            }
            const marked: ProductEntry = {
                text: existing.text,
                checked: false,
                sourceHash: hash,
                status: "needs-retranslation",
                staleText: existing.text,
            };
            next[key] = writeTranslation(locale, key, sourceText, hash, marked);
            if (next[key] === marked) changes.push({ locale, key, action: "needs-retranslation" });
        }
        for (const key of Object.keys(current)) {
            if (!Object.prototype.hasOwnProperty.call(english, key)) next[key] = current[key];
        }
        nextLocales[locale] = next;
    }
    return { locales: nextLocales, changes };
}
