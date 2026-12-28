export type ActionI18n = {
    titleKey?: string;
    descriptionKey?: string;
    actionKey?: string;
    params?: Record<string, string | number>;
};

export function localizedActionText(
    copy: ActionI18n | null | undefined,
    field: "titleKey" | "descriptionKey" | "actionKey",
    fallback: string,
    translate: (key: string, params?: Record<string, unknown>) => string,
): string {
    const key = copy?.[field];
    if (!key) return fallback;
    const value = translate(key, copy?.params);
    if (!value || value === key) return fallback;
    return value;
}
