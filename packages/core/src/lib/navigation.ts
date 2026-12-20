import { Shield, FileText, BookOpen, Sparkles, Link, ClipboardCheck, AlertTriangle, Code, Activity, Compass, Flag, Brain, Building2, Users, FileBarChart, Calendar, Bell, Settings, ListTodo, MessageSquare, History, GraduationCap, Palette, ClipboardList, ShieldCheck, ShoppingBag, Inbox } from "lucide-react";

export const handbookTemplatesNavItem = {
    icon: BookOpen,
    label: "Handbook Templates",
    path: "/handbook-templates",
    isPremium: true as const,
};

/**
 * AI Governance sidebar item. Premium workspaces nest the handbook catalogue
 * under this item. Other editions keep the direct AI Governance link.
 */
export function aiGovernanceSidebarItem(isPremium: boolean) {
    const item = {
        icon: Brain,
        label: "AI Governance",
        path: "/ai-governance",
        isPremium: true as const,
    };
    if (!isPremium) return item;
    return {
        ...item,
        submenu: [
            { label: "Overview", path: "/ai-governance" },
            handbookTemplatesNavItem,
        ],
    };
}

export type AiAppSecurityNode = {
    labelKey: "aiGovernance" | "overview" | "handbookTemplates" | "threatmodeling" | "securityprojects";
    path: string;
    isPremium?: boolean;
    submenu?: AiAppSecurityNode[];
};

/** Children of AI & App Security. Handbook Templates is inside AI Governance, not beside it. */
export function aiAppSecuritySubmenu(isPremium: boolean): AiAppSecurityNode[] {
    const governance: AiAppSecurityNode = isPremium
        ? {
            labelKey: "aiGovernance",
            path: "/ai-governance",
            isPremium: true,
            submenu: [
                { labelKey: "overview", path: "/ai-governance" },
                { labelKey: "handbookTemplates", path: "/handbook-templates", isPremium: true },
            ],
        }
        : { labelKey: "aiGovernance", path: "/ai-governance", isPremium: true };
    return [
        governance,
        { labelKey: "threatmodeling", path: "/dev/projects" },
        { labelKey: "securityprojects", path: "/projects" },
    ];
}

export const clientSpecificMenuItems = [
    { icon: Inbox, label: "Action Center", path: "/action-center" },
    { icon: Shield, label: "Controls", path: "/client-controls" },
    { icon: ClipboardList, label: "Requirements", path: "/compliance-requirements" },
    { icon: FileText, label: "Policies", path: "/client-policies" },
    { icon: BookOpen, label: "Knowledge Base", path: "/knowledge-base" },
    { icon: Link, label: "Mappings", path: "/mappings" },

    { icon: ClipboardCheck, label: "Evidence", path: "/evidence" },
    { icon: AlertTriangle, label: "Risk Management", path: "/risks" },
    { icon: Code, label: "Threat Modeling", path: "/dev/projects" },
    { icon: Activity, label: "Gap Analysis", path: "/gap-analysis" },
    { icon: ShieldCheck, label: "Audit Manager", path: "/audit-manager" },
    { icon: Compass, label: "Compliance Journey", path: "/compliance-journey" },
    { icon: Flag, label: "Discovery Wizard", path: "/readiness/wizard" },
    aiGovernanceSidebarItem(true),

    {
        icon: Building2, label: "Federal Hub", path: "/federal", submenu: [
            { label: "FIPS 199 Categorization", path: "/federal/fips-199" },
            { label: "SSP (NIST 800-171)", path: "/federal/ssp-171" },
            { label: "SSP (NIST 800-172)", path: "/federal/ssp-172" },
            { label: "SAR Report", path: "/federal/sar" },
            { label: "POA&M (NIST 171)", path: "/federal/poam" },
        ]
    },
    { icon: Users, label: "People", path: "/people" },
    { icon: FileBarChart, label: "RACI Matrix", path: "/raci-matrix" },
    { icon: Calendar, label: "Calendar", path: "/calendar" },
    { icon: Bell, label: "Notifications", path: "/notifications" },
    { icon: FileBarChart, label: "Reports", path: "/reports" },
    { icon: Settings, label: "Settings", path: "/settings" },
    { icon: ShoppingBag, label: "Plugins", path: "/settings/plugins" },
    { icon: ListTodo, label: "Tasks", path: "/tasks" },
    { icon: MessageSquare, label: "Communication", path: "/communication" },
    { icon: History, label: "Activity Log", path: "/activity" },
    { icon: GraduationCap, label: "Personnel Compliance", path: "/personnel-compliance" },
    { icon: Palette, label: "White-Label Branding", path: "/settings?tab=branding" },
];

export function resolveNavigationPath(itemPath: string | undefined | null, clientId: number | null): string {
    if (!itemPath) return '';   // submenu-only parents have no path
    if (!clientId) return itemPath;

    const [purePath, query] = itemPath.split('?');
    const queryStr = query ? `?${query}` : '';

    // Public questionnaire routes (vendor response tokens) should not be rewritten
    if (purePath.startsWith('/questionnaire/')) return itemPath;

    if (purePath === "/action-center") return `/clients/${clientId}/action-center${queryStr}`;
    if (purePath === "/access-reviews") return `/clients/${clientId}/access-reviews${queryStr}`;
    if (purePath === "/governance") return `/clients/${clientId}/governance${queryStr}`;
    if (purePath === "/governance/workbench") return `/clients/${clientId}/governance/workbench${queryStr}`;
    if (purePath === "/compliance") return `/clients/${clientId}/compliance${queryStr}`;
    if (purePath === "/client-dashboard") return `/clients/${clientId}?tab=dashboard${query ? '&' + query : ''}`;
    if (purePath === "/client-controls") return `/clients/${clientId}/controls${queryStr}`;
    if (purePath === "/compliance-requirements") return `/compliance-requirements${queryStr}`;
    if (purePath === "/client-policies") return `/clients/${clientId}/policies${queryStr}`;
    if (purePath === "/audit-readiness") return `/clients/${clientId}/audit-readiness${queryStr}`;
    if (purePath === "/readiness/wizard") return `/clients/${clientId}/readiness/wizard${queryStr}`;
    if (purePath === "/intake") return `/clients/${clientId}/intake${queryStr}`;
    if (purePath === "/board-summary") return `/clients/${clientId}/board-summary${queryStr}`;
    if (purePath === "/communication") return `/clients/${clientId}/communication${queryStr}`;
    if (purePath === "/ai-governance") return `/clients/${clientId}/ai-governance${queryStr}`;
    if (purePath === "/ai-threat-modeling") return `/clients/${clientId}/ai-threat-modeling${queryStr}`;
    if (purePath === "/guides") return `/clients/${clientId}/guides${queryStr}`;
    if (purePath === "/activity") return `/clients/${clientId}/activity${queryStr}`;
    if (purePath === "/agents" || purePath.startsWith("/agents/")) return `/clients/${clientId}${purePath}${queryStr}`;
    if (purePath === "/start-here") return `/clients/${clientId}/start-here${queryStr}`;
    if (purePath === "/readiness/roadmap") return `/clients/${clientId}/start-here${queryStr}`;
    if (purePath === "/roadmap") return `/clients/${clientId}/roadmap/dashboard${queryStr}`;
    if (purePath === "/roadmap/dashboard") return `/clients/${clientId}/roadmap/dashboard${queryStr}`;
    if (purePath === "/implementation") return `/clients/${clientId}/implementation${queryStr}`;
    if (purePath === "/implementation/dashboard") return `/clients/${clientId}/implementation${queryStr}`;
    if (purePath === "/evidence") return `/clients/${clientId}/evidence${queryStr}`;
    if (purePath === "/compliance-journey") return `/clients/${clientId}/compliance-journey${queryStr}`;
    if (purePath === "/onboarding") return `/onboarding${queryStr}`;
    if (purePath === "/gap-analysis") return `/clients/${clientId}/gap-analysis${queryStr}`;
    if (purePath === "/training/management") return `/clients/${clientId}/training/management${queryStr}`;
    if (purePath === "/personnel-compliance") return `/clients/${clientId}/personnel-compliance${queryStr}`;
    if (purePath === "/audit-hub") return `/clients/${clientId}/audit-hub${queryStr}`;
    if (purePath === "/audit-manager") return `/clients/${clientId}/audit-manager${queryStr}`;
    if (purePath === "/audit-git-verification") return `/clients/${clientId}/audit-git-verification${queryStr}`;
    if (purePath === "/reports") return `/clients/${clientId}/reports${queryStr}`;
    if (purePath === "/trust-center") return `/trust-center/${clientId}${queryStr}`;
    if (purePath === "/projects") return `/clients/${clientId}/projects${queryStr}`;
    if (purePath === "/marketplace") return `/clients/${clientId}/marketplace${queryStr}`;
    if (purePath === "/essential-eight") return `/clients/${clientId}/essential-eight${queryStr}`;
    if (purePath === "/nist-csf-2") return `/clients/${clientId}/nist-csf-2${queryStr}`;
    if (purePath === "/cisa-ztmm-2") return `/clients/${clientId}/cisa-ztmm-2${queryStr}`;
    if (purePath === "/cmmc-2") return `/clients/${clientId}/cmmc-2${queryStr}`;
    if (purePath === "/c2m2-2.1") return `/clients/${clientId}/c2m2-2.1${queryStr}`;
    if (purePath === "/settings") return `/clients/${clientId}/settings${queryStr}`;
    if (purePath === "/settings/license") return `/clients/${clientId}/settings/license${queryStr}`;
    if (purePath === "/settings/plugins") return `/clients/${clientId}/settings/plugins${queryStr}`;
    if (purePath === "/compliance-obligations") return `/clients/${clientId}/compliance-obligations${queryStr}`;
    if (purePath === "/frameworks") return `/frameworks${queryStr}`;
    if (purePath === "/questionnaires") return `/clients/${clientId}/questionnaires${queryStr}`;
    if (purePath === "/answer-library") return `/clients/${clientId}/answer-library${queryStr}`;
    if (purePath === "/risk-register/critical") return `/clients/${clientId}/risks/critical${queryStr}`;
    if (purePath.startsWith("/risk-register")) return `/clients/${clientId}/risks/register${queryStr}`;
    if (purePath === "/audit-prep") return `/clients/${clientId}/audit-hub${queryStr}`;
    if (purePath.startsWith("/vendors/assessments/overdue")) return `/clients/${clientId}/vendors/assessments/overdue${queryStr}`;

    const menuPaths = clientSpecificMenuItems.flatMap((cItem) => {
        const nested = "submenu" in cItem && Array.isArray(cItem.submenu)
            ? cItem.submenu.flatMap((sub) => (sub.path ? [sub.path] : []))
            : [];
        return cItem.path ? [cItem.path, ...nested] : nested;
    });
    const isClientSubRoute = menuPaths.includes(purePath) ||
        purePath.startsWith('/risks') ||
        purePath.startsWith('/vendors') ||
        purePath.startsWith('/business-continuity') ||
        purePath.startsWith('/federal') ||
        purePath.startsWith('/nist') ||
        purePath.startsWith('/privacy') ||
        purePath.startsWith('/plugins') ||
        purePath.startsWith('/workflows') ||
        purePath.startsWith('/cyber') ||
        purePath.startsWith('/ai-governance') ||
        purePath.startsWith('/handbook-templates') ||
        purePath.startsWith('/guides') ||
        purePath.startsWith('/iso27001') ||
        purePath.startsWith('/roadmap') ||
        purePath.startsWith('/readiness') ||
        purePath.startsWith('/compliance-journey') ||
        purePath.startsWith('/assurance') ||
        purePath.startsWith('/implementation') ||
        purePath === '/asvs' ||
        purePath === '/samm' ||
        purePath === '/nist-csf-2' ||
        purePath === '/cisa-ztmm-2' ||
        purePath === '/cmmc-2' ||
        purePath === '/metrics';

    if (isClientSubRoute) {
        return `/clients/${clientId}${purePath}${queryStr}`;
    }

    return itemPath;
}

/**
 * True when a nav item matches the current location.
 * An item that names a tab matches that tab only. A prefix match does not
 * treat `/settings?tab=backup-restore` as every other settings tab.
 */
export function isPathActive(navPath: string, currentPath: string, currentSearch: string): boolean {
    try {
        const baseUrl = "http://localhost";
        const navUrl = new URL(navPath, baseUrl);
        const currUrl = new URL(currentPath + currentSearch, baseUrl);

        if (navUrl.pathname === currUrl.pathname && navUrl.search === currUrl.search) return true;

        const navTab = navUrl.searchParams.get("tab");
        const currTab = currUrl.searchParams.get("tab");

        if (navTab) {
            return navUrl.pathname === currUrl.pathname && navTab === currTab;
        }

        const navIsClientBase = navUrl.pathname.match(/^\/clients\/\d+$/);
        const currIsClientBase = currUrl.pathname.match(/^\/clients\/\d+$/);

        if (navIsClientBase && currIsClientBase) {
            if (currTab) return false;
            return true;
        }

        if (navUrl.pathname === "/clients") {
            return currUrl.pathname === "/clients";
        }

        if (navIsClientBase && currUrl.pathname.startsWith(navUrl.pathname) && currUrl.pathname !== navUrl.pathname) {
            return false;
        }

        if (navUrl.pathname !== "/" && navUrl.pathname !== "/dashboard" && currUrl.pathname.startsWith(navUrl.pathname)) {
            const nextChar = currUrl.pathname.charAt(navUrl.pathname.length);
            if (!nextChar || nextChar === "/") return true;
        }

        return false;
    } catch {
        return currentPath + currentSearch === navPath;
    }
}

/** The AI Governance row should open and mark active when one of its pages matches. */
export function aiGovernanceSectionActive(item: { path?: string; submenu?: Array<{ path?: string }> }, locationPath: string, locationSearch: string, clientId: number | null): boolean {
    const paths = [item.path, ...(item.submenu?.map((sub) => sub.path) ?? [])].filter((path): path is string => !!path);
    return paths.some((path) => isPathActive(resolveNavigationPath(path, clientId), locationPath, locationSearch));
}
