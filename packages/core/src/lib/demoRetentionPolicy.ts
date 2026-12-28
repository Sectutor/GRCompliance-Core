import i18n from "../i18n/config";
import { translateUi } from "../i18n/ui";
import { isUiLanguage, LOCALE_MANIFEST, type UiLanguage } from "../i18n/languages";
import { isSelfHostedEdition } from "./license/edition";
import { fictionalDemoEmail } from "./demoClientRename";
import { isDemoTemplateClientId } from "./demoWorkspacePolicy";

/**
 * Who counts as a demo account, and which workspaces the retention job may delete.
 *
 * On a demo deployment (DEMO_SHARED_WORKSPACE=true, unless DEMO_RETENTION_ENABLED
 * overrides it) every signup is a demo account. The only exclusions are the
 * operator admin (COMPLIANCE_ADMIN_EMAIL, or admin@complianceos.local when that
 * env var is unset — the same default server_entry uses), DEMO_LOGIN_EMAIL,
 * FILMING_USER_EMAIL, and platform-admin roles. There is no paid-plan or
 * Stripe exception: this deployment has no paying customers.
 *
 * Boot does not delete anything. The daily job deletes only accounts that are
 * already marked demo and whose demo_expires_at is in the past.
 */

export const PLATFORM_ADMIN_ROLES = [
    "admin",
    "super_admin",
    "super",
    "enterprise_admin",
    "ent_admin",
] as const;

export const DEFAULT_ADMIN_EMAIL = "admin@complianceos.local";
export const DEFAULT_RETENTION_DAYS = 7;
/** Distinct from the private-demo-copy lock (914201) and the orphan-reset lock. */
export const DEMO_RETENTION_LOCK_KEY = 914203;

export type DemoEnv = Record<string, string | undefined>;

export type AccountForClassification = {
    email?: string | null;
    role?: string | null;
    createdAt?: Date | string | null;
    isDemo?: boolean | null;
    accountType?: string | null;
    demoExpiresAt?: Date | string | null;
};

export type ClassifiedAccount = {
    isDemo: boolean;
    accountType: "demo" | "standard";
    demoExpiresAt: Date | null;
    changed: boolean;
};

export type WorkspaceMembership = {
    userId: number;
    clientId: number;
    role?: string | null;
};

export function isPlatformAdminRole(role: string | null | undefined): boolean {
    const normalized = (role || "").trim().toLowerCase();
    return (PLATFORM_ADMIN_ROLES as readonly string[]).includes(normalized);
}

/**
 * Retention runs on the demo deployment by default. DEMO_RETENTION_ENABLED=true
 * or false wins over DEMO_SHARED_WORKSPACE.
 */
export function retentionEnabled(env: DemoEnv = process.env): boolean {
    const flag = (env.DEMO_RETENTION_ENABLED || "").trim().toLowerCase();
    if (flag === "true") return true;
    if (flag === "false") return false;
    return env.DEMO_SHARED_WORKSPACE === "true";
}

/** Production app host. The public demo must not treat this name as itself. */
export function hostIsProductionApp(value: string | undefined): boolean {
    const host = (value || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0]
        .split(":")[0];
    return host === "app.grcompliance.com" || host === "www.app.grcompliance.com";
}

/**
 * Hosted public demo. Self-hosted ignores the demo flags. A configured
 * production-app host refuses the match even when a demo flag is set.
 */
export function isHostedPublicDemo(env: DemoEnv = process.env): boolean {
    if (!isPublicDemoNoticeEnabled(env)) return false;
    const hosts = [env.CANONICAL_HOST, env.APP_URL, env.VITE_APP_URL, env.NEXT_PUBLIC_APP_URL];
    return !hosts.some((host) => hostIsProductionApp(host));
}

export function filmingUserEmail(env: DemoEnv = process.env): string {
    return fictionalDemoEmail((env.FILMING_USER_EMAIL || "").trim().toLowerCase());
}

export function isFilmingUserEmail(
    email: string | null | undefined,
    env: DemoEnv = process.env,
): boolean {
    const filming = filmingUserEmail(env);
    const normalized = (email || "").trim().toLowerCase();
    return filming.includes("@") && normalized === filming;
}

/** Client ids a filming account may see. Other callers keep their list. */
export function filmingListedClientIds(
    email: string | null | undefined,
    clientIds: number[],
    env: DemoEnv = process.env,
): number[] {
    if (!isFilmingUserEmail(email, env)) return clientIds;
    return clientIds.filter((id) => isDemoTemplateClientId(id, env));
}

export function hostIsPublicDemo(value: string | undefined): boolean {
    const host = (value || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0]
        .split(":")[0];
    return host === "demo.grcompliance.com";
}

/**
 * Login and signup warning for the public demo only.
 * Self-hosted installs never match, even if a demo flag is copied into their env.
 * Hosted demo turns this on with DEMO_SHARED_WORKSPACE, DEMO_INSTANCE, or
 * CANONICAL_HOST (or the request host) set to demo.grcompliance.com.
 */
export function isPublicDemoNoticeEnabled(env: DemoEnv = process.env, requestHost?: string): boolean {
    if (isSelfHostedEdition()) return false;
    if (env.DEMO_SHARED_WORKSPACE === "true") return true;
    if (env.DEMO_INSTANCE === "true") return true;
    if (hostIsPublicDemo(env.CANONICAL_HOST)) return true;
    if (hostIsPublicDemo(requestHost)) return true;
    return false;
}

export function retentionDays(env: DemoEnv = process.env): number {
    const parsed = Number(env.DEMO_RETENTION_DAYS);
    if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_RETENTION_DAYS;
    return Math.floor(parsed);
}

export function resolveTemplateClientId(env: DemoEnv = process.env): number {
    const raw = env.DEMO_TEMPLATE_CLIENT_ID || env.DEMO_SHARED_CLIENT_ID || "7";
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : 7;
}

export function addDays(date: Date, days: number): Date {
    const next = new Date(date.getTime());
    next.setUTCDate(next.getUTCDate() + days);
    return next;
}

/**
 * Calendar date shown for a demo account: signup instant + the current
 * retentionDays setting. Login copy uses the same retentionDays() count.
 * This does not change the stored demo_expires_at the deletion job reads.
 */
export function demoDeletionDate(
    createdAt: Date | string | null | undefined,
    env: DemoEnv = process.env,
): Date | null {
    if (createdAt == null || createdAt === "") return null;
    const created = new Date(createdAt);
    if (Number.isNaN(created.getTime())) return null;
    return addDays(created, retentionDays(env));
}

/** In-app banner date. Only demo accounts, and only from signup + retentionDays. */
export function demoNoticeDeletionDate(
    account: AccountForClassification,
    env: DemoEnv = process.env,
): Date | null {
    if (account.isDemo !== true) return null;
    return demoDeletionDate(account.createdAt, env);
}

/**
 * New signups expire created_at + N days. Existing accounts whose natural
 * expiry is already in the past expire now + N days, so the banner can warn
 * them for a full retention window before anything is deleted.
 */
export function initialDemoExpiry(createdAt: Date, now: Date, days: number): Date {
    const natural = addDays(createdAt, days);
    if (natural.getTime() > now.getTime()) return natural;
    return addDays(now, days);
}

export function isExcludedFromDemo(
    account: AccountForClassification,
    env: DemoEnv = process.env
): boolean {
    const email = (account.email || "").trim().toLowerCase();
    const admin = (env.COMPLIANCE_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
    const demoLogin = (env.DEMO_LOGIN_EMAIL || "").trim().toLowerCase();
    if (email && admin && email === admin) return true;
    if (email && demoLogin && email === demoLogin) return true;
    if (isFilmingUserEmail(account.email, env)) return true;
    if (isPlatformAdminRole(account.role)) return true;
    return false;
}

function sameInstant(left: Date | null, right: Date | string | null | undefined): boolean {
    if (!left && !right) return true;
    if (!left || !right) return false;
    const other = new Date(right);
    if (Number.isNaN(other.getTime())) return false;
    return left.getTime() === other.getTime();
}

/**
 * Decide the stored demo flags for one account. A second call does not extend
 * an expiry that was already saved, so the daily job cannot postpone deletion
 * forever. Protected accounts are forced back to standard.
 */
export function classifyAccount(
    account: AccountForClassification,
    env: DemoEnv = process.env,
    now: Date = new Date()
): ClassifiedAccount {
    if (!retentionEnabled(env)) {
        return {
            isDemo: !!account.isDemo,
            accountType: account.accountType === "demo" ? "demo" : "standard",
            demoExpiresAt: account.demoExpiresAt ? new Date(account.demoExpiresAt) : null,
            changed: false,
        };
    }

    if (isExcludedFromDemo(account, env)) {
        const changed = !!account.isDemo || account.accountType === "demo" || account.demoExpiresAt != null;
        return { isDemo: false, accountType: "standard", demoExpiresAt: null, changed };
    }

    const days = retentionDays(env);
    const createdAt = account.createdAt ? new Date(account.createdAt) : now;
    const created = Number.isNaN(createdAt.getTime()) ? now : createdAt;
    const alreadyMarked = account.isDemo === true && account.accountType === "demo" && account.demoExpiresAt != null;
    const demoExpiresAt = alreadyMarked
        ? new Date(account.demoExpiresAt as Date | string)
        : initialDemoExpiry(created, now, days);
    const changed = !account.isDemo
        || account.accountType !== "demo"
        || !sameInstant(demoExpiresAt, account.demoExpiresAt);
    return { isDemo: true, accountType: "demo", demoExpiresAt, changed };
}

/** Columns for a brand-new signup insert. Empty when the account is not a demo. */
export function demoSignupValues(
    email: string | null | undefined,
    role: string | null | undefined,
    createdAt: Date = new Date(),
    env: DemoEnv = process.env,
    now: Date = new Date()
): { isDemo: true; accountType: "demo"; demoExpiresAt: Date } | Record<string, never> {
    const classified = classifyAccount(
        { email, role, createdAt, isDemo: false, accountType: "standard", demoExpiresAt: null },
        env,
        now
    );
    if (!classified.isDemo || !classified.demoExpiresAt) return {};
    return { isDemo: true, accountType: "demo", demoExpiresAt: classified.demoExpiresAt };
}

export function isExpiredDemoAccount(account: AccountForClassification, now: Date = new Date()): boolean {
    if (account.isDemo !== true) return false;
    if (account.accountType !== "demo") return false;
    if (!account.demoExpiresAt) return false;
    const expiry = new Date(account.demoExpiresAt);
    if (Number.isNaN(expiry.getTime())) return false;
    return expiry.getTime() <= now.getTime();
}

export function selectExpiredDemoUserIds<T extends AccountForClassification & { id: number }>(
    accounts: T[],
    now: Date = new Date()
): number[] {
    return accounts.filter((account) => isExpiredDemoAccount(account, now)).map((account) => account.id);
}

/**
 * Workspaces to delete with the expired demo users.
 * The template client is never returned. A workspace is deleted only when an
 * expired user owns it and every member is in the expired set (no remaining
 * non-expired member, including on a private Latore copy).
 */
export function selectWorkspacesToDelete(
    memberships: WorkspaceMembership[],
    expiredUserIds: readonly number[],
    templateClientId: number
): number[] {
    const expired = new Set(expiredUserIds);
    const byClient = new Map<number, WorkspaceMembership[]>();
    for (const membership of memberships) {
        if (!Number.isInteger(membership.clientId) || membership.clientId <= 0) continue;
        const list = byClient.get(membership.clientId) || [];
        list.push(membership);
        byClient.set(membership.clientId, list);
    }

    const drop: number[] = [];
    for (const [clientId, members] of byClient) {
        if (clientId === templateClientId) continue;
        if (members.length === 0) continue;
        const expiredOwner = members.some(
            (member) => expired.has(member.userId) && (member.role || "").trim().toLowerCase() === "owner"
        );
        if (!expiredOwner) continue;
        const survivor = members.some((member) => !expired.has(member.userId));
        if (!survivor) drop.push(clientId);
    }
    return drop.sort((a, b) => a - b);
}

export function formatDemoDeletionDate(date: Date, locale?: string): string {
    const lang: UiLanguage = isUiLanguage(locale) ? locale : "en";
    const dateLocale = LOCALE_MANIFEST[lang]?.dateLocale || lang;
    return new Intl.DateTimeFormat(dateLocale, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(date);
}

export function demoRetentionBannerText(date: Date, locale?: string): string {
    const lang: UiLanguage = isUiLanguage(locale)
        ? locale
        : isUiLanguage(i18n.language)
            ? i18n.language
            : "en";
    return translateUi(lang, "demoAccountYourDataIsDeletedOn", {
        date: formatDemoDeletionDate(date, lang),
    });
}
