import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import * as db from "../db";
import { logger } from "../lib/logger";
import {
    communityEditionBlocksAccess,
    isDemoCloneClient,
    isDemoTemplateClientId,
    ownWorkspaceAllowance,
} from "../lib/demoWorkspacePolicy";
import { isFilmingUserEmail } from "../lib/demoRetentionPolicy";
import { isPublicDemoVisitor, PUBLIC_DEMO_CLIENT_MESSAGE } from "../lib/publicDemoAccess";
import { DEMO_LOCKED_USER_MESSAGE } from "../lib/demoModeWriteGuard";
import { canWriteWorkspaceRole } from "../lib/workspaceRole";
import * as schema from "../schema";
import { userClients } from "../schema";
import { middleware } from "./trpc-base";
import { PLATFORM_ADMIN_ROLES as DEMO_PLATFORM_ADMIN_ROLES } from "../lib/demoRetentionPolicy";

import { uiText, chromeLocale } from "@/i18n/chromeLocale";
/**
 * Platform admins may cross workspaces. A global "owner" value is a
 * workspace role, not a platform admin — that lock lives on this branch
 * and is intentionally narrower than GRCompliance-Core.
 * The list itself lives in demoRetentionPolicy so there is one copy.
 */
export const PLATFORM_ADMIN_ROLES: string[] = [...DEMO_PLATFORM_ADMIN_ROLES];

/**
 * Procedures whose input `id` is the workspace itself.
 * On this branch that is every `clients.*` procedure (`clients.get({ id })`
 * and the other client-record calls). Do not shrink this to `clients.get`
 * only: `clients.update({ id })` and the platform-admin gate tests depend
 * on it. Do not widen it either. Everywhere else, `id` is a row id.
 */
export function usesInputIdAsWorkspace(path: string): boolean {
    return path.startsWith("clients.");
}

/**
 * Procedures whose row id must not authorize a workspace.
 * checkClientAccess on this branch already ignores `input.id` outside
 * `clients.*`. These paths still load `client_id` from the row.
 */
export const RECORD_ID_PATHS = new Set([
    "clientPolicies.get",
    "clientPolicies.getRACI",
    "clientPolicies.updateRACI",
    "clientPolicies.getLinkedRisks",
    "clientPolicies.getLinkedControls",
    "clientPolicies.linkRisk",
    "clientPolicies.unlinkRisk",
    "clientPolicies.activity",
    "policyManagement.getAssignments",
    "policyManagement.viewPolicy",
    "policyManagement.attestPolicy",
    "policyManagement.assignPolicy",
    "policyManagement.requestException",
    "policyManagement.reviewException",
    "policyManagement.getExceptions",
    "policyManagement.getMyPolicies",
    "clientControls.get",
    "clientControls.update",
    "clientControls.getLinkedPolicies",
    "compliance.clientControls.get",
    "compliance.clientControls.update",
    "compliance.remediationTasks.update",
    "compliance.remediationTasks.list",
    "compliance.remediationTasks.create",
    "remediationTasks.update",
    "remediationTasks.list",
    "remediationTasks.create",
    "compliance.gapQuestionnaireRequests.create",
    "universalTasks.update",
    "gapQuestionnaire.create",
]);

export function isPlatformAdmin(role: string | null | undefined): boolean {
    return PLATFORM_ADMIN_ROLES.includes(role || "");
}

export function canEditWorkspace(clientRole: string | null | undefined): boolean {
    return canWriteWorkspaceRole(clientRole);
}

export function assertSameWorkspace(recordClientId: number, supplied: unknown) {
    if (supplied === undefined || supplied === null || supplied === "") return;
    const suppliedId = Number(supplied);
    if (!Number.isInteger(suppliedId)) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "recordDoesNotBelongToTheSpecifiedWorkspace"),
        });
    }
    if (suppliedId !== recordClientId) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "recordDoesNotBelongToTheSpecifiedWorkspace"),
        });
    }
}

export type WorkspaceMembership = {
    role: string;
    accessExpiresAt?: Date | string | null;
};

export type MembershipRow = {
    clientId: number;
    role: string;
    joinedAt?: Date | string | null;
    deploymentType?: string | null;
    notes?: string | null;
};

export type OwnedWorkspaceRow = {
    clientId: number;
    deploymentType?: string | null;
    notes?: string | null;
};

export type WorkspaceAccessDirectory = {
    findMembership(userId: number, clientId: number): Promise<WorkspaceMembership | null>;
    listMemberships(userId: number): Promise<MembershipRow[]>;
    getUser(userId: number): Promise<{ maxClients?: number | null } | null>;
    listOwnedClients(userId: number): Promise<OwnedWorkspaceRow[]>;
};

export async function getDefaultWorkspaceDirectory(): Promise<WorkspaceAccessDirectory> {
    return defaultDirectory();
}

async function defaultDirectory(): Promise<WorkspaceAccessDirectory> {
    const dbConn = await db.getDb();
    return {
        async findMembership(userId, clientId) {
            const membership = await dbConn
                .select()
                .from(userClients)
                .where(and(eq(userClients.userId, userId), eq(userClients.clientId, clientId)))
                .limit(1);
            return membership[0] ?? null;
        },
        async listMemberships(userId) {
            return dbConn
                .select({
                    clientId: userClients.clientId,
                    role: userClients.role,
                    joinedAt: userClients.joinedAt,
                    deploymentType: schema.clients.deploymentType,
                    notes: schema.clients.notes,
                })
                .from(userClients)
                .innerJoin(schema.clients, eq(userClients.clientId, schema.clients.id))
                .where(eq(userClients.userId, userId))
                .orderBy(asc(userClients.joinedAt));
        },
        async getUser(userId) {
            const user = await db.getUserById(userId);
            return user ?? null;
        },
        async listOwnedClients(userId) {
            return dbConn
                .select({
                    clientId: userClients.clientId,
                    deploymentType: schema.clients.deploymentType,
                    notes: schema.clients.notes,
                })
                .from(userClients)
                .innerJoin(schema.clients, eq(userClients.clientId, schema.clients.id))
                .where(and(eq(userClients.userId, userId), eq(userClients.role, "owner")))
                .orderBy(asc(schema.clients.createdAt));
        },
    };
}

/**
 * Uses the workspace name stored on the client row.
 * A lookup failure still refuses the write, without a hardcoded name.
 */
export async function templateReadonlyMessage(clientId: number): Promise<string> {
    let name: string | null = null;
    try {
        const dbConn = await db.getDb();
        const [row] = await dbConn
            .select({ name: schema.clients.name })
            .from(schema.clients)
            .where(eq(schema.clients.id, clientId))
            .limit(1);
        const trimmed = typeof row?.name === "string" ? row.name.trim() : "";
        if (trimmed) name = trimmed;
    } catch {
        name = null;
    }
    const label = name ? `The ${name}` : "This";
    return `${label} demo template is read-only. Edit your private demo copy instead.`;
}

/**
 * Login is enforced by the caller. This checks that `clientId` is a
 * workspace the user may use, including the Latore template lock,
 * Community single-workspace rules, and plan limits. Platform admins
 * are allowed without a membership row. Global role "owner" is not.
 */
export async function authorizeWorkspace(
    ctx: { user?: { id: number; role?: string | null; email?: string | null } | null },
    clientId: number,
    directory?: WorkspaceAccessDirectory,
    options?: { type?: string; readOnlyOnSharedTemplate?: boolean },
): Promise<{ clientRole: string }> {
    if (!ctx.user) {
        throw new TRPCError({
            code: "UNAUTHORIZED",
            message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
        });
    }

    if (!Number.isInteger(clientId) || clientId <= 0) {
        throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "clientIdIsRequiredForThisOperation") });
    }

    const filming = isFilmingUserEmail(ctx.user.email);
    const demoVisitor = isPublicDemoVisitor(ctx.user);
    if ((filming || demoVisitor) && !isDemoTemplateClientId(clientId)) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: demoVisitor ? PUBLIC_DEMO_CLIENT_MESSAGE : "No access to this client workspace. Membership required.",
        });
    }
    if (demoVisitor && options?.type === "mutation") {
        throw new TRPCError({ code: "FORBIDDEN", message: DEMO_LOCKED_USER_MESSAGE });
    }

    if (!filming && !demoVisitor && isPlatformAdmin(ctx.user.role)) {
        return { clientRole: "owner" };
    }

    // Platform admins already returned above, and that path does not touch the
    // database. Everyone else is refused before membership lookup. The refusal
    // reads the workspace name so the message matches the row.
    // agentsPreview.run sets readOnlyOnSharedTemplate. It does not write rows.
    if (isDemoTemplateClientId(clientId) && options?.type === "mutation" && !options.readOnlyOnSharedTemplate) {
        throw new TRPCError({ code: "FORBIDDEN", message: await templateReadonlyMessage(clientId) });
    }

    const dir = directory ?? (await defaultDirectory());
    const membership = await dir.findMembership(ctx.user.id, clientId);
    if (!membership) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "noAccessToThisClientWorkspaceMembershipRequired"),
        });
    }

    if (membership.accessExpiresAt && new Date() > new Date(membership.accessExpiresAt)) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "yourAccessToThisWorkspaceHasExpired"),
        });
    }

    if (process.env.VITE_ENABLE_PREMIUM === "false") {
        const allMemberships = await dir.listMemberships(ctx.user.id);
        if (communityEditionBlocksAccess(allMemberships, clientId)) {
            throw new TRPCError({
                code: "FORBIDDEN",
                message: uiText(chromeLocale(), "communityEditionIsLimitedToASingleWorkspace"),
            });
        }
    }

    if (membership.role === "owner" && process.env.VITE_ENABLE_PREMIUM !== "false") {
        const fullUser = await dir.getUser(ctx.user.id);
        const maxClients = fullUser?.maxClients ?? 2;
        const ownLimit = ownWorkspaceAllowance(maxClients);
        const ownedRows = await dir.listOwnedClients(ctx.user.id);

        const templateIds = ownedRows.filter((row) => isDemoTemplateClientId(row.clientId)).map((row) => row.clientId);
        const demoIds = ownedRows
            .filter((row) => isDemoCloneClient(row) && !isDemoTemplateClientId(row.clientId))
            .slice(0, 1)
            .map((row) => row.clientId);
        const ownIds = ownedRows
            .filter((row) => !isDemoCloneClient(row) && !isDemoTemplateClientId(row.clientId))
            .slice(0, ownLimit)
            .map((row) => row.clientId);
        const allowedClientIds = [...demoIds, ...ownIds, ...templateIds];

        if (!allowedClientIds.includes(clientId)) {
            logger.warn({
                message: "[checkClientAccess] Client exceeds maxClients limit",
                clientId,
                maxClients,
                userId: ctx.user.id,
            });
            throw new TRPCError({
                code: "FORBIDDEN",
                message: `This workspace exceeds your plan limit of ${maxClients} organizations. Please upgrade or remove excess workspaces.`,
            });
        }
    }

    const clientRole = isDemoTemplateClientId(clientId) ? "viewer" : membership.role;
    return { clientRole };
}

export async function accessRecordWorkspace(
    ctx: { user?: { id: number; role?: string | null } | null },
    rawInput: any,
    loadOwnerClientId: (raw: any) => Promise<number | null | undefined>,
    options?: { minRole?: "viewer" | "editor"; directory?: WorkspaceAccessDirectory; type?: string },
): Promise<{ clientId: number; clientRole: string }> {
    if (!ctx?.user) {
        throw new TRPCError({
            code: "UNAUTHORIZED",
            message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
        });
    }

    const owner = await loadOwnerClientId(rawInput ?? {});
    if (owner == null || !Number.isInteger(owner) || owner <= 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "recordNotFound") });
    }

    assertSameWorkspace(owner, rawInput?.clientId);
    const access = await authorizeWorkspace(ctx, owner, options?.directory, { type: options?.type });
    if (options?.minRole === "editor" && !canEditWorkspace(access.clientRole)) {
        throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "readOnlyAccess") });
    }
    return { clientId: owner, clientRole: access.clientRole };
}

type MiddlewareInputSource = {
    rawInput?: unknown;
    input?: unknown;
    getRawInput?: () => Promise<unknown>;
    type?: string;
    ctx: any;
    next: (opts?: { ctx?: any }) => unknown;
};

/** Unwrap tRPC raw input, including a superjson `{ json }` envelope. */
export async function readProcedureInput(opts: MiddlewareInputSource): Promise<Record<string, unknown>> {
    let raw: unknown = opts.rawInput ?? opts.input;
    if (raw === undefined && typeof opts.getRawInput === "function") {
        try {
            raw = await opts.getRawInput();
        } catch {
            raw = undefined;
        }
    }
    if (!raw || typeof raw !== "object") return {};
    const envelope = raw as { json?: unknown };
    if (envelope.json && typeof envelope.json === "object") {
        return envelope.json as Record<string, unknown>;
    }
    return raw as Record<string, unknown>;
}

export function bindRecordWorkspace(
    loadOwnerClientId: (raw: any) => Promise<number | null | undefined>,
    options?: { minRole?: "viewer" | "editor"; directory?: WorkspaceAccessDirectory },
) {
    return middleware(async (opts) => {
        const raw = await readProcedureInput(opts as MiddlewareInputSource);
        const access = await accessRecordWorkspace(opts.ctx, raw, loadOwnerClientId, {
            ...options,
            type: (opts as { type?: string }).type,
        });
        return opts.next({
            ctx: {
                ...opts.ctx,
                clientId: access.clientId,
                clientRole: access.clientRole,
            },
        });
    });
}

/**
 * Workspaces the caller may read. Platform admins are allowed across
 * workspaces. Everyone else gets the memberships authorizeWorkspace
 * would accept (expired, over-plan, and Community-blocked rows drop out).
 */
export async function listCallerWorkspaceIds(
    ctx: { user?: { id: number; role?: string | null } | null },
    directory?: WorkspaceAccessDirectory,
): Promise<number[] | "all"> {
    if (!ctx?.user) {
        throw new TRPCError({
            code: "UNAUTHORIZED",
            message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
        });
    }
    if (isPlatformAdmin(ctx.user.role)) return "all";

    const dir = directory ?? (await defaultDirectory());
    const rows = await dir.listMemberships(ctx.user.id);
    const allowed: number[] = [];
    for (const row of rows) {
        try {
            await authorizeWorkspace(ctx, row.clientId, dir);
            allowed.push(row.clientId);
        } catch (err) {
            if (err instanceof TRPCError && (err.code === "FORBIDDEN" || err.code === "UNAUTHORIZED")) {
                continue;
            }
            throw err;
        }
    }
    return allowed;
}

/**
 * Narrow a search to one requested workspace, or to every workspace the
 * caller may read. A requested workspace outside that set is rejected.
 */
export function scopedSearchWorkspaces(
    allowed: number[] | "all",
    requested?: number | null,
): number[] | "all" {
    if (requested != null && allowed !== "all" && !allowed.includes(requested)) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "noAccessToThisClientWorkspaceMembershipRequired"),
        });
    }
    return requested != null ? [requested] : allowed;
}

/** The signed-in user's id. Missing or non-positive ids are refused. There is no user 1 fallback. */
export function requireActorId(ctx: { user?: { id?: number | null } | null }): number {
    const userId = Number(ctx?.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
        throw new TRPCError({
            code: "UNAUTHORIZED",
            message: uiText(chromeLocale(), "authenticationRequired2"),
        });
    }
    return userId;
}

/**
 * Workspace the caller actually selected: the x-client-id header, then a
 * clientId claim on the session user. There is no default workspace.
 * A missing id, or an id the caller is not a member of, is refused.
 */
export async function requireCallerWorkspace(
    ctx: { user?: { id: number; role?: string | null; email?: string | null; clientId?: number | null } | null; clientId?: number | null },
    minRole: "viewer" | "editor" = "viewer",
): Promise<number> {
    const header = Number(ctx?.clientId);
    const claim = Number(ctx?.user?.clientId);
    const clientId = Number.isInteger(header) && header > 0
        ? header
        : Number.isInteger(claim) && claim > 0
            ? claim
            : 0;
    if (!clientId) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "noAccessToThisClientWorkspaceMembershipRequired"),
        });
    }
    if (minRole === "editor") {
        await requireWorkspaceEditor(ctx, clientId);
    } else {
        await authorizeWorkspace(ctx, clientId);
    }
    return clientId;
}

/** Editor (or owner or admin) of this workspace. Viewers are rejected. */
export async function requireWorkspaceEditor(
    ctx: { user?: { id: number; role?: string | null } | null },
    clientId: number,
    directory?: WorkspaceAccessDirectory,
): Promise<{ clientRole: string }> {
    const access = await authorizeWorkspace(ctx, clientId, directory, { type: "mutation" });
    if (!canEditWorkspace(access.clientRole)) {
        throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "readOnlyAccess") });
    }
    return access;
}

/**
 * A controls-catalogue row is global reference data when it has no workspace.
 * Tenant rows (private framework imports) are visible only for an authorized workspace.
 */
export function controlRowVisible(
    rowClientId: number | null | undefined,
    authorizedClientId: number | undefined,
): boolean {
    if (rowClientId == null) return true;
    return authorizedClientId != null && rowClientId === authorizedClientId;
}

const WORKSPACE_ROLE_RANK: Record<string, number> = {
    viewer: 1,
    editor: 2,
    admin: 3,
    owner: 4,
};

/**
 * An editor cannot invite above their own role. Only an owner can grant owner,
 * including to another owner. Platform admins reach this as workspace role "owner".
 */
export function assertCanGrantRole(callerRole: string | null | undefined, requestedRole: string) {
    if (requestedRole === "owner" && callerRole !== "owner") {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "onlyAnOwnerCanGrantTheOwnerRole"),
        });
    }
    const callerRank = WORKSPACE_ROLE_RANK[callerRole || ""] ?? 0;
    const requestedRank = WORKSPACE_ROLE_RANK[requestedRole] ?? Number.POSITIVE_INFINITY;
    if (requestedRank > callerRank) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "youCannotInviteAMemberAboveYourOwn"),
        });
    }
}

/**
 * Requiring MFA is a workspace security setting. Editors and viewers cannot change it.
 * Platform admins can. A global role of "owner" is not a platform admin.
 */
export function assertCanRequireMfa(
    platformRole: string | null | undefined,
    clientRole: string | null | undefined,
) {
    if (isPlatformAdmin(platformRole)) return;
    if (clientRole === "owner" || clientRole === "admin") return;
    throw new TRPCError({
        code: "FORBIDDEN",
        message: uiText(chromeLocale(), "onlyAWorkspaceOwnerOrAdminCanRequire"),
    });
}

/** Auditor invites add a workspace member. Editors and viewers cannot do that. */
export function assertCanInviteAuditor(callerRole: string | null | undefined) {
    if (callerRole !== "owner" && callerRole !== "admin") {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "onlyAnOwnerOrAdminCanInviteAn"),
        });
    }
}

/**
 * Delete rights follow the comment's workspace, not the caller's other membership.
 * The author may delete their own comment. An admin or owner of that same workspace may delete any comment there.
 */
export function assertCommentDelete(input: {
    commentClientId: number;
    suppliedClientId: number;
    commentAuthorId: number | null | undefined;
    callerId: number;
    workspaceRole: string | null | undefined;
    callerPlatformRole?: string | null;
}) {
    assertSameWorkspace(input.commentClientId, input.suppliedClientId);
    const isAuthor = input.commentAuthorId != null && input.commentAuthorId === input.callerId;
    const isWorkspaceAdmin = input.workspaceRole === "admin" || input.workspaceRole === "owner";
    if (!isAuthor && !isWorkspaceAdmin && !isPlatformAdmin(input.callerPlatformRole)) {
        throw new TRPCError({
            code: "FORBIDDEN",
            message: uiText(chromeLocale(), "youCanOnlyDeleteYourOwnComments"),
        });
    }
}

export function resolveClaimedWorkspaceId(input: any, _path: string, headerClientId: unknown): number | null { const explicit = Number(input?.clientId); if (Number.isFinite(explicit) && explicit > 0) return explicit; const idField = Number(input?.id); if (Number.isFinite(idField) && idField > 0) return idField; const header = Number(headerClientId); return Number.isFinite(header) && header > 0 ? header : null; }

