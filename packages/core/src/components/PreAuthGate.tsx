import { PreAuthLanguagePicker } from "@/components/PreAuthLanguagePicker";
import { useUiChrome } from "@/i18n/useUiChrome";
import { useUiLanguageAccess } from "@/i18n/useUiLanguageAccess";
import type { ComponentType } from "react";

/** Public pages shown before an account language exists. The edition is server-wide. */
export function PreAuthGate({ component: Page }: { component: ComponentType }) {
    useUiChrome();
    const languageAccess = useUiLanguageAccess();
    return (
        <>
            <PreAuthLanguagePicker languageAccess={languageAccess} />
            <Page />
        </>
    );
}
