/**
 * i18n Configuration
 * 
 * Multi-language support for GRCompliance
 * Uses react-i18next for internationalization
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { setDefaultOptions } from 'date-fns';
import { de as dateDe, enGB, es as dateEs, fr as dateFr, it as dateIt, nl as dateNl, pl as datePl, sv as dateSv } from 'date-fns/locale';
import { LOCALE_MANIFEST, UI_LANGUAGES, isUiLanguage } from './languages';
import { hasProductCatalog, registerProductCatalog } from './productCatalogStore';
import { detectPreAuthLanguage, languageCookieAssignment, readLanguageCookie } from './preAuthLocale';

// English is in the initial bundle. de, fr, nl, es, and it load on demand.
import enCommon from './locales/en/common.json';
import enDashboard from './locales/en/dashboard.json';
import enNavigation from './locales/en/navigation.json';
import enCompliance from './locales/en/compliance.json';
import enRisk from './locales/en/risk.json';
import enPolicy from './locales/en/policy.json';
import enTraining from './locales/en/training.json';
import enVendors from './locales/en/vendors.json';
import enEmployees from './locales/en/employees.json';
import enSettings from './locales/en/settings.json';
import enEvidence from './locales/en/evidence.json';
import enUi from './locales/en/ui.json';

// Language resources. English is in the initial bundle. Every other manifest
// language is an empty catalog until ensureLocaleLoaded attaches its files.
const resources: Record<string, Record<string, object>> = {
    en: {
        common: enCommon,
        dashboard: enDashboard,
        navigation: enNavigation,
        compliance: enCompliance,
        risk: enRisk,
        policy: enPolicy,
        training: enTraining,
        vendors: enVendors,
        employees: enEmployees,
        settings: enSettings,
        evidence: enEvidence,
        ui: enUi,
    },
};
for (const code of UI_LANGUAGES) {
    if (!resources[code]) resources[code] = {};
}

// Default language
export const defaultLanguage = 'en';

const languageMeta = LOCALE_MANIFEST;

// Shipped catalogs driven by locales/manifest.json (defaults to ltr, supports optional dir: 'rtl').
export const supportedLanguages = UI_LANGUAGES.map((code) => ({
    code,
    name: languageMeta[code].name,
    nativeName: languageMeta[code].nativeName,
    dir: (languageMeta[code].dir === 'rtl' ? 'rtl' : 'ltr') as 'ltr' | 'rtl',
    flag: languageMeta[code].flag,
}));

// Get language direction (ltr/rtl)
export const getLanguageDirection = (lang: string): 'ltr' | 'rtl' => {
    return supportedLanguages.find((language) => language.code === lang)?.dir ?? "ltr";
};

// Get language by code
export const getLanguageByCode = (code: string) => {
    return supportedLanguages.find(l => l.code === code);
};

// Get all available languages (with at least some translations)
// Currently only English has complete translations
export const getAvailableLanguages = () => {
    // In a real app, you would track which languages have translations
    // For now, return all configured languages
    return supportedLanguages;
};

// Pre-auth default before the entitlement answer: saved choice, then
// navigator.languages, then English. ?lang= waits until access is open.
export const getInitialLanguage = (): string => {
    if (typeof window === 'undefined') return defaultLanguage;
    const languages = window.navigator?.languages;
    const fromCookie = readLanguageCookie(window.document?.cookie);
    return detectPreAuthLanguage({
        stored: window.localStorage.getItem('language') ?? fromCookie,
        query: new URLSearchParams(window.location.search).get('lang'),
        navigatorLanguages: languages ? Array.from(languages) : [],
        access: "loading",
    });
};

// Initialize i18next
i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: getInitialLanguage(),
        fallbackLng: defaultLanguage,
        debug: process.env.NODE_ENV === 'development',

        interpolation: {
            escapeValue: false, // React already safes from XSS
        },

        // React i18next options
        react: {
            useSuspense: false,
        },

        // Namespace configuration - include all available namespaces
        ns: [
            'common',
            'dashboard',
            'navigation',
            'compliance',
            'risk',
            'policy',
            'training',
            'vendors',
            'employees',
            'settings',
            'evidence',
            'ui'
        ],
        defaultNS: 'common',
    });

setDefaultOptions({ locale: dateLocalesFor(getInitialLanguage()) });

// date-fns still names the eight shipped languages here. Intl dates use the
// manifest dateLocale, so a new language does not need an entry for those.
function dateLocalesFor(lang: string) {
    const dateLocales: Record<string, typeof enGB> = {
        de: dateDe, fr: dateFr, nl: dateNl, es: dateEs, it: dateIt, pl: datePl, sv: dateSv, en: enGB,
    };
    return dateLocales[lang.split('-')[0]] ?? enGB;
}

async function ensureProductBundle(lang: string): Promise<void> {
    const { loadProductMessages } = await import("./localeBundles");
    if (!hasProductCatalog("en")) registerProductCatalog("en", await loadProductMessages("en"));
    if (lang !== "en" && !hasProductCatalog(lang)) registerProductCatalog(lang, await loadProductMessages(lang));
}

export default i18n;

const localeLoads = new Map<string, Promise<void>>();

/** True when a non-English locale's lazy resource bundles are attached to i18next. */
export function isLocaleBundleLoaded(lang: string): boolean {
    if (!isUiLanguage(lang) || lang === "en") return true;
    return i18n.hasResourceBundle(lang, "ui") && i18n.hasResourceBundle(lang, "common");
}

/** Attach one non-English catalog. English is already in the initial bundle. */
export async function ensureLocaleLoaded(lang: string): Promise<boolean> {
    if (isUiLanguage(lang)) await ensureProductBundle(lang);
    if (!isUiLanguage(lang) || lang === "en") return false;
    if (isLocaleBundleLoaded(lang)) return false;
    let pending = localeLoads.get(lang);
    if (!pending) {
        pending = import("./localeBundles").then(({ loadLocaleBundle }) => loadLocaleBundle(lang)).then((bundle) => {
            for (const [namespace, catalog] of Object.entries(bundle)) {
                i18n.addResourceBundle(lang, namespace, catalog, true, true);
            }
        }).catch((error: unknown) => {
            localeLoads.delete(lang);
            throw error;
        });
        localeLoads.set(lang, pending);
    }
    await pending;
    return true;
}

// The latest call wins. A slower catalog load must not overwrite a newer choice.
let languageGeneration = 0;

// Helper function to change language.
// persist=false keeps a pre-entitlement guess out of localStorage so a
// later open decision can still honour ?lang=.
export const changeLanguage = async (lang: string, options?: { persist?: boolean }) => {
    const ticket = ++languageGeneration;
    const prevLang = i18n.language;
    const loadedNow = await ensureLocaleLoaded(lang);
    if (ticket !== languageGeneration) return;
    await i18n.changeLanguage(lang);
    if (ticket !== languageGeneration) return;
    // If i18n.language was already `lang` (e.g. initialized before lazy bundle attached),
    // explicitly emit languageChanged so all useTranslation/useUiChrome subscribers re-render.
    if (loadedNow && prevLang === lang) {
        i18n.emit("languageChanged", lang);
    }

    // Only access localStorage in browser environment (SSR guard)
    setDefaultOptions({ locale: dateLocalesFor(lang) });

    if (typeof window !== 'undefined') {
        if (options?.persist !== false) {
            localStorage.setItem('language', lang);
            document.cookie = languageCookieAssignment(lang);
        }

        // Update document direction for RTL languages
        document.documentElement.dir = getLanguageDirection(lang);
        document.documentElement.lang = lang;
    }
};

// Helper to get current language
export const getCurrentLanguage = () => i18n.language;

// Helper translation function with type safety
export const t = (key: string, options?: Record<string, unknown>): string => i18n.t(key, options);

// Export supported languages for use in components
export type SupportedLanguage = typeof supportedLanguages[number];
