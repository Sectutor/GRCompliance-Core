import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { trpc } from '@/lib/trpc';
import { useClientContext } from '@/contexts/ClientContext';
import { isDemoTemplateClientId } from '@/lib/demoWorkspacePolicy';
import { shouldPersistClientSettingsOnBrandingChange } from '@/lib/brandingPersist';

export interface BrandingConfig {
    appName: string;
    logoUrl: string | null;
    logoDarkUrl?: string | null;
    faviconUrl?: string | null;
    primaryColor: string;
    logoSize: number; // Percentage scale (50-200)
    sidebarBg: string; // Left-hand color
    headingFont: string;
    bodyFont: string;
    portalTitle: string;
    baseFontSize: number; // 12px to 24px
    disableExternalFonts?: boolean;
    hidePoweredBy?: boolean;
    poweredByText?: string | null;
    loginWelcomeTitle?: string | null;
    loginWelcomeSubtitle?: string | null;
    supportEmail?: string | null;
    supportUrl?: string | null;
    privacyUrl?: string | null;
    termsUrl?: string | null;
}

export const CURATED_FONTS = [
    { name: 'Inter', family: 'Inter' },
    { name: 'Outfit', family: 'Outfit' },
    { name: 'Montserrat', family: 'Montserrat' },
    { name: 'Roboto', family: 'Roboto' },
    { name: 'Lexend', family: 'Lexend' },
    { name: 'Plus Jakarta Sans', family: 'Plus Jakarta Sans' },
];

export const BRAND_PRESETS = {
    eliteGuardian: {
        name: 'Elite Guardian',
        primaryColor: '#3B82F6',
        sidebarBg: '#020617',
        headingFont: 'Outfit',
        bodyFont: 'Inter',
        baseFontSize: 16,
        description: 'Deep navy and electric blue for a high-security authority look.'
    },
    modernAuditor: {
        name: 'Modern Auditor',
        primaryColor: '#6366F1',
        sidebarBg: '#F8FAFC',
        headingFont: 'Plus Jakarta Sans',
        bodyFont: 'Inter',
        baseFontSize: 16,
        description: 'Clean, minimalist, and trustworthy induction of clarity.'
    },
    cyberGothic: {
        name: 'Cyber Gothic',
        primaryColor: '#06B6D4',
        sidebarBg: '#000000',
        headingFont: 'Lexend',
        bodyFont: 'Inter',
        baseFontSize: 16,
        description: 'Pure black with cyan accents for a futuristic command center.'
    }
};

/**
 * Determines if text should be light or dark based on background color
 * Uses YIQ color space formula
 */
export const getContrastColor = (hexcolor: string) => {
    // If not a valid hex, return white for safety
    if (!hexcolor || hexcolor.length < 6) return '#ffffff';

    // Remove # if present
    const hex = hexcolor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
    return (yiq >= 128) ? '#000000' : '#ffffff';
};

interface BrandingContextType extends BrandingConfig {
    updateBranding: (config: Partial<BrandingConfig>, options?: { persist?: boolean }) => void;
    resetBranding: () => void;
}

import logoUrl from '../assets/logo.png';

const defaultBranding: BrandingConfig = {
    appName: 'GRCompliance',
    logoUrl: logoUrl,
    logoDarkUrl: null,
    faviconUrl: null,
    primaryColor: BRAND_PRESETS.eliteGuardian.primaryColor,
    logoSize: 100,
    sidebarBg: BRAND_PRESETS.eliteGuardian.sidebarBg,
    headingFont: BRAND_PRESETS.eliteGuardian.headingFont,
    bodyFont: BRAND_PRESETS.eliteGuardian.bodyFont,
    portalTitle: 'GRCompliance Portal',
    baseFontSize: 16,
    disableExternalFonts: false,
    hidePoweredBy: false,
    poweredByText: null,
    loginWelcomeTitle: null,
    loginWelcomeSubtitle: null,
    supportEmail: null,
    supportUrl: null,
    privacyUrl: null,
    termsUrl: null,
};

function readServerBootBranding(): Partial<BrandingConfig> | null {
    if (typeof window === 'undefined') return null;
    const boot = (window as any).__BRANDING__;
    if (!boot || typeof boot !== 'object' || boot.source === 'platform-default') return null;
    return boot as Partial<BrandingConfig>;
}

const BrandingContext = createContext<BrandingContextType | undefined>(undefined);

export const BrandingProvider = ({ children }: { children: React.ReactNode }) => {
    const { selectedClientId } = useClientContext();
    const utils = trpc.useUtils();

    // Fetch client-specific branding from database
    const { data: clientSettings, isLoading: settingsLoading } = trpc.settings.getClientSettings.useQuery(
        { clientId: selectedClientId || 0 },
        {
            enabled: !!selectedClientId,
            staleTime: 1000 * 60 * 5, // 5 min — prevents constant refetch loops
        }
    );

    // Hold mutate fn in a ref so useCallback deps stay stable
    const mutateFnRef = useRef<((args: any) => void) | null>(null);
    const resetFnRef = useRef<((args: any) => void) | null>(null);
    const updateSettingsMutation = trpc.settings.updateClientSettings.useMutation({
        onSuccess: () => {
            utils.settings.getClientSettings.invalidate({ clientId: selectedClientId });
        }
    });
    mutateFnRef.current = updateSettingsMutation.mutate;
    const resetSettingsMutation = trpc.settings.resetClientSettings.useMutation();
    resetFnRef.current = resetSettingsMutation.mutate;

    // Merge server-injected pre-auth branding (window.__BRANDING__), localStorage, and DB settings
    const [config, setConfig] = useState<BrandingConfig>(() => {
        const boot = readServerBootBranding();
        const saved = localStorage.getItem('branding-config-v3') || localStorage.getItem('branding-config-v2');
        let localParsed: Partial<BrandingConfig> = {};
        if (saved) {
            try {
                localParsed = JSON.parse(saved);
            } catch {
                localParsed = {};
            }
        }
        // If the server injected a domain/instance-default brand, prefer it over stale localStorage defaults
        return boot
            ? { ...defaultBranding, ...localParsed, ...boot, logoUrl: boot.logoUrl ?? localParsed.logoUrl ?? defaultBranding.logoUrl }
            : { ...defaultBranding, ...localParsed };
    });

    // Hydrate pre-auth / self-hosted partner branding from /api/public/branding (covers dev mode & SPA reloads)
    useEffect(() => {
        if (readServerBootBranding()) return;
        let cancelled = false;
        fetch('/api/public/branding')
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (cancelled || !data || data.source === 'platform-default') return;
                setConfig((prev) => ({
                    ...prev,
                    ...data,
                    logoUrl: data.logoUrl ?? prev.logoUrl,
                }));
            })
            .catch(() => {
                // Non-fatal: fall back to local defaults
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // Track last applied server branding to avoid infinite re-renders from TRPC refetch
    const lastAppliedRef = useRef<string | null>(null);

    // Update config when server settings are loaded — guarded by JSON comparison
    useEffect(() => {
        if (clientSettings?.brandingOverrides && settingsLoading === false) {
            const serialized = JSON.stringify(clientSettings.brandingOverrides);
            if (serialized === lastAppliedRef.current) return; // no change, skip
            lastAppliedRef.current = serialized;
            const serverBranding = clientSettings.brandingOverrides as Partial<BrandingConfig>;
            setConfig(prev => ({ ...prev, ...serverBranding }));
        }
    }, [clientSettings, settingsLoading]);

    useEffect(() => {
        localStorage.setItem('branding-config-v3', JSON.stringify(config));

        // Apply variables to document root
        const root = document.documentElement;
        root.style.setProperty('--primary', config.primaryColor);
        root.style.setProperty('--sidebar', config.sidebarBg);

        const sidebarFg = getContrastColor(config.sidebarBg);
        root.style.setProperty('--sidebar-foreground', sidebarFg);
        root.style.setProperty('--sidebar-border', sidebarFg === '#ffffff' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)');

        // Font Loading Logic — skipped when disableExternalFonts is enabled (air-gapped / strict-GDPR self-host)
        if (!config.disableExternalFonts) {
            const fontsToLoad = [config.headingFont, config.bodyFont].filter(Boolean);
            fontsToLoad.forEach(font => {
                if (typeof font !== 'string') return;
                const fontId = `branding-font-${font.replace(/\s+/g, '-').toLowerCase()}`;
                if (!document.getElementById(fontId)) {
                    const link = document.createElement('link');
                    link.id = fontId;
                    link.rel = 'stylesheet';
                    link.crossOrigin = 'anonymous';
                    link.href = `https://fonts.googleapis.com/css2?family=${font.replace(/\s+/g, '+')}:wght@400;500;600;700&display=swap`;
                    document.head.appendChild(link);
                }
            });
        }

        // Apply fonts (fall back to clean system UI stack when external fonts are disabled)
        const systemStack = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        if (config.disableExternalFonts) {
            root.style.setProperty('--font-heading', systemStack);
            root.style.setProperty('--font-body', systemStack);
        } else {
            if (config.headingFont) root.style.setProperty('--font-heading', `${config.headingFont}, sans-serif`);
            if (config.bodyFont) root.style.setProperty('--font-body', `${config.bodyFont}, sans-serif`);
        }

        // Apply font scale to root
        if (config.baseFontSize) {
            root.style.fontSize = `${config.baseFontSize}px`;
        } else {
            root.style.fontSize = `16px`; // fallback
        }

        // Apply typography globally if needed
        document.body.style.fontFamily = `var(--font-body)`;

        // Update document title
        if (config.portalTitle) {
            document.title = config.portalTitle;
        }

        // Update favicon dynamically when white-label faviconUrl is configured
        if (config.faviconUrl) {
            let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.head.appendChild(link);
            }
            if (link.href !== config.faviconUrl) {
                link.href = config.faviconUrl;
            }
        }
    }, [config]);

    const selectedClientIdRef = useRef(selectedClientId);
    selectedClientIdRef.current = selectedClientId;
    const configRef = useRef(config);
    configRef.current = config;

    const updateBranding = useCallback((newConfig: Partial<BrandingConfig>, options?: { persist?: boolean }) => {
        const prev = configRef.current;
        const changed = (Object.keys(newConfig) as (keyof BrandingConfig)[]).some(
            (key) => newConfig[key] !== prev[key],
        );
        const updated = { ...prev, ...newConfig };
        configRef.current = updated;
        setConfig(updated);
        localStorage.setItem('branding-config-v3', JSON.stringify(updated));
        const cid = selectedClientIdRef.current;
        if (shouldPersistClientSettingsOnBrandingChange({
            source: options?.persist === false ? "view-sync" : "user-edit",
            clientId: cid,
            isTemplateClient: typeof cid === "number" && isDemoTemplateClientId(cid),
            changed,
        })) {
            mutateFnRef.current?.({
                clientId: cid,
                brandingOverrides: newConfig
            });
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // stable — reads current values via refs

    const resetBranding = useCallback(() => {
        setConfig(defaultBranding);
        localStorage.setItem('branding-config-v3', JSON.stringify(defaultBranding));
        
        // Reset server settings if we have a clientId
        if (selectedClientId && selectedClientId > 0 && !isDemoTemplateClientId(selectedClientId)) {
            resetFnRef.current?.({ clientId: selectedClientId });
        }
    }, [selectedClientId]);

    return (
        <BrandingContext.Provider value={{ ...config, updateBranding, resetBranding }}>
            {children}
        </BrandingContext.Provider>
    );
};

export const useBranding = () => {
    const context = useContext(BrandingContext);
    if (!context) {
        throw new Error('useBranding must be used within a BrandingProvider');
    }
    return context;
};

export const BrandLogo = ({ className = "", showText = false, invert = false }: { className?: string, showText?: boolean, invert?: boolean }) => {
    const { appName, logoUrl: configLogoUrl, logoDarkUrl, logoSize } = useBranding();
    const scale = (logoSize / 100) * 1.2; // Adjusted base scale

    // Prefer dark-background logo variant when inverted (e.g. dark sidebar)
    const displayLogo = (invert && logoDarkUrl) ? logoDarkUrl : configLogoUrl;

    return (
        <div className={`flex items-center gap-2 ${className}`}>
            {displayLogo ? (
                <img
                    src={displayLogo}
                    alt={appName}
                    className="h-12 w-auto object-contain transition-all"
                    style={{ height: `${3 * scale}rem` }}
                />
            ) : (
                <div
                    className={`${invert ? 'bg-white/20' : 'bg-blue-600/10'} p-2 rounded-lg transition-all`}
                    style={{ transform: `scale(${scale})` }}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`h-8 w-8 ${invert ? 'text-white' : 'text-blue-600'}`}
                    >
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                    </svg>
                </div>
            )}
            {showText && !displayLogo && <span className={`font-bold text-lg tracking-tight ${invert ? 'text-white' : ''}`}>{appName}</span>}
        </div>
    );
};
