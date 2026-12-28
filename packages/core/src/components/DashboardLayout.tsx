import { accountDateLocale } from "@/i18n/formatLocale";
import FreeYearUpgradeBar from "@/components/FreeYearUpgradeBar";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback } from "@complianceos/ui/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@complianceos/ui/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
  SidebarInset,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
} from "@complianceos/ui/ui/sidebar";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@complianceos/ui/ui/collapsible";
import { Badge } from "@complianceos/ui/ui/badge";
import { getLoginUrl } from "@/const";
import { useIsMobile } from "@/hooks/useMobile";
import {
  LayoutDashboard, LogOut, PanelLeft, Users, User, Shield, FileText, Calendar,
  Link, ClipboardCheck, FileBarChart, Bell, Settings, BookOpen, ChevronRight,
  ChevronDown, Scale, Award, Lock, History, AlertTriangle, Activity, Database, Bug,
  ClipboardList, Megaphone, Building2, ListTodo, MessageSquare, Star, LayoutGrid, Inbox, Sparkles, Briefcase, Rocket, ShieldAlert, Globe, ShieldCheck, Zap, Target, Search, Code, Radar, Brain, Compass, Flag, GraduationCap, Video, Upload, X, Loader2, Cloud, GitBranch, Server, Key, Palette, Bot, UserCheck
} from "lucide-react";
import { Timer } from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useLocation, Redirect } from "wouter";
import { DashboardLayoutSkeleton } from './DashboardLayoutSkeleton';
import DemoRetentionBanner from './DemoRetentionBanner';
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { GlobalSearch } from "./GlobalSearch";
import { PersonaSwitcher } from "./PersonaSwitcher";
import {
  isRouteVisibleForPreferences,
  loadWorkspaceUxPreferences,
  subscribeWorkspaceUxPreferences,
} from "@/lib/persona/workspacePersona";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTranslation } from "@/hooks/useTranslation";
import { APPLY_ACCOUNT_LANGUAGE_FLAG, applyAccountLanguage, shouldApplyServerLanguage } from "@/i18n/accountLanguage";
import { changeLanguage } from "@/i18n/config";
import { useUiLanguageAccess } from "@/i18n/useUiLanguageAccess";
import { isUiLanguage } from "@/i18n/languages";
import { useClientContext } from "@/contexts/ClientContext";
import { trpc } from "@/lib/trpc";
import { CopilotButton } from "@complianceos/premium/components/advisor/CopilotButton";
import { CopilotPanel } from "@complianceos/premium/components/advisor/CopilotPanel";

import { HelpDrawer } from "@/components/help/HelpDrawer";
import { openSystemFeedbackModal } from "@/components/SystemFeedbackModal";
import { GlobalReturnNav } from "@/components/GlobalReturnNav";
import { SidebarQuickMenu } from "@/components/SidebarQuickMenu";
import { isPremiumPath, getModuleForPath } from "@/lib/featureTiers";
import { CopilotHelpTrigger } from "@complianceos/premium/components/advisor/CopilotHelpTrigger";
import { TourProvider } from "./TourProvider";
import { useBranding, BrandLogo, CURATED_FONTS, getContrastColor } from "@/config/branding";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@complianceos/ui/ui/dialog";
import { Label } from "@complianceos/ui/ui/label";
import { Slider } from "@complianceos/ui/ui/slider";
import { ui } from "@/i18n/ui";
// Force rebuild
import { toast } from "sonner";
import { NotificationCenter } from "./notifications/NotificationCenter";
import { resolveNavigationPath, aiAppSecuritySubmenu, clientSpecificMenuItems, isPathActive, type AiAppSecurityNode } from "@/lib/navigation";
import { headerRouteTitleKey } from "@/lib/routeTitles";
import { sidebarWorkspaceId, sidebarWorkspaceLabel } from "@/lib/sidebarWorkspace";

// ... (existing imports)

function globalMenuItems(t: (key: string) => string) {
  return [
  { icon: LayoutDashboard, label: t("dashboard"), path: "/dashboard" },
  { icon: Rocket, label: t("clientOnboarding"), path: "/onboarding" }, // New
  { icon: Users, label: t("clients"), path: "/clients" },
  { icon: Shield, label: t("globalControlLibrary"), path: "/controls" },
  { icon: FileText, label: t("policyTemplates"), path: "/policy-templates" },
  { icon: Scale, label: t("complianceObligations"), path: "/compliance-obligations" },
  { icon: Target, label: t("strategicRoadmaps"), path: "/roadmap" },
  { icon: Calendar, label: t("implementationPlans"), path: "/implementation" },
];
}

function learningZoneMenuItem(t: (key: string) => string) {
  return {
  icon: BookOpen, label: t("learningZone"), path: "/learning", submenu: [
    { label: t("iso27001"), path: "/learning/iso-27001" },
    { label: t("soc2"), path: "/learning/soc-2" },
    { label: t("gdpr"), path: "/learning/gdpr" },
    { label: t("hipaa"), path: "/learning/hipaa" },
    { label: t("cmmc"), path: "/learning/cmmc" },
    { label: t("pciDss"), path: "/learning/pci-dss" },
    { label: t("nistCsf"), path: "/learning/nist-csf" },
  ]
};
}

function adminMenuItems(t: (key: string) => string) {
  return [
  { label: t("organizations"), path: "/admin/organizations" },
  { label: t("userManagement"), path: "/admin/user-management" },
  { label: t("userInvitations"), path: "/admin/invitations" },
  { label: t("auditLogs"), path: "/admin/audit" },
  { label: t("llmSettings"), path: "/admin/llm" },
  { label: t("translations"), path: "/admin/translations" },
  { label: t("billing"), path: "/admin/billing" },
  { label: t("globalCrm"), path: "/admin/crm" },
  { label: t("systemFeedback"), path: "/admin/system-feedback" },
  { label: t("systemUpdate"), path: "/admin/updates" },
];
}

function adminMenuItem(t: (key: string) => string) {
  return {
  icon: Lock, label: t("adminconsole"), path: "/admin", submenu: adminMenuItems(t)
};
}



const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 200;
const MAX_WIDTH = 480;

export default function DashboardLayout({
  children,
  fullWidth = false,
}: {
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { loading, user, signOut } = useAuth();
  const { t } = useTranslation("navigation");
  const { selectedClientId } = useClientContext();
  const branding = useBranding();
  const { appName } = branding;

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  // Redirect Auditors to their clean room
  if (user?.user_metadata?.role === 'auditor' && selectedClientId) {
    return <Redirect to={`/clients/${selectedClientId}/audit-hub`} />;
  }

  if (loading) {
    return <DashboardLayoutSkeleton />
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-8 p-8 max-w-md w-full">
          <div className="flex flex-col items-center gap-6">
            <Shield className="h-16 w-16 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-center">
              {t("signInTo", { app: appName })}
            </h1>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              {t("signInBody")}
            </p>
          </div>
          <Button
            onClick={() => {
              window.location.href = getLoginUrl();
            }}
            size="lg"
            className="w-full shadow-lg hover:shadow-xl transition-all"
          >
            {t("signIn")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider
      defaultOpen={true}
      style={
        {
          "--sidebar-width": `${sidebarWidth}px`,
          "--sidebar": branding.sidebarBg,
          "--sidebar-foreground": getContrastColor(branding.sidebarBg),
          "--primary": branding.primaryColor,
        } as CSSProperties
      }
    >
      <TourProvider>
        <DashboardLayoutContent setSidebarWidth={setSidebarWidth} fullWidth={fullWidth}>
          {children}
        </DashboardLayoutContent>
      </TourProvider>
    </SidebarProvider>
  );
}

type DashboardLayoutContentProps = {
  children: React.ReactNode;
  setSidebarWidth: (width: number) => void;
  fullWidth?: boolean;
};

function DashboardLayoutContent({
  children,
  setSidebarWidth,
  fullWidth = false,
}: DashboardLayoutContentProps) {
  const { user, signOut } = useAuth();
  const { t } = useTranslation("navigation");
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const sidebarContentRef = useRef<HTMLDivElement>(null);

  // Preserve sidebar scroll position across page mounts and keep the active menu item in view
  useEffect(() => {
    const el = sidebarContentRef.current;
    if (!el) return;
    try {
      const saved = sessionStorage.getItem("sidebar-scroll-top");
      if (saved) {
        el.scrollTop = parseInt(saved, 10) || 0;
      }
    } catch {
      // ignore storage errors
    }

    const raf = requestAnimationFrame(() => {
      const container = sidebarContentRef.current;
      if (!container) return;
      const activeEl = container.querySelector('[data-active="true"]') as HTMLElement | null;
      if (!activeEl) return;
      const containerRect = container.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      const outOfView = itemRect.top < containerRect.top + 16 || itemRect.bottom > containerRect.bottom - 16;
      if (outOfView) {
        activeEl.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
        try {
          sessionStorage.setItem("sidebar-scroll-top", String(container.scrollTop));
        } catch {
          // ignore
        }
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [location]);
  const isMobile = useIsMobile();
  const [menuSearch, setMenuSearch] = useState("");
  const {
    appName,
    logoUrl,
    primaryColor,
    updateBranding,
    resetBranding,
    logoSize,
    sidebarBg,
    headingFont,
    bodyFont,
    baseFontSize
  } = useBranding();
  const [brandingOpen, setBrandingOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("imageFileRequired"));
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error(t("imageTooLarge"));
      return;
    }

    setIsUploadingLogo(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      updateBranding({ logoUrl: result });
      setIsUploadingLogo(false);
      toast.success(t("logoUploaded"));
    };
    reader.onerror = () => {
      toast.error(t("logoReadFailed"));
      setIsUploadingLogo(false);
    };
    reader.readAsDataURL(file);
  };

  // Extract client ID from URL if present
  const clientIdMatch = location.match(/\/clients\/(\d+)/);
  const activeClientId = clientIdMatch ? parseInt(clientIdMatch[1], 10) : null;

  // Use persistent client context
  const { selectedClientId, setSelectedClientId, clearSelectedClient, userRole: clientRole } = useClientContext();
  const { data: accessibleClients } = trpc.clients.list.useQuery(undefined, {
    retry: false,
    staleTime: 60_000,
  });
  const membershipKnown = Array.isArray(accessibleClients);
  // A denied /clients/:id link is stored before the guard redirects. Replace
  // that id with a workspace this user can open, and do not keep the denied
  // number as the sidebar label.
  const candidateClientId = selectedClientId ?? activeClientId;
  const resolvedClientId = membershipKnown
    ? sidebarWorkspaceId(candidateClientId, accessibleClients)
    : candidateClientId;
  const persistentClientId = resolvedClientId ?? null;

  useEffect(() => {
    if (!membershipKnown || candidateClientId == null || resolvedClientId === selectedClientId) return;
    if (resolvedClientId == null) {
      if (selectedClientId != null) clearSelectedClient();
      return;
    }
    setSelectedClientId(resolvedClientId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("selectedClientId", String(resolvedClientId));
    }
  }, [membershipKnown, candidateClientId, resolvedClientId, selectedClientId, setSelectedClientId, clearSelectedClient]);



  // Only fetch client data if we're on a client-specific page
  const isClientSpecificPage = location.includes('/clients/') || location.includes('/client-');
  const shouldFetchClient = !!persistentClientId &&
    typeof persistentClientId === 'number' &&
    persistentClientId > 0 &&
    isClientSpecificPage;



  const { data: clientInfo, error: clientError } = trpc.clients.get.useQuery(
    { id: persistentClientId as number },
    {
      enabled: shouldFetchClient,
      retry: false
    }
  );
  const listedWorkspace = membershipKnown
    ? accessibleClients.find((row) => row.id === persistentClientId)
    : undefined;
  const confirmedName = clientInfo && clientInfo.id === persistentClientId
    ? (clientInfo.portalTitle || clientInfo.name)
    : null;
  const sidebarTitle = sidebarWorkspaceLabel(
    listedWorkspace,
    membershipKnown ? confirmedName : (clientInfo?.portalTitle || clientInfo?.name),
  );
  const sidebarLabel = sidebarTitle
    || (membershipKnown && listedWorkspace && persistentClientId
      ? ui("client4", { persistentClientId })
      : null);

  useEffect(() => {
    if (clientError && clientError.data?.code === 'FORBIDDEN' && isClientSpecificPage) {
      // Clear invalid client ID
      console.warn("Access denied for client ID", persistentClientId, "Clearing context.");
      clearSelectedClient();

      // Instead of auto-redirecting (which causes loops), just show a toast or let the user navigate
      // If we really must redirect, do it only if we are deep in a client route
      // But for now, let's stop the loop.
      if (location !== '/dashboard') {
        // toast.error("Access denied to this workspace. Redirecting to dashboard...");
        // setTimeout(() => setLocation('/dashboard'), 1000);
        // For now, FORCE redirect only if we are sure it won't loop
        setLocation('/dashboard');
      }
    }
  }, [clientError, persistentClientId, setLocation, isClientSpecificPage, location, clearSelectedClient]);

  // Sync planTier to ClientContext so pages can use it
  const { setPlanTier } = useClientContext();
  useEffect(() => {
    if (clientInfo && isClientSpecificPage) {
      // Avoid infinite loops by checking equality if possible, though React state setter handles primitives well
      setPlanTier(clientInfo.planTier);
    }
  }, [clientInfo, setPlanTier, isClientSpecificPage]);

  const finalSidebarBg = clientInfo?.sidebarBg || clientInfo?.brandSecondaryColor || sidebarBg;
  const finalSidebarFg = getContrastColor(finalSidebarBg);
  const finalPrimary = clientInfo?.brandPrimaryColor || primaryColor;

  const brandStyles: CSSProperties = {
    "--sidebar": finalSidebarBg,
    "--sidebar-background": finalSidebarBg, // Compatibility with glass-sidebar
    "--sidebar-foreground": finalSidebarFg,
    "--sidebar-primary": finalPrimary,
    "--sidebar-primary-foreground": getContrastColor(finalPrimary),
    "--sidebar-accent": finalSidebarFg === '#ffffff' ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.05)",
    "--sidebar-accent-foreground": finalSidebarFg,
    "--sidebar-border": finalSidebarFg === '#ffffff' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
    "--sidebar-ring": finalPrimary,
  } as CSSProperties;

  const highlightMatch = (text: string, search: string) => {
    if (!search) return text;
    const parts = text.split(new RegExp(`(${search})`, 'gi'));
    return (
      <>
        {parts.map((part, i) =>
          part.toLowerCase() === search.toLowerCase() ? (
            <mark key={i} className="bg-blue-500/30 text-white rounded-sm px-0.5 border-b border-blue-400">{part}</mark>
          ) : (
            part
          )
        )}
      </>
    );
  };

  const { data: dbUser, isLoading: isUserLoading, refetch: refetchUser } = trpc.users.me.useQuery(undefined, {
    enabled: !!user,
    retry: 3,
    retryDelay: (attempt) => Math.min(attempt * 1000, 5000)
  });
  const setUiLanguage = trpc.users.setLanguage.useMutation();
  const languageAccess = useUiLanguageAccess();
  const pendingLanguage = useRef<string | null>(null);
  const applyOnLogin = useRef(
    typeof window !== "undefined" && window.sessionStorage.getItem(APPLY_ACCOUNT_LANGUAGE_FLAG) === "1",
  );
  if (applyOnLogin.current && typeof window !== "undefined") {
    window.sessionStorage.removeItem(APPLY_ACCOUNT_LANGUAGE_FLAG);
  }

  useEffect(() => {
    if (languageAccess !== "open" || !dbUser) return;
    if (!shouldApplyServerLanguage({ applyOnLogin: applyOnLogin.current, pendingChoice: pendingLanguage.current })) {
      return;
    }
    applyOnLogin.current = false;
    let cancelled = false;
    void applyAccountLanguage(dbUser.language, languageAccess).then((result) => {
      if (cancelled || !result.persistAccount) return;
      setUiLanguage.mutate({ language: result.language });
    });
    return () => {
      cancelled = true;
    };
  }, [dbUser?.language, languageAccess]);

  // Redirect to payment completion if user has a paid tier but no active subscription
  const syncSubscription = trpc.billing.syncSubscriptionStatus.useMutation();

  // Redirect to payment completion if user has a paid tier but no active subscription
  useEffect(() => {
    // Check for payment_success param
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment_success') === 'true') {
      const graceExpiry = Date.now() + 5 * 60 * 1000; // 5 minutes grace
      try {
        localStorage.setItem('payment_grace_period', graceExpiry.toString());
        // Optional: Clean up URL
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete('payment_success');
        window.history.replaceState({}, '', newUrl.toString());
      } catch (e) { /* ignore storage errors */ }
    }

    // Check validity of grace period
    let inGracePeriod = false;
    try {
      const storedGrace = localStorage.getItem('payment_grace_period');
      if (storedGrace && parseInt(storedGrace) > Date.now()) {
        inGracePeriod = true;
      } else {
        localStorage.removeItem('payment_grace_period');
      }
    } catch (e) { /* ignore */ }

    const checkAndRedirect = async () => {
      // Robust check to stop loops if we are already on the page
      if (
        location.includes('/complete-subscription') ||
        window.location.pathname.includes('/complete-subscription')
      ) return;

      // Defensive: dbUser must exist and have required fields
      if (isUserLoading) return;

      if (!dbUser) {
        // If we have a Supabase user but no DB user, and not loading, we might involve a sync
        console.warn('[Subscription] No dbUser found after loading. User object:', user?.id);
        // Force a refetch after a short delay if this happens - could be a sync race
        setTimeout(() => refetchUser(), 2000);
        return;
      }

      // Grace period check
      if (inGracePeriod) return;

      // Handle missing or null planTier - default to 'free' for safety
      const planTier = dbUser.planTier || 'free';
      if (planTier === 'free' || planTier === 'enterprise') return;

      // Handle missing or null subscriptionStatus - treat null/undefined as active for development
      const subscriptionStatus = dbUser.subscriptionStatus;
      if (!subscriptionStatus || subscriptionStatus === 'none' || subscriptionStatus === 'past_due') {
        // For development, if no subscription status, sync with Stripe
        console.log('[Subscription] No subscription status, attempting sync...');
      } else if (['active', 'trialing'].includes(subscriptionStatus)) {
        return; // Already active
      }

      // Check if we already attempted to sync this session to avoid loops/delays
      const hasSynced = sessionStorage.getItem('has_synced_subscription');
      if (hasSynced) {
        console.log("Subscription sync already attempted this session.");
        // Only redirect if NOT already there (double check) and if status is clearly invalid
        if (!window.location.pathname.includes('/complete-subscription') &&
          subscriptionStatus &&
          !['active', 'trialing'].includes(subscriptionStatus)) {
          window.location.href = '/complete-subscription';
        }
        return;
      }

      // At this point, local status might be invalid. Try to self-heal.
      console.log("Subscription status potentially invalid ('" + subscriptionStatus + "'). Attempting to sync with Stripe...");

      try {
        // Mark as synced so we don't spam the server
        sessionStorage.setItem('has_synced_subscription', 'true');

        const result = await syncSubscription.mutateAsync();
        console.log("Sync result:", result);
        if (['active', 'trialing'].includes(result.status || '')) {
          console.log("Sync successful, subscription is active. Refreshing page...");
          window.location.reload();
          return;
        }
      } catch (err) {
        console.error("Failed to sync subscription:", err);
      }

      // If we are here and status is clearly invalid, redirect
      if (subscriptionStatus && !['active', 'trialing'].includes(subscriptionStatus)) {
        console.warn("Redirecting to complete-subscription due to invalid status:", subscriptionStatus);
        if (!window.location.pathname.includes('/complete-subscription')) {
          window.location.href = '/complete-subscription';
        }
      }
    };

    checkAndRedirect();
  }, [dbUser, location, isUserLoading, user, syncSubscription, refetchUser]);

  // Robust role check: use DB user if available, otherwise fall back to auth metadata
  const userRole = dbUser?.role || user?.user_metadata?.role || user?.app_metadata?.role;
  const adminRoles = ['admin', 'owner', 'super_admin', 'super', 'enterprise_admin', 'ent_admin'];
  const isAdminOrOwner = adminRoles.includes(userRole) || ['owner', 'admin'].includes(clientRole);


  // Feature detection for premium tier and build flags
  const isPremiumClient = (clientInfo?.planTier === 'pro' || clientInfo?.planTier === 'enterprise') && import.meta.env.VITE_ENABLE_PREMIUM !== 'false';
  const enabledInBuild = import.meta.env.VITE_ENABLE_PREMIUM !== 'false';
  const { isPremiumStatus } = useClientContext();
  const isPremium = isPremiumStatus && enabledInBuild;
  const [sidebarTierFilter, setSidebarTierFilter] = useState<"all" | "core">(() => {
    try {
      return localStorage.getItem("grc_sidebar_tier_filter") === "core" ? "core" : "all";
    } catch {
      return "all";
    }
  });
  const handleTierFilterChange = (mode: "all" | "core") => {
    setSidebarTierFilter(mode);
    try {
      localStorage.setItem("grc_sidebar_tier_filter", mode);
    } catch {
      // ignore
    }
  };
  const [sidebarFrameworkScope, setSidebarFrameworkScope] = useState<"scoped" | "all">(() => {
    try {
      const saved = localStorage.getItem("grc_sidebar_framework_scope");
      return saved === "all" ? "all" : "scoped";
    } catch {
      return "scoped";
    }
  });
  const handleFrameworkScopeChange = (mode: "scoped" | "all") => {
    setSidebarFrameworkScope(mode);
    try {
      localStorage.setItem("grc_sidebar_framework_scope", mode);
    } catch {
      // ignore
    }
  };
  const { data: activeFrameworksData } = trpc.frameworks.getClientActive.useQuery(
    { clientId: persistentClientId as number },
    {
      enabled: typeof persistentClientId === "number" && persistentClientId > 0,
      retry: false,
      staleTime: 60_000,
    }
  );
  const activeFrameworkKeys = new Set<string>(activeFrameworksData?.keys ?? []);
  const currentPremiumModule = !isPremium ? getModuleForPath(location) : null;

  // Pending Sentinel count for the Action Center badge. Only queried when Premium
  // is active and a client is selected, avoiding 403 noise in Community workspaces.
  const { data: sentinelStats } = trpc.sentinel.getStats.useQuery(
    { clientId: persistentClientId as number },
    {
      enabled:
        isPremium &&
        isPremiumClient &&
        !location.startsWith("/advisor") &&
        typeof persistentClientId === "number" &&
        persistentClientId > 0,
      refetchInterval: 15000,
      retry: false,
    }
  );
  const pendingSentinelCount = sentinelStats?.totalPending ?? 0;

  // Safe Rollback Toggle:
  // Defaults to the streamlined consolidated groups.
  // Can be instantly rolled back by adding `?legacy_sidebar=true` to the URL, setting `localStorage.setItem('legacy_sidebar', 'true')`,
  // or flipping the fallback flag below.
  const isConsolidated = (() => {
    if (typeof window !== "undefined") {
      if (new URLSearchParams(window.location.search).get("legacy_sidebar") === "true") return false;
      if (localStorage.getItem("legacy_sidebar") === "true") return false;
    }
    return true;
  })();

  function getLegacyGroups() {
    const legacy: any[] = [
      {
        id: "platformOverview",
        label: t("platformOverview"),
        items: [
          { icon: Rocket, label: t("startHere"), path: "/start-here" },
          ...(persistentClientId ? [{ icon: Timer, label: ui("firstHour.menu"), path: `/clients/${persistentClientId}/first-hour` }] : []),
          { icon: LayoutDashboard, label: t("dashboard"), path: "/dashboard" },
          { icon: Users, label: t("clients"), path: "/clients" },
          ...(persistentClientId ? [{
            icon: Inbox,
            label: t("actionCenter"),
            path: `/clients/${persistentClientId}/action-center`,
            badge: pendingSentinelCount > 0 ? pendingSentinelCount.toLocaleString(accountDateLocale()) : undefined,
          }] : []),
          { icon: Settings, label: t("settings"), path: "/settings" },
          { icon: Sparkles, label: t("licenseplans"), path: "/settings/license" },
          ...(isAdminOrOwner && persistentClientId ? [{ icon: Palette, label: t("branding"), path: "/settings?tab=branding" }] : []),
          { icon: GraduationCap, label: t("staffOnboarding"), path: "/onboarding" },
        ]
      },
      {
        label: t("librariesKnowledge"),
        items: [
          { icon: Shield, label: t("globalControlLibrary"), path: "/controls" },
          ...(persistentClientId ? [
            { icon: Scale, label: t("complianceObligations"), path: `/clients/${persistentClientId}/compliance-obligations` },
            { icon: GitBranch, label: t("harmonization"), path: "/harmonization" },
            { icon: GraduationCap, label: t("guides"), path: `/clients/${persistentClientId}/guides` },
          ] : []),
          { icon: LayoutGrid, label: t("frameworksLibrary"), path: "/frameworks" },
          learningZoneMenuItem(t)
        ]
      },
    ];

    if (persistentClientId) {
      const platformGroup = legacy.find(g => g.id === "platformOverview");
      if (platformGroup) {
        // Workflows consolidated into Implementation Plans
      }

      legacy.push(
        {
          label: t("complianceJourney"),
          items: [
            { icon: Compass, label: t("overview"), path: `/clients/${persistentClientId}/compliance-journey` },
            {
              icon: Star,
              label: t("discoveryScoping"),
              path: `/clients/${persistentClientId}/readiness/wizard`,
              submenu: [
                { label: t("iso27001"), path: `/clients/${persistentClientId}/readiness/wizard/ISO27001` },
                { label: t("soc2"), path: `/clients/${persistentClientId}/readiness/wizard/SOC2` },
                { label: t("nistCsf"), path: `/clients/${persistentClientId}/readiness/wizard/NISTCSF` },
                { label: t("hipaa"), path: `/clients/${persistentClientId}/readiness/wizard/HIPAA` },
                { label: t("gdpr"), path: `/clients/${persistentClientId}/readiness/wizard/GDPR` },
              ]
            },
            { icon: ClipboardCheck, label: t("evidenceCollection"), path: "/evidence" },
            { icon: Briefcase, label: t("audit"), path: "/audit-hub" },
          ]
        },
        {
          label: t("iso27001isms"),
          items: [
            { icon: LayoutDashboard, label: t("dashboard"), path: "/iso27001" },
            { icon: ShieldCheck, label: t("organizationContext"), path: "/iso27001/governance" },
            { icon: ClipboardList, label: t("statementOfApplicability"), path: "/iso27001/soa" },
            { icon: AlertTriangle, label: t("risks"), path: "/iso27001/risks" },
            { icon: Database, label: t("assetRegister"), path: "/iso27001/assets" },
          ]
        },
        {
          label: t("governance"),
          items: [
            { icon: LayoutDashboard, label: t("dashboard"), path: "/governance", isPremium: true } as any,
            { icon: Shield, label: t("controls"), path: "/client-controls" },
            { icon: ListTodo, label: t("workbench"), path: "/governance/workbench", isPremium: true } as any,
            {
              icon: Target,
              label: t("strategicRoadmaps"),
              path: "/roadmap",
              submenu: [
                { label: t("roadmapDashboard"), path: "/roadmap/dashboard" },
                { label: t("implementationPlans"), path: "/implementation/dashboard" },
                { label: t("roadmapTemplates"), path: "/roadmap/templates" }
              ]
            },
            {
              icon: FileText,
              label: t("policies"),
              path: "/client-policies",
              submenu: [
                { label: t("viewAllPolicies"), path: "/client-policies" },
                { label: t("policyTemplates"), path: "/policy-templates" },
              ]
            },
            { icon: Users, label: t("peopleOrg"), path: "/people" },
            { icon: FileBarChart, label: t("raciMatrix"), path: "/raci-matrix" },
            { icon: UserCheck, label: t("accessReviews"), path: `/clients/${persistentClientId}/access-reviews` },
            { icon: Key, label: t("peopleAccess"), path: `/clients/${persistentClientId}/people-access`, isPremium: true } as any,
            { icon: Palette, label: t("clientBranding"), path: "/settings?tab=branding" },
          ]
        },
        {
          label: t("risks"),
          items: [
            { icon: LayoutDashboard, label: t("dashboard"), path: "/risks" },
            { icon: LayoutGrid, label: t("riskFramework"), path: "/risks/framework" },
            { icon: ClipboardCheck, label: t("riskAssessments"), path: "/risks/assessments" },
            { icon: Compass, label: t("guidedAssessment"), path: "/risks/guided" },
            { icon: ListTodo, label: t("riskRegister"), path: "/risks/register" },
            { icon: Database, label: t("assets"), path: "/risks/assets" },
            { icon: AlertTriangle, label: t("threats"), path: "/risks/threats" },
            { icon: Bug, label: t("vulnerabilities"), path: "/risks/vulnerabilities" },
            { icon: ShieldCheck, label: t("treatmentPlan"), path: "/risks/treatment-plan" },
            { icon: BookOpen, label: t("alignmentGuide"), path: "/risks/alignment-guide" },
            { icon: FileText, label: t("riskReports"), path: "/risks/report" },
          ]
        }
      );

      if (isPremiumClient) {
        legacy.push({
          label: t("threatIntelligence"),
          items: [
            { icon: Radar, label: t("adversaryIntelligence"), path: `/clients/${persistentClientId}/risks/adversary-intel`, isPremium: true } as any,
            { icon: ShieldAlert, label: t("vulnerabilityWorkbench"), path: `/clients/${persistentClientId}/risks/vulnerability-workbench`, isPremium: true } as any
          ]
        });
      }

      legacy.push({
        label: t("aiAppSecurity"),
        items: [
          { icon: Shield, label: t("securityprojects"), path: "/projects" },
          { icon: Sparkles, label: t("aiAgents"), path: "/agents" },
          { icon: Brain, ...sidebarNodeFrom(aiAppSecuritySubmenu(isPremium)[0], t) },
          { icon: Code, label: t("threatmodeling"), path: "/dev/projects" },
          { icon: Sparkles, label: "AI Threat Modeling", path: "/ai-threat-modeling", isPremium: true },
        ]
      });

      legacy.push({
        label: t("vendorManagement"),
        items: [
          { icon: LayoutDashboard, label: t("dashboard"), path: "/vendors/overview" },
          { icon: Building2, label: t("allVendors"), path: "/vendors/all" },
          { icon: Search, label: t("discovery"), path: "/vendors/discovery" },
          { icon: FileText, label: t("contractTemplates"), path: "/vendors/contracts" },
          { icon: ClipboardList, label: t("doraRegister"), path: "/vendors/register" },
          { icon: ClipboardList, label: t("questionnaireList"), path: "/questionnaires" },
          { icon: BookOpen, label: t("answerLibrary"), path: `/clients/${persistentClientId}/answer-library` },
          { icon: Target, label: t("assessmentTemplates"), path: "/vendors/templates" },
        ]
      });

      legacy.push({
        label: t("controlFrameworks"),
        items: [
          { icon: LayoutDashboard, label: t("dashboard"), path: "/compliance" },
          { icon: BookOpen, label: t("knowledgebase"), path: "/knowledge-base" },
          { icon: Link, label: t("mappings"), path: "/mappings" },
        ]
      });

      if (isPremium) {
        legacy.push({
          label: t("federalCompliance"),
          items: [
            { icon: Building2, label: t("overview"), path: "/federal" },
            { icon: FileText, label: t("contractTracker"), path: "/federal/contracts" },
            { icon: Cloud, label: t("fedrampPackages"), path: "/federal/fedramp" },
            { icon: GitBranch, label: t("rmfWorkflow"), path: "/federal/rmf" },
            { icon: ShieldCheck, label: t("nist80053"), path: "/federal/800-53" },
            { icon: FileText, label: t("sspNist171"), path: "/federal/ssp-171" },
            { icon: Zap, label: t("poamNist171"), path: "/federal/poam" },
            { icon: Target, label: t("dfarsSprsScoring"), path: "/federal/dfars" },
          ]
        });
      }

      legacy.push(
        {
          label: t("businessContinuity"),
          items: [
            { icon: Activity, label: t("overview"), path: "/business-continuity" },
            { icon: Database, label: t("businessProcesses"), path: "/business-continuity/processes" },
            { icon: AlertTriangle, label: t("scenarios"), path: "/business-continuity/scenarios" },
            { icon: Shield, label: t("strategies"), path: "/business-continuity/strategies" },
            { icon: ClipboardList, label: t("plans"), path: "/business-continuity/plans" },
            { icon: Users, label: t("callTree"), path: "/business-continuity/call-tree" },
            { icon: ListTodo, label: t("tasks"), path: "/business-continuity/tasks" },
          ]
        },
        {
          label: t("privacy"),
          items: [
            { icon: Lock, label: t("overview"), path: "/privacy" },
            { icon: Database, label: t("dataInventory"), path: "/privacy/inventory" },
            { icon: FileText, label: t("ropa"), path: "/privacy/ropa" },
            { icon: Globe, label: t("internationalTransfers"), path: "/privacy/transfers" },
            { icon: FileText, label: t("dpaTemplates"), path: "/vendors/dpa-templates" },
            { icon: Users, label: t("dsarManager"), path: "/privacy/dsar" },
            { icon: ShieldAlert, label: t("dataBreaches"), path: "/privacy/breaches" },
          ]
        },
        {
          label: t("nis2CyberResilience"),
          items: [
            { icon: ShieldCheck, label: t("overview"), path: "/cyber" },
            { icon: Shield, label: t("nis2ScopeAssessment"), path: `/clients/${persistentClientId}/nis2/entity-classification` },
            { icon: Building2, label: t("entityRegistry"), path: `/clients/${persistentClientId}/nis2/entity-registry` },
            { icon: Globe, label: t("crossBorder"), path: `/clients/${persistentClientId}/nis2/cross-border` },
            { icon: Users, label: t("managementOversight"), path: `/clients/${persistentClientId}/nis2/management-liability` },
            { icon: Shield, label: t("securityMeasures"), path: `/clients/${persistentClientId}/nis2/security-measures` },
            { icon: Zap, label: t("supplyChain"), path: `/clients/${persistentClientId}/nis2/supply-chain` },
            { icon: AlertTriangle, label: t("incidentReporting"), path: `/clients/${persistentClientId}/nis2/incident-reporting` },
            { icon: FileText, label: t("auditBundle"), path: `/clients/${persistentClientId}/nis2/audit-bundle` },
          ]
        },
        {
          label: t("reportingAssurance"),
          items: [
            ...(clientInfo?.serviceModel === 'managed' && enabledInBuild ? [{ icon: Inbox, label: t("evidenceIntakeBox"), path: "/intake" }] : []),
            { icon: LayoutDashboard, label: t("boardsummary"), path: "/board-summary" },
            { icon: ClipboardCheck, label: t("evidenceCollection"), path: "/evidence" },
            { icon: Zap, label: t("supplychainscvs"), path: "/assurance/scvs" },
            { icon: ShieldCheck, label: t("openssfhygiene"), path: "/assurance/openssf" },
            { icon: Radar, label: t("mobileappsec"), path: "/assurance/masvs" },
          ]
        },
        {
          label: t("auditHub"),
          items: [
            { icon: ShieldCheck, label: t("auditmanager"), path: `/clients/${persistentClientId}/audit-manager` },
            { icon: Briefcase, label: t("audit"), path: `/clients/${persistentClientId}/audit-hub` },
          ]
        },
        {
          label: t("management"),
          items: [
            { icon: FileBarChart, label: t("metrics"), path: "/metrics" },
            { icon: FileBarChart, label: t("reports"), path: "/reports" },
            { icon: Calendar, label: t("calendar"), path: "/calendar" },
            { icon: ListTodo, label: t("tasks"), path: "/tasks" },
            { icon: MessageSquare, label: t("communication"), path: "/communication" },
            { icon: Settings, label: t("clientsettings"), path: "/settings" },
            ...(isAdminOrOwner ? [{ icon: GraduationCap, label: t("personnelCompliance"), path: "/personnel-compliance" }] : []),
          ]
        },
        {
          label: t("marketing"),
          items: [
            { icon: Megaphone, label: t("crmdashboard"), path: "/sales", isPremium: true } as any,
          ]
        }
      );
    }

    if (isAdminOrOwner) {
      legacy.push({
        label: t("administration"),
        items: [
          adminMenuItem(t),
          { icon: Sparkles, label: t("advisorWorkbench"), path: "/advisor/workbench", isPremium: true } as any,
          ...(persistentClientId ? [{ icon: History, label: t("activityLog"), path: `/clients/${persistentClientId}/activity` }] : []),
        ]
      });
    }

    return legacy;
  }

  function getConsolidatedGroups() {
    const consolidated: any[] = [];

    // Group 1: Workspace & Operations (daily execution)
    consolidated.push({
      label: t("coreOverview"),
      items: [
        { icon: Rocket, label: t("startHere"), path: "/start-here" },
        ...(persistentClientId ? [{ icon: Timer, label: ui("firstHour.menu"), path: `/clients/${persistentClientId}/first-hour` }] : []),
        { icon: LayoutDashboard, label: t("dashboard"), path: "/dashboard" },
        ...(persistentClientId ? [{
          icon: Inbox,
          label: t("actionCenter"),
          path: `/clients/${persistentClientId}/action-center`,
          badge: pendingSentinelCount > 0 ? pendingSentinelCount.toLocaleString(accountDateLocale()) : undefined,
        }] : []),
        ...(persistentClientId ? [
          { icon: ListTodo, label: t("tasks"), path: "/tasks" },
          { icon: Calendar, label: t("calendar"), path: "/calendar" },
          { icon: MessageSquare, label: t("communication"), path: "/communication" },
        ] : []),
        { icon: Users, label: t("clients"), path: "/clients" },
      ]
    });

    // Group 2: Frameworks (100% dedicated to Frameworks — all following the unified 6-stage process)
    const frameworkItems: any[] = [
      { icon: LayoutGrid, label: t("frameworksLibrary"), path: "/frameworks" },
    ];

    if (persistentClientId) {
      const allFrameworkModules: any[] = [
        {
          frameworkKey: "iso27001",
          icon: ShieldCheck,
          label: t("iso27001"),
          path: `/clients/${persistentClientId}/frameworks/iso-27001`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/iso-27001` },
            { label: t("dashboard"), path: "/iso27001" },
            { label: t("organizationContext"), path: "/iso27001/governance" },
            { label: t("statementOfApplicability"), path: "/iso27001/soa" },
            { label: "Management Sign-Off", path: `/clients/${persistentClientId}/management/sign-off` },
          ]
        },
        {
          frameworkKey: "nis2",
          icon: ShieldCheck,
          label: t("nis2CyberResilience"),
          path: `/clients/${persistentClientId}/frameworks/nis2-nl`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/nis2-nl` },
            { label: t("overview"), path: "/cyber" },
            { label: t("nis2ScopeAssessment"), path: `/clients/${persistentClientId}/nis2/entity-classification` },
            { label: t("entityRegistry"), path: `/clients/${persistentClientId}/nis2/entity-registry` },
            { label: t("crossBorder"), path: `/clients/${persistentClientId}/nis2/cross-border` },
            { label: t("managementOversight"), path: `/clients/${persistentClientId}/nis2/management-liability` },
            { label: t("securityMeasures"), path: `/clients/${persistentClientId}/nis2/security-measures` },
            { label: t("supplyChain"), path: `/clients/${persistentClientId}/nis2/supply-chain` },
            { label: t("incidentReporting"), path: `/clients/${persistentClientId}/nis2/incident-reporting` },
            { label: t("auditBundle"), path: `/clients/${persistentClientId}/nis2/audit-bundle` },
          ]
        },
        {
          frameworkKey: "dora",
          icon: Scale,
          label: "DORA (EU 2022/2554)",
          path: `/clients/${persistentClientId}/frameworks/dora`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/dora` },
            { label: "DORA Hub", path: `/clients/${persistentClientId}/dora` },
            { label: t("doraRegister"), path: `/clients/${persistentClientId}/dora/register-of-information` },
            { label: "ICT Incident Reporting", path: `/clients/${persistentClientId}/dora/incidents` },
            { label: t("doraYearlyReport"), path: `/clients/${persistentClientId}/reports/dora-yearly` },
          ]
        },
        {
          frameworkKey: "soc2",
          icon: ClipboardCheck,
          label: t("soc2"),
          path: `/clients/${persistentClientId}/frameworks/soc-2`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/soc-2` },
            { label: "Readiness Wizard", path: `/clients/${persistentClientId}/readiness/wizard/SOC2` },
            { label: "SOC 2 Controls", path: `/clients/${persistentClientId}/controls?framework=SOC%202` },
          ]
        },
        {
          frameworkKey: "pci_dss",
          icon: Lock,
          label: "PCI-DSS v4.0",
          path: `/clients/${persistentClientId}/frameworks/pci-dss-v4`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/pci-dss-v4` },
            { label: "PCI-DSS Controls", path: `/clients/${persistentClientId}/controls?framework=PCI-DSS%20v4.0` },
            { label: "Implementation Plan", path: `/clients/${persistentClientId}/implementation` },
          ]
        },
        {
          frameworkKey: "gdpr",
          icon: Lock,
          label: t("privacyGdpr"),
          path: `/clients/${persistentClientId}/frameworks/gdpr`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/gdpr` },
            { label: t("overview"), path: "/privacy" },
            { label: t("dataInventory"), path: "/privacy/inventory" },
            { label: t("ropa"), path: "/privacy/ropa" },
            { label: t("internationalTransfers"), path: "/privacy/transfers" },
            { label: t("dpaTemplates"), path: "/vendors/dpa-templates" },
            { label: t("dsarManager"), path: "/privacy/dsar" },
            { label: t("dataBreaches"), path: "/privacy/breaches" },
          ]
        },
        {
          frameworkKey: "ai_governance",
          icon: Brain,
          label: "AI Governance",
          path: `/clients/${persistentClientId}/frameworks/nist-ai-rmf`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/nist-ai-rmf` },
            { label: ui("compliance:aiModule.navInventory"), path: `/clients/${persistentClientId}/ai-governance/inventory` },
            { label: ui("compliance:aiModule.navAssessments"), path: `/clients/${persistentClientId}/ai-governance/assessments` },
            { label: ui("compliance:aiModule.navIncidents"), path: `/clients/${persistentClientId}/ai-governance/incidents` },
            { label: ui("compliance:aiModule.navEuAiAct"), path: `/clients/${persistentClientId}/ai-governance/eu-ai-act` },
            { label: ui("compliance:aiModule.navIso42001"), path: `/clients/${persistentClientId}/ai-governance/iso-42001` },
            { label: ui("compliance:aiModule.navNistRmf"), path: `/clients/${persistentClientId}/ai-governance/nist-rmf` },
            { label: ui("compliance:aiModule.navOwasp"), path: `/clients/${persistentClientId}/ai-governance/owasp` },
          ],
          isPremium: true,
        },
        ...(isPremium ? [{
          frameworkKey: "federal",
          icon: Building2,
          label: t("federalCompliance"),
          path: `/clients/${persistentClientId}/frameworks/cmmc-2`,
          submenu: [
            { label: "6-Stage Workspace", path: `/clients/${persistentClientId}/frameworks/cmmc-2` },
            { label: t("overview"), path: "/federal" },
            { label: t("contractTracker"), path: "/federal/contracts" },
            { label: t("fedrampPackages"), path: "/federal/fedramp" },
            { label: t("rmfWorkflow"), path: "/federal/rmf" },
            { label: t("nist80053"), path: "/federal/800-53" },
            { label: t("sspNist171"), path: "/federal/ssp-171" },
            { label: t("poamNist171"), path: "/federal/poam" },
            { label: t("dfarsSprsScoring"), path: "/federal/dfars" },
          ]
        }] : []),
      ];

      const shouldScopeFrameworks =
        sidebarFrameworkScope === "scoped" &&
        activeFrameworkKeys.size > 0 &&
        menuSearch.trim().length === 0;

      const visibleFrameworkModules = shouldScopeFrameworks
        ? allFrameworkModules.filter((item) => {
            if (activeFrameworkKeys.has(item.frameworkKey)) return true;
            // Always keep visible if the user is currently on a route belonging to this framework
            const flatNodes = flattenNavNode(item);
            return flatNodes.some((node: any) =>
              isPathActive(resolveNavigationPath(node.path, persistentClientId), location, typeof window !== "undefined" ? window.location.search : "")
            );
          })
        : allFrameworkModules;

      frameworkItems.push(...visibleFrameworkModules);
    }

    consolidated.push({
      label: t("complianceFrameworks"),
      items: frameworkItems,
    });

    if (persistentClientId) {
      const hasManagedIntake = clientInfo?.serviceModel === 'managed' && enabledInBuild;

      // Group 3: Governance, Controls & People (cross-framework backbone)
      consolidated.push({
        label: t("governancePrograms"),
        items: [
          {
            icon: Shield,
            label: t("controlsObligations"),
            path: "/client-controls",
            submenu: [
              { label: t("clientControls"), path: "/client-controls" },
              { label: t("globalControlLibrary"), path: "/controls" },
              { label: t("complianceObligations"), path: `/clients/${persistentClientId}/compliance-obligations` },
              { label: t("controlMappings"), path: "/mappings" },
              { label: t("frameworkHarmonization"), path: "/harmonization" },
            ]
          },
          {
            icon: Activity,
            label: "Automated Monitors",
            path: `/clients/${persistentClientId}/monitors`,
          },
          {
            icon: FileText,
            label: t("policies"),
            path: "/client-policies",
            submenu: [
              { label: t("viewAllPolicies"), path: "/client-policies" },
              { label: t("policyTemplates"), path: "/policy-templates" },
            ]
          },
          hasManagedIntake
            ? {
                icon: ClipboardCheck,
                label: t("evidence"),
                path: "/evidence",
                submenu: [
                  { label: t("evidenceCollection"), path: "/evidence" },
                  { label: t("evidenceIntakeBox"), path: "/intake" },
                ]
              }
            : {
                icon: ClipboardCheck,
                label: t("evidence"),
                path: "/evidence",
              },
          {
            icon: Target,
            label: t("strategicRoadmaps"),
            path: "/roadmap",
            submenu: [
              { label: t("roadmapDashboard"), path: "/roadmap/dashboard" },
              { label: t("implementationPlans"), path: "/implementation/dashboard" },
              { label: t("roadmapTemplates"), path: "/roadmap/templates" },
              { label: t("complianceJourney"), path: `/clients/${persistentClientId}/compliance-journey` },
              { label: t("governanceDashboard"), path: "/governance" },
              { label: t("governanceWorkbench"), path: "/governance/workbench" },
            ]
          },
          {
            icon: Users,
            label: t("peopleOrg"),
            path: "/people",
            submenu: [
              { label: t("peopleDirectory"), path: "/people" },
              { label: "Employee Scorecard", path: `/clients/${persistentClientId}/people?tab=scorecard` },
              { label: t("staffOnboarding"), path: "/onboarding" },
              { label: t("raciMatrix"), path: "/raci-matrix" },
              { label: t("accessReviews"), path: `/clients/${persistentClientId}/access-reviews` },
              { label: t("peopleAccessStaff"), path: `/clients/${persistentClientId}/people-access` },
              { label: t("peopleAccessAccounts"), path: `/clients/${persistentClientId}/people-access/accounts` },
              { label: t("peopleAccessFindings"), path: `/clients/${persistentClientId}/people-access/findings` },
              ...(isAdminOrOwner ? [{ label: t("personnelCompliance"), path: "/personnel-compliance" }] : []),
            ]
          },
        ]
      });

      // Group 4: Risk, Resilience & Vendors
      consolidated.push({
        label: t("riskSecurity"),
        items: [
          {
            icon: AlertTriangle,
            label: t("risks"),
            path: "/risks",
            submenu: [
              { label: t("riskDashboard"), path: "/risks" },
              { label: t("riskHeatMap"), path: "/risks/heatmap" },
              { label: t("riskFramework"), path: "/risks/framework" },
              { label: t("assets"), path: "/risks/assets" },
              { label: t("threats"), path: "/risks/threats" },
              { label: t("vulnerabilities"), path: "/risks/vulnerabilities" },
              { label: t("riskRegister"), path: "/risks/register" },
              { label: t("treatmentPlan"), path: "/risks/treatment-plan" },
              { label: t("riskReports"), path: "/risks/report" },
            ]
          },
          ...(isPremiumClient ? [{
            icon: Radar,
            label: t("threatIntelligence"),
            path: `/clients/${persistentClientId}/risks/adversary-intel`,
            submenu: [
              { label: t("adversaryIntelligence"), path: `/clients/${persistentClientId}/risks/adversary-intel` },
              { label: t("vulnerabilityWorkbench"), path: `/clients/${persistentClientId}/risks/vulnerability-workbench` }
            ],
            isPremium: true
          } as any] : []),
          {
            icon: Activity,
            label: t("businessContinuity"),
            path: "/business-continuity",
            submenu: [
              { label: t("bcmOverview"), path: "/business-continuity" },
              { label: t("businessProcesses"), path: "/business-continuity/processes" },
              { label: t("scenarios"), path: "/business-continuity/scenarios" },
              { label: t("strategies"), path: "/business-continuity/strategies" },
              { label: t("plans"), path: "/business-continuity/plans" },
              { label: t("callTree"), path: "/business-continuity/call-tree" },
            ]
          },
          {
            icon: Building2,
            label: t("vendorManagement"),
            path: "/vendors/overview",
            submenu: [
              { label: t("vendorDashboard"), path: "/vendors/overview" },
              { label: t("allVendors"), path: "/vendors/all" },
              { label: "Questionnaire Exchange", path: `/clients/${persistentClientId}/questionnaire-exchange` },
              { label: "Vendor Catalog", path: "/vendors/catalog" },
              { label: t("discovery"), path: "/vendors/discovery" },
              { label: "Vendor Onboarding", path: "/vendors/onboard" },
              { label: "Vendor Reviews", path: "/vendors/reviews" },
              { label: "Risk Tiering", path: "/vendors/tiering" },
              { label: "Vendor Assessments", path: "/vendors/assessments" },
              { label: "Overdue Assessments", path: "/vendors/assessments/overdue" },
              { label: t("questionnaireList"), path: "/questionnaires" },
              { label: t("answerLibrary"), path: `/clients/${persistentClientId}/answer-library` },
              { label: "Risk Matrix", path: "/vendors/risk-matrix" },
              { label: "Concentration Risk", path: "/vendors/concentration" },
              { label: "Subprocessors", path: `/clients/${persistentClientId}/evaluations/subprocessors` },
              { label: t("assessmentTemplates"), path: "/vendors/templates" },
              { label: t("contractTemplates"), path: "/vendors/contracts" },
              { label: t("dpaTemplates"), path: "/vendors/dpa-templates" },
              { label: t("doraRegister"), path: "/vendors/register" },
            ]
          },
          {
            icon: Code,
            label: "App Security & Assurance",
            path: "/dev/projects",
            submenu: [
              { label: t("threatmodeling"), path: "/dev/projects" },
              { label: "AI Threat Modeling", path: "/ai-threat-modeling", isPremium: true },
              { label: t("securityprojects"), path: "/projects" },
              { label: "OWASP ASVS 5.0.0", path: "/assurance/asvs5" },
              { label: "Software Supply Chain (SCVS)", path: "/assurance/scvs" },
              { label: t("openssfhygiene"), path: "/assurance/openssf" },
              { label: t("mobileappsec"), path: "/assurance/masvs" },
            ],
          },
        ]
      });

      // Group 5: Audits, Trust & Reporting
      consolidated.push({
        label: t("auditsAssurance"),
        items: [
          {
            icon: Briefcase,
            label: t("auditHub"),
            path: `/clients/${persistentClientId}/audit-hub`,
            submenu: [
              { label: t("audit"), path: `/clients/${persistentClientId}/audit-hub` },
              { label: t("auditmanager"), path: `/clients/${persistentClientId}/audit-manager` },
              { label: "Git Code Verification", path: `/clients/${persistentClientId}/audit-git-verification`, isPremium: true },
            ]
          },
          {
            icon: Globe,
            label: t("trustCenter"),
            path: `/clients/${persistentClientId}/trust-center`,
            submenu: [
              { label: t("trustCenter"), path: `/clients/${persistentClientId}/trust-center` },
              { label: "Interop & Trust Hub", path: `/clients/${persistentClientId}/interop` },
            ]
          },
          {
            icon: ClipboardList,
            label: "Security Questionnaires",
            path: "/questionnaires",
            submenu: [
              { label: "Inbound & Outbound", path: "/questionnaires" },
              { label: t("answerLibrary"), path: `/clients/${persistentClientId}/answer-library` },
              { label: t("assessmentTemplates"), path: "/vendors/templates" },
            ]
          },
          {
            icon: FileBarChart,
            label: t("reportsMetrics"),
            path: "/reports",
            submenu: [
              { label: t("executiveBoardSummary"), path: "/board-summary" },
              { label: t("complianceReports"), path: "/reports" },
              { label: t("metricsKpis"), path: "/metrics" },
            ]
          },
        ]
      });
    }

    // Group 6: Knowledge, AI & Administration
    consolidated.push({
      label: "Resources & Admin",
      items: [
        {
          icon: BookOpen,
          label: "Knowledge & Guides",
          path: "/knowledge-base",
          submenu: [
            { label: t("knowledgebase"), path: "/knowledge-base" },
            ...(persistentClientId ? [
              { label: t("guides"), path: `/clients/${persistentClientId}/guides` },
              { label: ui("compliance:aiModule.navProgramGuide"), path: `/clients/${persistentClientId}/ai-governance/program-guide` },
              ...(isPremium ? [{ label: ui("compliance:aiModule.navHandbookTemplates"), path: `/clients/${persistentClientId}/handbook-templates`, isPremium: true }] : []),
            ] : []),
            { label: t("learningZone"), path: "/learning" },
          ]
        },
        ...(persistentClientId ? [{ icon: Sparkles, label: t("aiAgents"), path: "/agents" }] : []),
        {
          icon: Settings,
          label: persistentClientId ? ui("navigation:clientsettings") : ui("navigation:settings"),
          path: "/settings",
        },
        ...(isAdminOrOwner ? [
          adminMenuItem(t),
          { icon: Sparkles, label: t("advisorWorkbench"), path: "/advisor/workbench", isPremium: true } as any,
          ...(persistentClientId ? [{ icon: History, label: t("activityLog"), path: `/clients/${persistentClientId}/activity` }] : []),
          ...(persistentClientId ? [{ icon: Megaphone, label: t("crmdashboard"), path: "/sales", isPremium: true } as any] : []),
        ] : []),
      ]
    });

    return consolidated;
  }

  // Choose groups based on feature toggle
  const groups = isConsolidated ? getConsolidatedGroups() : getLegacyGroups();

  const filteredGroups = groups.map(group => {
    // If no search, return group as is
    if (!menuSearch) return group;

    // Filter items
    const filteredItems = group.items.map((item: any) => {
      // Check main item
      const matchMain = item.label.toLowerCase().includes(menuSearch.toLowerCase());

      // Check submenu
      const filteredSubmenu = filterNavNodes(item.submenu, menuSearch.toLowerCase());

      if (matchMain) return item;
      if (filteredSubmenu && filteredSubmenu.length > 0) {
        return { ...item, submenu: filteredSubmenu };
      }
      return null;
    }).filter(Boolean);

    if (filteredItems.length > 0) {
      return { ...group, items: filteredItems };
    }
    return null;
  }).filter(Boolean);

  const currentSearch = typeof window !== 'undefined' ? window.location.search : '';

  // Flatten to find best match active item (handling 1 level of nesting)
  // Note: we need to handle the structure of groups -> items -> potentially submenu
  const allItems = groups.flatMap(group =>
    group.items.flatMap((item: any) => flattenNavNode(item))
  );

  const matchedItems = allItems.filter(item => {
    const navPath = resolveNavigationPath(item.path, persistentClientId);
    return isPathActive(navPath, location, currentSearch);
  });

  // Sort by specificity (path length), descending to find the "Best Match"
  matchedItems.sort((a, b) => {
    const pathA = resolveNavigationPath(a.path, persistentClientId);
    const pathB = resolveNavigationPath(b.path, persistentClientId);

    // If lengths are equal (e.g. parent link vs submenu link with same path),
    // Prefer the Leaf node (one without submenu) if possible, or maintain order.
    if (pathB.length === pathA.length) {
      if (!a.submenu && b.submenu) return -1; // a wins
      if (a.submenu && !b.submenu) return 1; // b wins
    }
    return pathB.length - pathA.length;
  });

  const bestMatchItem = matchedItems[0];
  const activeMenuItem = bestMatchItem;
  const routeTitleKey = headerRouteTitleKey(location, currentSearch);

  useEffect(() => {
    if (isCollapsed) {
      setIsResizing(false);
    }
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);


  return (
    <div style={brandStyles} className="contents">
      <div className="relative" ref={sidebarRef}>
        <Sidebar
          collapsible="icon"
          className={`border-r-0 ${finalSidebarBg === '#020617' || finalSidebarBg === '#000000' ? 'glass-sidebar' : ''}`}
          style={{ '--sidebar-background': finalSidebarBg } as CSSProperties}
          disableTransition={isResizing}
        >
          <SidebarHeader className="p-4 border-b border-white/5 bg-sidebar h-20 flex flex-col justify-center backdrop-blur-xl">
            <Dialog open={brandingOpen} onOpenChange={setBrandingOpen}>
              <DialogTrigger asChild>
                <div className="cursor-pointer hover:opacity-80 transition-opacity w-full h-full flex items-center">
                  <BrandLogo className="origin-left" showText={!isCollapsed} />
                </div>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("brandingSettings")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>{t("applicationName")}</Label>
                    <Input
                      value={appName}
                      onChange={(e) => updateBranding({ appName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("logo")}</Label>
                    <div className="flex gap-4 items-start">
                      <div className="w-24 h-24 border rounded-md flex items-center justify-center bg-muted/20 overflow-hidden relative group">
                        {logoUrl ? (
                          <>
                            <img src={logoUrl} alt={t("logo")} className="w-full h-full object-contain p-2" />
                            <button
                              onClick={() => updateBranding({ logoUrl: null })}
                              className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <Shield className="w-10 h-10 text-muted-foreground/30" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingLogo}
                        >
                          {isUploadingLogo ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4 mr-2" />
                          )}
                          {t("uploadImage")}
                        </Button>
                        <div className="text-xs text-muted-foreground mt-1">
                          <p>{t("logoFormats")}</p>
                          <p>{t("logoMaxSize")}</p>
                          <p>{t("logoRecommended")}</p>
                        </div>
                        <div className="text-xs text-muted-foreground pt-1 border-t border-muted/50 mt-1">
                          <span className="font-medium">{t("logoOrUrl")}</span>
                          <Input
                            value={logoUrl || ''}
                            onChange={(e) => updateBranding({ logoUrl: e.target.value || null })}
                            placeholder="https://..."
                            className="mt-1 h-8 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <Label>{t("logoSize")}</Label>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-muted-foreground w-8">50%</span>
                      <Slider
                        defaultValue={[logoSize]}
                        max={200}
                        min={50}
                        step={5}
                        onValueChange={(vals) => updateBranding({ logoSize: vals[0] })}
                        className="flex-1"
                      />
                      <span className="text-xs font-medium w-8 text-right">{logoSize}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>{t("primaryColor")}</Label>
                      <div className="flex gap-2">
                        <Input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => updateBranding({ primaryColor: e.target.value })}
                          className="w-12 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={primaryColor}
                          onChange={(e) => updateBranding({ primaryColor: e.target.value })}
                          className="flex-1 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t("sidebarBackground")}</Label>
                      <div className="flex gap-2">
                        <Input
                          type="color"
                          value={sidebarBg}
                          onChange={(e) => updateBranding({ sidebarBg: e.target.value })}
                          className="w-12 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={sidebarBg}
                          onChange={(e) => updateBranding({ sidebarBg: e.target.value })}
                          className="flex-1 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>{t("headingFont")}</Label>
                      <select
                        value={headingFont}
                        onChange={(e) => updateBranding({ headingFont: e.target.value })}
                        className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                      >
                        {CURATED_FONTS.map(font => (
                          <option key={font.name} value={font.name}>{font.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <Label>{t("bodyFont")}</Label>
                      <select
                        value={bodyFont}
                        onChange={(e) => updateBranding({ bodyFont: e.target.value })}
                        className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                      >
                        {CURATED_FONTS.map(font => (
                          <option key={font.name} value={font.name}>{font.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <Label>{t("globalFontSize")}</Label>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-muted-foreground w-8">12px</span>
                      <Slider
                        defaultValue={[baseFontSize || 16]}
                        max={24}
                        min={12}
                        step={1}
                        onValueChange={(vals) => updateBranding({ baseFontSize: vals[0] })}
                        className="flex-1"
                      />
                      <span className="text-xs font-medium w-8 text-right">{baseFontSize || 16}px</span>
                    </div>
                  </div>

                  <div className="pt-4 flex justify-end gap-2">
                    <Button variant="outline" onClick={resetBranding}>{t("resetToDefault")}</Button>
                    <Button onClick={() => setBrandingOpen(false)}>{t("done")}</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </SidebarHeader>


          <SidebarContent
            ref={sidebarContentRef}
            className="gap-2"
            onScroll={(e) => {
              try {
                sessionStorage.setItem("sidebar-scroll-top", String(e.currentTarget.scrollTop));
              } catch {
                // ignore
              }
            }}
          >
            {/* Client Context Indicator with Switcher */}
            {/* Client Context Indicator with Switcher */}
            {/* Client Context Indicator with Switcher */}
            {sidebarLabel && (
              isCollapsed ? (
                <div className="flex flex-col items-center gap-2 py-6 border-b border-white/5 bg-sidebar">
                  <div
                    className="h-8 w-8 rounded-md bg-white/10 text-white flex items-center justify-center font-bold text-xs"
                    title={sidebarLabel}
                  >
                    {sidebarLabel.substring(0, 2).toUpperCase()}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setLocation('/clients')}
                    className="h-8 w-8 text-slate-400 hover:text-white"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="px-4 py-4 border-b border-white/10 bg-sidebar">
                  <p className="text-[11px] font-medium text-slate-400 tracking-wide mb-1.5">{t("clientContext")}</p>
                  <div className="flex flex-col gap-2.5">
                    <p className="text-base font-semibold text-white truncate leading-snug tracking-tight" data-user-content="true">{sidebarLabel}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLocation('/clients')}
                      className="w-full h-8 text-xs bg-white/5 border-white/10 text-slate-200 hover:bg-white/10 hover:text-white transition-colors justify-start px-2.5 font-medium rounded-md"
                    >
                      <LayoutGrid className="w-3.5 h-3.5 mr-2 opacity-70" />
                      {t("switchOrganization")}
                    </Button>
                  </div>
                </div>
              )
            )}



            {/* Edition Status & Core/All Tier Switcher */}
            {!isCollapsed && (
              <div className="px-3 pt-2.5 pb-1 space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() => setLocation("/settings/license")}
                    className="flex items-center gap-1.5 text-left hover:opacity-90"
                    title="View Core vs. Premium Feature Matrix & License"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${isPremium ? "bg-amber-400" : "bg-emerald-400"}`}
                    />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-200">
                      {isPremium ? "Premium" : "Community Core"}
                    </span>
                  </button>
                  <div className="inline-flex rounded bg-black/30 p-0.5 border border-white/10">
                    <button
                      type="button"
                      onClick={() => handleTierFilterChange("all")}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                        sidebarTierFilter === "all"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTierFilterChange("core")}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                        sidebarTierFilter === "core"
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Core
                    </button>
                  </div>
                </div>
                {persistentClientId && activeFrameworkKeys.size > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
                    <span
                      className="text-[10px] font-medium text-slate-300 truncate"
                      title="Automatically scope sidebar frameworks to those enabled for this workspace"
                    >
                      Frameworks ({activeFrameworkKeys.size} active)
                    </span>
                    <div className="inline-flex rounded bg-black/30 p-0.5 border border-white/10 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleFrameworkScopeChange("scoped")}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                          sidebarFrameworkScope === "scoped"
                            ? "bg-sky-500/30 text-sky-200"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Scoped
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFrameworkScopeChange("all")}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                          sidebarFrameworkScope === "all"
                            ? "bg-white/15 text-white"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        All
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Search Bar */}
            {!isCollapsed && (
              <div className="px-3 py-2">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder={t("searchMenu")}
                    className="pl-8 h-9 text-xs bg-white/10 text-slate-100 placeholder:text-slate-400 border-white/15 focus-visible:ring-sky-400"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* Quick Menu: Frequently Used & Pinned Pages */}
            <SidebarQuickMenu
              location={location}
              setLocation={setLocation}
              isCollapsed={isCollapsed}
              hidden={menuSearch.trim().length > 0}
            />

            {filteredGroups.map((group, groupIndex) => (
              <CollapsibleGroup
                key={group.label || groupIndex}
                group={group}
                location={location}
                setLocation={setLocation}
                persistentClientId={persistentClientId}
                isCollapsed={isCollapsed}
                bestMatchItem={bestMatchItem}
                forceOpen={menuSearch.length > 0} // Expand groups when searching
                menuSearch={menuSearch}
                highlightMatch={highlightMatch}
                isPremiumEntitled={isPremium}
                tierFilter={sidebarTierFilter}
              />
            ))}
          </SidebarContent>

          <SidebarFooter className="p-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-accent/50 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-tour="user-menu"
                >
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="text-xs font-medium">
                      {(dbUser?.name?.trim() || user?.email || "-").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
                    {(() => {
                      const email = user?.email?.trim() || "";
                      const rawName = dbUser?.name?.trim() || "";
                      const displayName = rawName && rawName.toLowerCase() !== email.toLowerCase()
                        ? rawName
                        : (email ? email.split("@")[0] : "-");
                      return (
                        <>
                          <p className="text-[13px] font-medium text-slate-100 truncate leading-none">
                            {displayName}
                          </p>
                          {email && (
                            <p className="text-[11px] text-slate-400 truncate mt-1">
                              {email}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={() => setLocation('/profile')}
                  className="cursor-pointer"
                >
                  <User className="mr-2 h-4 w-4" />
                  <span>{t("profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setLocation('/settings/license')}
                  className="cursor-pointer"
                >
                  <Sparkles className="mr-2 h-4 w-4 text-primary" />
                  <span>{t("licenseplans")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    await signOut();
                    // Use window.location.href to ensure a full refresh/clear of state
                    window.location.href = getLoginUrl();
                  }}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>{t("signOut")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => {
            if (isCollapsed) return;
            setIsResizing(true);
          }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset className="min-w-0">
        <div className={`flex border-b border-border h-14 items-center justify-between bg-card/95 backdrop-blur-md shadow-xs sticky top-0 z-40 ${fullWidth ? "pl-3 pr-4 md:pr-8" : "pl-4 pr-4 md:pl-8 md:pr-8"}`}>
          <div className="flex items-center gap-3 min-w-0">
            {isMobile && <SidebarTrigger className="h-9 w-9 rounded-lg bg-sky-50 shadow-sm border border-sky-200 text-[#1C4D8D]" />}
            <span className="hidden sm:inline-block w-1 h-5 rounded-full bg-gradient-to-b from-[#3ABEF9] to-[#1C4D8D] shrink-0" />
            <span className="tracking-tight text-[#1C4D8D] dark:text-sky-300 font-bold text-[15px] truncate shrink-0">
              {routeTitleKey ? t(routeTitleKey) : (activeMenuItem?.label ?? t("dashboard"))}
            </span>
            <GlobalReturnNav fallbackTitle={routeTitleKey ? t(routeTitleKey) : activeMenuItem?.label} />
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <GlobalSearch />
            <PersonaSwitcher clientId={resolvedClientId ?? 0} />
            <LanguageSwitcher
              compact
              languageAccess={languageAccess}
              onLanguageChange={(code) => {
                if (languageAccess !== "open" || !isUiLanguage(code)) return;
                pendingLanguage.current = code;
                void changeLanguage(code);
                setUiLanguage.mutate({ language: code }, {
                  onSuccess: () => {
                    pendingLanguage.current = null;
                  },
                  onError: (error) => {
                    // The choice is already in this browser. The shared demo used to
                    // reject the save as a workspace write, and that toast fired on
                    // every language pick. A read-only refusal stays quiet.
                    const message = String(error?.message || "");
                    if (message.includes("read-only")) return;
                    toast.error(ui("languageSaveFailed"));
                  },
                });
              }}
            />
            <div className="h-5 w-px bg-border mx-0.5 hidden sm:block" />
            <HelpDrawer role={userRole} />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100 hover:text-indigo-700"
              onClick={openSystemFeedbackModal}
              title="Submit Feedback or Report Bug"
              aria-label="Submit Feedback or Report Bug"
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <CopilotHelpTrigger />
            <NotificationCenter />
          </div>
        </div>
        {dbUser?.isDemo && dbUser?.demoDeletesOn ? (
          <div className="sticky top-14 z-30">
            <DemoRetentionBanner deletesOn={dbUser.demoDeletesOn} />
          </div>
        ) : null}
        <FreeYearUpgradeBar />
        <div data-app-canvas="true" className={`flex-1 min-w-0 overflow-x-hidden bg-background ${fullWidth ? "p-0" : "pl-4 pr-4 md:pl-8 md:pr-8 py-6"}`}>
          {currentPremiumModule && currentPremiumModule.tier === "premium" && (
            <div className="mb-4 mx-4 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Premium Feature: {currentPremiumModule.name}
                  </p>
                  <p className="text-amber-800 mt-0.5">
                    {currentPremiumModule.description} Switch to <strong>Core</strong> in the sidebar to view free modules, or activate a Premium license.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-7 bg-[#1C4D8D] text-white hover:bg-[#163d70] text-xs"
                onClick={() => setLocation("/settings/license")}
              >
                View Core vs. Premium
              </Button>
            </div>
          )}
          {children}
        </div>

        {/* AI Copilot Panel (triggered from top bar to avoid overlapping bottom-right ChatWidget) */}
        <CopilotPanel />
      </SidebarInset>
    </div>
  );
}

function sidebarNodeFrom(node: AiAppSecurityNode, t: (key: string) => string): any {
  return {
    label: t(node.labelKey),
    path: node.path,
    isPremium: node.isPremium,
    submenu: node.submenu?.map((child) => sidebarNodeFrom(child, t)),
  };
}

function filterNavNodes(nodes: any[] | undefined, query: string): any[] | undefined {
  if (!nodes) return undefined;
  const kept: any[] = [];
  for (const node of nodes) {
    const nested = filterNavNodes(node.submenu, query);
    const self = String(node.label || "").toLowerCase().includes(query);
    if (self) kept.push(node);
    else if (nested && nested.length > 0) kept.push({ ...node, submenu: nested });
  }
  return kept;
}

function flattenNavNode(node: any): any[] {
  const children = node.submenu?.flatMap((child: any) => flattenNavNode(child)) ?? [];
  return node.path ? [node, ...children] : children;
}

function navNodeContains(node: any, target: any): boolean {
  if (node === target) return true;
  return node.submenu?.some((child: any) => navNodeContains(child, target)) ?? false;
}

function branchIsActive(node: any, location: string, search: string, cid: number | null): boolean {
  if (node.submenu?.some((child: any) => branchIsActive(child, location, search, cid))) return true;
  if (!node.path) return false;
  return isPathActive(resolveNavigationPath(node.path, cid), location, search);
}

function CollapsibleGroup({
  group,
  location,
  setLocation,
  persistentClientId,
  isCollapsed,
  bestMatchItem,
  forceOpen,
  menuSearch,
  highlightMatch,
  isPremiumEntitled,
  tierFilter,
}: {
  group: any,
  location: string,
  setLocation: any,
  persistentClientId: number | null,
  isCollapsed: boolean,
  bestMatchItem: any,
  forceOpen: boolean,
  menuSearch: string,
  highlightMatch: any,
  isPremiumEntitled: boolean,
  tierFilter: "all" | "core",
}) {
  const { t } = useTranslation("navigation");
  const [uxPrefs, setUxPrefs] = useState(() =>
    loadWorkspaceUxPreferences(persistentClientId ?? 0),
  );
  useEffect(() => {
    setUxPrefs(loadWorkspaceUxPreferences(persistentClientId ?? 0));
    return subscribeWorkspaceUxPreferences(() => {
      setUxPrefs(loadWorkspaceUxPreferences(persistentClientId ?? 0));
    });
  }, [persistentClientId]);

  const visibleItems = group.items.filter((item: any) => {
    const itemIsPro = Boolean(item.isPremium) || isPremiumPath(item.path);
    if (tierFilter === "core" && itemIsPro && !item.submenu) return false;
    if (menuSearch.trim()) return true;
    const navPath = resolveNavigationPath(item.path, persistentClientId);
    return isRouteVisibleForPreferences(navPath, uxPrefs);
  });

  // Check if the current group contains the active menu item
  const containsActiveItem = visibleItems.some((item: any) => navNodeContains(item, bestMatchItem));

  // Initialize open state based on whether group contains active item
  const [isOpen, setIsOpen] = useState(forceOpen || containsActiveItem);

  // Update open state when the active item changes (e.g., during navigation)
  useEffect(() => {
    if (forceOpen || containsActiveItem) {
      setIsOpen(true);
    }
  }, [forceOpen, containsActiveItem]);

  if (visibleItems.length === 0) return null;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="group/collapsible">
      <SidebarGroup className="py-1">
        <SidebarGroupLabel asChild>
          <CollapsibleTrigger className="flex w-full justify-start items-center text-left text-[11px] font-medium tracking-wide text-slate-400/90 hover:text-slate-200 transition-colors px-4 py-1.5 mt-3 overflow-hidden">
            <span className="whitespace-normal leading-tight line-clamp-2 flex-1" title={group.label}>{highlightMatch(group.label, menuSearch)}</span>
            <ChevronRight className="ml-1 h-3 w-3 shrink-0 transition-transform group-data-[state=open]/collapsible:rotate-90 opacity-50" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent className="mt-0.5">
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item: any) => {
                const navigationPath = resolveNavigationPath(item.path, persistentClientId);
                const isActive = item === bestMatchItem;

                return (
                  <SidebarMenuItem key={item.path}>
                    {!item.submenu ? (
                      <SidebarMenuButton
                        isActive={isActive}
                        onClick={() => setLocation(navigationPath)}
                        tooltip={item.label}
                        className={`h-auto min-h-9 py-1.5 px-2.5 transition-colors font-medium rounded-md mb-0.5 mx-2 w-[calc(100%-16px)] ${isActive
                          ? "bg-white/12 text-white hover:bg-white/15 hover:text-white"
                          : "text-slate-300 hover:text-white hover:bg-white/6"
                          }`}
                      >
                        <item.icon
                          className={`h-4 w-4 min-w-[1rem] ${isActive ? "text-sky-400" : "text-slate-400 group-hover:text-slate-200"}`}
                        />
                        <span className="ml-2 text-[13px] flex-1 whitespace-normal leading-snug line-clamp-2" title={item.label}>{highlightMatch(item.label, menuSearch)}</span>
                        {item.badge && (
                          <Badge className="ml-auto bg-rose-500/15 text-rose-300 border border-rose-500/25 px-1.5 py-0 text-[10px] font-semibold tabular-nums">
                            {item.badge}
                          </Badge>
                        )}
                        {(item.isPremium || isPremiumPath(item.path)) && (
                          <Badge className={`ml-auto px-1.5 py-0 text-[9px] font-semibold border flex items-center gap-0.5 ${
                            isPremiumEntitled
                              ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                              : "bg-white/10 text-slate-300 border-white/15"
                          }`}>
                            {!isPremiumEntitled && <Lock className="h-2.5 w-2.5" />}
                            {t("pro")}
                          </Badge>
                        )}
                      </SidebarMenuButton>
                    ) : (
                      <CollapsibleMenuItem
                        item={item}
                        location={location}
                        setLocation={setLocation}
                        isCollapsed={isCollapsed}
                        currentSearch={menuSearch}
                        cid={persistentClientId}
                        bestMatchItem={bestMatchItem}
                        highlightMatch={highlightMatch}
                        isPremiumEntitled={isPremiumEntitled}
                        tierFilter={tierFilter}
                      />
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

function CollapsibleMenuItem({
  item,
  location,
  setLocation,
  isCollapsed,
  currentSearch,
  cid,
  bestMatchItem,
  highlightMatch,
  isPremiumEntitled,
  tierFilter,
}: {
  item: any,
  location: string,
  setLocation: any,
  isCollapsed: boolean,
  currentSearch: string,
  cid: number | null,
  bestMatchItem: any,
  highlightMatch: any,
  isPremiumEntitled: boolean,
  tierFilter: "all" | "core",
}) {
  const filteredSubmenu = (item.submenu || []).filter((sub: any) => {
    if (tierFilter !== "core") return true;
    const subIsPro = Boolean(sub.isPremium) || isPremiumPath(sub.path);
    return !subIsPro;
  });
  if (tierFilter === "core" && filteredSubmenu.length === 0 && (Boolean(item.isPremium) || isPremiumPath(item.path))) {
    return null;
  }
  const resolvedPath = resolveNavigationPath(item.path, cid);
  const locationSearch = typeof window !== "undefined" ? window.location.search : "";
  const isVisuallyActive = item === bestMatchItem;
  const descendantActive = filteredSubmenu.some((sub: any) => branchIsActive(sub, location, locationSearch, cid));
  const sectionActive = isVisuallyActive || Boolean(descendantActive);
  const shouldBeOpen = isPathActive(resolvedPath, location, locationSearch) || Boolean(descendantActive);
  const [isOpen, setIsOpen] = useState(shouldBeOpen);

  useEffect(() => {
    if (shouldBeOpen) setIsOpen(true);
  }, [shouldBeOpen]);

  return (
    <div className="space-y-1">
      <SidebarMenuButton
        onClick={() => setIsOpen(!isOpen)}
        tooltip={item.label}
        isActive={sectionActive}
        className={`h-auto min-h-9 py-1.5 px-2.5 transition-colors font-medium rounded-md mb-0.5 mx-2 w-[calc(100%-16px)] ${sectionActive
          ? "bg-white/12 text-white"
          : "text-slate-300 hover:text-white hover:bg-white/6"
          }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {item.icon ? (
            <item.icon className={`h-4 w-4 min-w-[1rem] shrink-0 ${sectionActive ? "text-sky-400" : "text-slate-400"}`} />
          ) : null}
          <span className="ml-1.5 text-[13px] whitespace-normal leading-snug line-clamp-2 flex-1" title={item.label}>{highlightMatch(item.label, currentSearch)}</span>
        </div>
        {!isCollapsed && (
          <div className="ml-auto flex items-center gap-1.5">
            {(item.isPremium || isPremiumPath(item.path)) && (
              <Badge className={`px-1 py-0 text-[9px] font-semibold border flex items-center gap-0.5 ${
                isPremiumEntitled
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  : "bg-white/10 text-slate-300 border-white/15"
              }`}>
                {!isPremiumEntitled && <Lock className="h-2.5 w-2.5" />}
                PRO
              </Badge>
            )}
            <span className="opacity-60">
              {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </span>
          </div>
        )}
      </SidebarMenuButton>

      {isOpen && !isCollapsed && (
        <div className="pl-3 space-y-0.5 mt-0.5 border-l border-white/10 ml-4">
          {filteredSubmenu.map((subItem: any) => {
            if (subItem.submenu?.length) {
              return (
                <CollapsibleMenuItem
                  key={`${subItem.path}-${subItem.label}`}
                  item={subItem}
                  location={location}
                  setLocation={setLocation}
                  isCollapsed={isCollapsed}
                  currentSearch={currentSearch}
                  cid={cid}
                  bestMatchItem={bestMatchItem}
                  highlightMatch={highlightMatch}
                  isPremiumEntitled={isPremiumEntitled}
                  tierFilter={tierFilter}
                />
              );
            }
            const resolvedSubPath = resolveNavigationPath(subItem.path, cid);
            const isSubActive = subItem === bestMatchItem;
            const subIsPro = Boolean(subItem.isPremium) || isPremiumPath(subItem.path);

            return (
              <SidebarMenuButton
                key={subItem.path}
                isActive={isSubActive}
                onClick={() => setLocation(resolvedSubPath)}
                className={`h-auto min-h-8 py-1.5 px-2.5 transition-colors font-normal rounded-md mx-1.5 mb-0.5 w-[calc(100%-12px)] ${isSubActive
                  ? "bg-white/12 text-white font-medium hover:bg-white/15 hover:text-white"
                  : "text-slate-400 hover:text-slate-100 hover:bg-white/6"
                  }`}
              >
                <span className="ml-0.5 whitespace-normal leading-snug line-clamp-2 text-[12.5px] flex-1" title={subItem.label}>{highlightMatch(subItem.label, currentSearch)}</span>
                {subIsPro && (
                  <Badge className={`ml-auto px-1 py-0 text-[8.5px] font-semibold border flex items-center gap-0.5 ${
                    isPremiumEntitled
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-white/10 text-slate-300 border-white/15"
                  }`}>
                    {!isPremiumEntitled && <Lock className="h-2 w-2" />}
                    PRO
                  </Badge>
                )}
              </SidebarMenuButton>
            );
          })}
        </div>
      )}
    </div>
  );
}
