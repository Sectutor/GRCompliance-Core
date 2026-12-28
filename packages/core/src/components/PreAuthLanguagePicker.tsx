import { ui } from "@/i18n/ui";
import { useUiChrome } from "@/i18n/useUiChrome";
import { changeLanguage, supportedLanguages } from "@/i18n/config";
import { normalizeUiLanguage } from "@/i18n/preAuthLocale";
import type { UiLanguageAccess } from "@/lib/i18n/uiLanguageAccess";
import { Globe } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

/**
 * Compact pre-auth language picker.
 * Choosing a language loads that locale chunk, writes localStorage, and
 * sets `<html lang>` without a navigation.
 * The server-wide edition decides whether a non-English choice sticks.
 */
export function PreAuthLanguagePicker({ languageAccess = "open" }: { languageAccess?: UiLanguageAccess }) {
    useUiChrome();
    const { i18n } = useTranslation("ui");
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listId = useId();
    const current = normalizeUiLanguage(i18n.language) ?? "en";
    const currentIndex = Math.max(0, supportedLanguages.findIndex((language) => language.code === current));
    const currentLanguage = supportedLanguages[currentIndex];
    const label = ui("selectLanguage");

    useEffect(() => {
        if (!open) return;
        const closeOnPointer = (event: MouseEvent) => {
            const target = event.target as Node;
            if (listRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
            setOpen(false);
        };
        document.addEventListener("mousedown", closeOnPointer);
        return () => document.removeEventListener("mousedown", closeOnPointer);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.focus();
    }, [open, activeIndex]);

    useEffect(() => {
        if (languageAccess !== "locked") return;
        if (current === "en") return;
        void changeLanguage("en");
    }, [languageAccess, current]);

    const choose = async (code: string) => {
        if (languageAccess !== "open" && code !== "en") {
            setOpen(false);
            buttonRef.current?.focus();
            return;
        }
        await changeLanguage(code);
        setOpen(false);
        buttonRef.current?.focus();
    };

    const openList = () => {
        setActiveIndex(currentIndex);
        setOpen(true);
    };

    const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openList();
        }
    };

    const moveActive = (next: number) => {
        const count = supportedLanguages.length;
        setActiveIndex((next + count) % count);
    };

    const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            buttonRef.current?.focus();
            return;
        }
        if (event.key === "ArrowDown") {
            event.preventDefault();
            moveActive(activeIndex + 1);
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            moveActive(activeIndex - 1);
            return;
        }
        if (event.key === "Home") {
            event.preventDefault();
            setActiveIndex(0);
            return;
        }
        if (event.key === "End") {
            event.preventDefault();
            setActiveIndex(supportedLanguages.length - 1);
            return;
        }
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            const language = supportedLanguages[activeIndex];
            if (language) void choose(language.code);
        }
    };

    return (
        <div className="pointer-events-none fixed top-3 right-3 z-[80] sm:top-4 sm:right-4">
            <div className="pointer-events-auto relative">
                <button
                    ref={buttonRef}
                    type="button"
                    className="inline-flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-md hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    aria-label={`${label}, ${currentLanguage?.nativeName ?? current}`}
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    onClick={() => {
                        if (open) setOpen(false);
                        else openList();
                    }}
                    onKeyDown={onButtonKeyDown}
                >
                    <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{currentLanguage?.nativeName ?? current}</span>
                </button>
                {open && (
                    <div
                        ref={listRef}
                        id={listId}
                        role="listbox"
                        aria-label={label}
                        tabIndex={-1}
                        onKeyDown={onListKeyDown}
                        className="absolute right-0 z-[81] mt-1 max-h-[min(24rem,calc(100vh-4.5rem))] w-[min(16rem,calc(100vw-1.5rem))] overflow-auto rounded-md border border-slate-200 bg-white py-1 text-slate-900 shadow-lg"
                    >
                        {supportedLanguages.map((language, index) => (
                            <button
                                key={language.code}
                                type="button"
                                role="option"
                                data-index={index}
                                aria-selected={language.code === current}
                                tabIndex={-1}
                                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 focus:outline-none ${language.code === current ? "font-semibold" : ""}`}
                                onClick={() => void choose(language.code)}
                            >
                                <span className="flex-1">{language.nativeName}</span>
                                {languageAccess === "locked" && language.code !== "en" && (
                                    <span className="text-xs text-slate-500" data-language-locked="true" title={ui("availableInPremium")}>
                                        {ui("premium")}
                                    </span>
                                )}
                            </button>
                        ))}
                        {languageAccess === "locked" && (
                            <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
                                {ui("availableInPremium")}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
