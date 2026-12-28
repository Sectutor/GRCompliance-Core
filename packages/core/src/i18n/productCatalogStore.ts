import {
    productField,
    productLocale,
    shownProductText,
    type ProductFile,
} from "./productCatalog";

const catalogs = new Map<string, ProductFile>();
let diskLoader: ((locale: string) => ProductFile) | null = null;

/** Server and tests register a disk reader. The browser fills the same map from the language folder. */
export function registerProductDiskLoader(loader: (locale: string) => ProductFile): void {
    diskLoader = loader;
}

function ensureLoaded(locale: string | null | undefined): void {
    if (!diskLoader) return;
    if (!hasProductCatalog("en")) registerProductCatalog("en", diskLoader("en"));
    const code = productLocale(locale);
    if (code && code !== "en" && !hasProductCatalog(code)) registerProductCatalog(code, diskLoader(code));
}

export function registerProductCatalog(locale: string, file: ProductFile): void {
    const code = productLocale(locale);
    if (!code) return;
    catalogs.set(code, file);
}

export function hasProductCatalog(locale: string): boolean {
    const code = productLocale(locale);
    return !!code && catalogs.has(code);
}

export function productCatalogSnapshot(): Map<string, ProductFile> {
    return new Map(catalogs);
}

export function restoreProductCatalogs(snapshot: Map<string, ProductFile>): void {
    catalogs.clear();
    for (const [locale, file] of snapshot) catalogs.set(locale, file);
}

/** Sentence for a fixed name, or undefined when this language has nothing to show. */
export function directProductText(locale: string | null | undefined, key: string): string | undefined {
    ensureLoaded(locale);
    const code = productLocale(locale);
    if (!code || code === "en") return undefined;
    const english = catalogs.get("en");
    const local = catalogs.get(code);
    if (!english || !local) return undefined;
    return shownProductText(english, local, key);
}

/**
 * Stored product sentence, replaced when the language file has that fixed name.
 * English and workspace rows are handled by the caller.
 */
/** English sentence stored for a fixed name. */
export function englishProductText(key: string): string | undefined {
    ensureLoaded("en");
    const text = catalogs.get("en")?.[key]?.text;
    return text && text.trim() ? text : undefined;
}

/**
 * Sentence for a fixed name.
 * English returns the English file. Another language returns its translation,
 * or the English file when that translation is missing or waiting.
 */
export function translatedProductText(locale: string | null | undefined, key: string): string | undefined {
    const code = productLocale(locale);
    const english = englishProductText(key);
    if (!code || code === "en") return english;
    ensureLoaded(code);
    const local = catalogs.get(code);
    const englishFile = catalogs.get("en");
    if (!englishFile || !local) return english;
    return shownProductText(englishFile, local, key) ?? english;
}

export function showStoredProductText(
    locale: string | null | undefined,
    key: string,
    stored: string | null | undefined,
): string {
    ensureLoaded(locale);
    const code = productLocale(locale);
    const value = stored ?? "";
    if (!code || code === "en") return value;
    const english = catalogs.get("en");
    const local = catalogs.get(code);
    if (!english || !local) return value;
    return productField(english, local, key, value);
}
