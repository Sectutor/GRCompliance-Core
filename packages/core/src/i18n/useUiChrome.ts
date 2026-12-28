import { useTranslation } from "react-i18next";

import { ui } from "@/i18n/ui";
/**
 * Subscribe the React tree to UI chrome language changes.
 * One call at the app root is enough: child renders call ui() and read the
 * current language. Non-English interface languages are premium. Catalog
 * translations stay on their own premium path.
 */
export function useUiChrome(): void {
    useTranslation("ui");
}
