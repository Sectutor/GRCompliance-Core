import { useEffect, type ComponentType, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Redirect, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useClientContext } from "@/contexts/ClientContext";
import { isClientRouteDevBypass } from "@/lib/clientRouteDevBypass";
import { trpc } from "@/lib/trpc";

import { ui } from "@/i18n/ui";
/**
 * Same platform-admin roles as server `isAdmin` / `PLATFORM_ADMIN_ROLES`.
 * A workspace "owner" is not a platform admin. Comparison is exact:
 * the server does not lowercase the role.
 */
export const PLATFORM_ADMIN_ROLE_NAMES = [
  "admin",
  "super_admin",
  "super",
  "enterprise_admin",
  "ent_admin",
] as const;

export function isExactPlatformAdminRole(role: string | null | undefined): boolean {
  return (PLATFORM_ADMIN_ROLE_NAMES as readonly string[]).includes(role || "");
}

type PremiumGateError = { data?: { code?: string } } | null | undefined;

export type PremiumPageGate = "allow" | "loading" | "/upgrade-required" | "/clients" | "/login";

/**
 * Client view of resolvePremiumDecision. The server already decided;
 * this only chooses the page. Missing data, a loading query, and any
 * error fail closed (no premium children).
 */
export function premiumPageGate(input: {
  isDev: boolean;
  clientId: number | null | undefined;
  isLoading: boolean;
  error?: PremiumGateError;
  allowed?: boolean;
}): PremiumPageGate {
  if (input.isDev) return "allow";
  if (!input.clientId) return "/clients";
  if (input.isLoading) return "loading";
  const code = input.error?.data?.code;
  if (code === "FORBIDDEN" || code === "NOT_FOUND") return "/clients";
  if (code === "UNAUTHORIZED") return "/login";
  if (input.error || input.allowed !== true) return "/upgrade-required";
  return "allow";
}

function PremiumGateView({ gate, children }: { gate: PremiumPageGate; children: ReactNode }) {
  if (gate === "allow") return <>{children}</>;
  if (gate === "loading") return <PageLoader />;
  return <Redirect to={gate} />;
}

function useWorkspacePremiumQuery(enabled: boolean) {
  const { selectedClientId } = useClientContext();
  const [location] = useLocation();
  const urlClientMatch = location.match(/\/clients\/(\d+)/);
  const urlClientId = urlClientMatch ? parseInt(urlClientMatch[1], 10) : null;
  const effectiveClientId = urlClientId || selectedClientId || null;
  const isDev = isClientRouteDevBypass();
  const query = trpc.entitlement.decision.useQuery(
    { clientId: (effectiveClientId || 0) as number },
    {
      enabled: enabled && !!effectiveClientId && !isDev,
      retry: false,
      staleTime: 1000 * 60 * 5,
    },
  );
  const gate = premiumPageGate({
    isDev,
    clientId: effectiveClientId,
    isLoading: query.isLoading || (query.fetchStatus === "fetching" && query.data == null),
    error: query.error as PremiumGateError,
    allowed: query.data?.allowed,
  });
  return { gate, allowed: query.data?.allowed === true };
}

export function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen bg-[#020617] text-slate-100">
      <Loader2 className="h-8 w-8 animate-spin text-sky-300" />
    </div>
  );
}

// Unified Client Guard - Handles both Premium and Management checks
// This ensures that client data is fetched ONCE and shared across all guards
export function UnifiedClientGuard({
  children,
  requirePremium = false,
  requireManagement = false
}: {
  children: ReactNode,
  requirePremium?: boolean,
  requireManagement?: boolean
}) {
  const { selectedClientId, setPlanTier, setUserRole, userRole: contextRole, setIsPremiumStatus } = useClientContext();
  const [location] = useLocation();

  // Extract client ID from URL as primary
  const urlClientMatch = location.match(/\/clients\/(\d+)/);
  const urlClientId = urlClientMatch ? parseInt(urlClientMatch[1], 10) : null;
  const effectiveClientId = urlClientId || selectedClientId;

  const { data: userMe, isLoading: userLoading } = trpc.users.me.useQuery(undefined, {
    staleTime: 1000 * 60 * 5,
    retry: false
  });

  const { data: client, isLoading: clientLoading, error } = trpc.clients.get.useQuery(
    { id: effectiveClientId as number },
    {
      enabled: !!effectiveClientId,
      retry: false,
      staleTime: 1000 * 60 * 5,
    }
  );

  // Server decision (resolvePremiumDecision), including the instance entitlement.
  // Called on every visit so the hook order stays stable; the query stays off
  // unless this guard is actually gating premium.
  const premium = useWorkspacePremiumQuery(requirePremium);

  useEffect(() => {
    if (client) {
      if (client.planTier) setPlanTier(client.planTier);
      if (client.userRole) setUserRole(client.userRole);
    }
  }, [client, setPlanTier, setUserRole]);

  useEffect(() => {
    if (userMe?.planTier && !client) setPlanTier(userMe.planTier);
  }, [userMe, setPlanTier, client]);

  const isDev = isClientRouteDevBypass();
  const tier = client?.planTier || userMe?.planTier;
  const clientRole = client?.userRole || contextRole;
  const globalRole = userMe?.role;
  const isGlobalAdmin = ['admin', 'super_admin', 'enterprise_admin', 'ent_admin'].includes(globalRole || '');
  const isAdminOrOwner = isGlobalAdmin || clientRole === 'owner' || clientRole === 'admin';
  // Shared flag for pages that are not behind this gate. The gate itself
  // does not read this list; it follows entitlement.decision.
  const isPremiumTier = tier === 'consultant' || tier === 'enterprise';
  const isPremiumContext = isDev ? true : requirePremium ? premium.allowed : isPremiumTier;

  useEffect(() => {
    setIsPremiumStatus(isPremiumContext);
  }, [isPremiumContext, setIsPremiumStatus]);

  if (userLoading || (!!effectiveClientId && clientLoading)) return <PageLoader />;

  if (error?.data?.code === 'PRECONDITION_FAILED') {
    const message = error.message?.toLowerCase() || '';
    if (message.includes('mfa') || message.includes('multi-factor')) {
      return <Redirect to="/settings/security" />;
    }
    if (!isDev) {
      return <Redirect to="/upgrade-required" />;
    }
  }

  if (error?.data?.code === 'FORBIDDEN' || error?.data?.code === 'NOT_FOUND') {
    return <Redirect to="/clients" />;
  }

  if (requirePremium) {
    if (premium.gate === "loading") return <PageLoader />;
    if (premium.gate !== "allow") return <Redirect to={premium.gate} />;
  }

  if (requireManagement) {
    if (!isAdminOrOwner) {
      return <Redirect to="/dashboard" />;
    }
  }

  return <>{children}</>;
}

// Premium routes share one gate: entitlement.decision, which is
// resolvePremiumDecision on the server (paid plans and the instance
// entitlement). Loading and errors fail closed.
export function PremiumGuard({ children }: { children: ReactNode }) {
  return <UnifiedClientGuard requirePremium={true}>{children}</UnifiedClientGuard>;
}

/**
 * NIS2 page gate. Same server decision as PremiumGuard. It does not
 * update the shared premium flag used by other pages.
 */
export function Nis2PremiumGuard({ children }: { children: ReactNode }) {
  const premium = useWorkspacePremiumQuery(true);
  return <PremiumGateView gate={premium.gate}>{children}</PremiumGateView>;
}

/**
 * Browser gate for platform-admin pages. The server still enforces
 * adminProcedure. This keeps a non-admin from seeing the admin shell.
 * Loading and errors fail closed.
 */
export function AdminRoleGuard({ children }: { children: ReactNode }) {
  const query = trpc.users.me.useQuery(undefined, {
    retry: false,
    staleTime: 1000 * 60 * 5,
  });
  const loading = query.isLoading
    || (query.fetchStatus === "fetching" && query.data == null)
    || (query.isPending && query.data == null && !query.error);
  if (loading) return <PageLoader />;
  if (query.error || !isExactPlatformAdminRole(query.data?.role ?? null)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#020617] text-slate-100">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">{ui("accessDenied")}</h1>
          <p className="mt-2 text-slate-400">{ui("adminAccessRequired")}</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function ManagementGuard({ children }: { children: ReactNode }) {
  return <UnifiedClientGuard requireManagement={true}>{children}</UnifiedClientGuard>;
}

export function ProtectedRoute({ component: Component, children, ...rest }: { component?: ComponentType<any>; children?: ReactNode } & any) {
  const { session, loading } = useAuth();
  const [location] = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#020617] text-slate-100">
        <Loader2 className="h-8 w-8 animate-spin text-sky-300" />
      </div>
    );
  }

  if (!session) {
    console.log("ProtectedRoute: No session, redirecting to login");
    return <Redirect to="/login" />;
  }

  console.log("ProtectedRoute: Session valid, rendering component");

  const content = Component ? <Component {...rest} /> : <>{children}</>;
  const isClientRoute = location.match(/\/clients\/(\d+)/);
  if (isClientRoute) {
    return <UnifiedClientGuard>{content}</UnifiedClientGuard>;
  }
  return content;
}
