import uiEn from "./locales/en/ui.json";
import commonEn from "./locales/en/common.json";
import navigationEn from "./locales/en/navigation.json";
import riskEn from "./locales/en/risk.json";
import complianceEn from "./locales/en/compliance.json";
import evidenceEn from "./locales/en/evidence.json";

const CATALOGS: Record<string, Record<string, any>> = {
    ui: uiEn as Record<string, any>,
    common: commonEn as Record<string, any>,
    navigation: navigationEn as Record<string, any>,
    risk: riskEn as Record<string, any>,
    compliance: complianceEn as Record<string, any>,
    evidence: evidenceEn as Record<string, any>,
};

function lookupNested(obj: Record<string, any> | undefined, dotKey: string): string | undefined {
    if (!obj) return undefined;
    if (typeof obj[dotKey] === "string") return obj[dotKey];
    const parts = dotKey.split(".");
    let cur: any = obj;
    for (const part of parts) {
        if (cur && typeof cur === "object" && part in cur) {
            cur = cur[part];
        } else {
            return undefined;
        }
    }
    return typeof cur === "string" ? cur : undefined;
}

function interpolate(template: string, options?: Record<string, unknown>): string {
    if (!options) return template;
    return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, rawName) => {
        const name = String(rawName).trim();
        const val = options[name];
        return val === undefined || val === null ? "" : String(val);
    });
}

export function translateUi(
    _locale: string,
    key: string,
    options?: Record<string, unknown>,
): string {
    const colon = key.indexOf(":");
    const ns = colon > 0 ? key.slice(0, colon) : "ui";
    const k = colon > 0 ? key.slice(colon + 1) : key;
    const raw = lookupNested(CATALOGS[ns], k) ?? lookupNested(CATALOGS.ui, k) ?? k;
    return interpolate(raw, options);
}

export function ui(key: string, options?: Record<string, unknown>): string {
    return translateUi("en", key, options);
}
