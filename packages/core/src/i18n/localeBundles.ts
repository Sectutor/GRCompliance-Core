/// <reference types="vite/client" />
import type { UiLanguage } from "./languages";
import { isUiLanguage } from "./languages";
import type { ProductFile } from "./productCatalog";

/** One catalog: namespace name to the JSON object for that namespace. */
export type LocaleBundle = Record<string, Record<string, unknown>>;

/**
 * Every locales/<code>/*.json file, except the manifest.
 * A new language folder is picked up here with no edit to this file.
 * Vite and Vitest rewrite this call. Node server chrome reads the same
 * files from disk and does not import this module.
 */
const catalogFiles = import.meta.glob("./locales/*/*.json") as Record<
    string,
    () => Promise<{ default: Record<string, unknown> }>
>;

const pending = new Map<string, Promise<LocaleBundle>>();

/**
 * locales/<language>/product/messages.json. A new language folder is picked
 * up here with no edit to this file. The screen catalogs above stay separate
 * so this file is not treated as a screen-label namespace.
 */
const productFiles = import.meta.glob("./locales/*/product/messages.json") as Record<
    string,
    () => Promise<{ default: ProductFile }>
>;

const productPending = new Map<string, Promise<ProductFile>>();

export function loadProductMessages(lang: string): Promise<ProductFile> {
    let job = productPending.get(lang);
    if (!job) {
        const suffix = `/locales/${lang}/product/messages.json`;
        const load = Object.entries(productFiles).find(([file]) => file.endsWith(suffix))?.[1];
        job = load ? load().then((mod) => mod.default ?? {}) : Promise.resolve({});
        productPending.set(lang, job);
    }
    return job;
}

export function isLazyLocale(lang: string): lang is Exclude<UiLanguage, "en"> {
    return lang !== "en" && isUiLanguage(lang);
}

/** Dynamic import of one language. The same promise is shared across callers. */
export function loadLocaleBundle(lang: string): Promise<LocaleBundle> {
    let job = pending.get(lang);
    if (!job) {
        const prefix = `./locales/${lang}/`;
        const matches = Object.entries(catalogFiles).filter(([file]) =>
            file.startsWith(prefix) && !file.endsWith("/manifest.json"),
        );
        job = Promise.all(matches.map(async ([file, load]) => {
            const namespace = file.slice(prefix.length).replace(/\.json$/, "");
            const mod = await load();
            return [namespace, mod.default] as const;
        })).then((entries) => Object.fromEntries(entries));
        pending.set(lang, job);
    }
    return job;
}
