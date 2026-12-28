import { TRPCError } from "@trpc/server";
import { asc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "../db";
import * as schema from "../schema";
import { assertTemplateRowReadable } from "./templateAccess";
import { isDemoTemplateClientId } from "../lib/demoWorkspacePolicy";
import {
    isPublicDemoVisitor,
    PUBLIC_DEMO_MODEL_MESSAGE,
    publicDemoLockEnabled,
} from "../lib/publicDemoAccess";
import {
    authorizeWorkspace,
    type WorkspaceAccessDirectory,
} from "./workspaceAccess";

/**
 * HTTP workspace checks for routes that are not tRPC procedures.
 * Anonymous callers are rejected. A caller-supplied workspace is authorized
 * with the same helper as the record procedures. Nothing here invents a user.
 */
export class HttpAccessError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export type HttpUser = {
    id: number;
    email?: string | null;
    role?: string | null;
};

export function httpStatus(error: unknown): { status: number; error: string } | null {
    if (error instanceof HttpAccessError) {
        return { status: error.status, error: error.message };
    }
    if (error instanceof TRPCError) {
        const status = error.code === "UNAUTHORIZED" ? 401 : error.code === "NOT_FOUND" ? 404 : 403;
        return { status, error: error.message };
    }
    return null;
}

export function requireRealUser(user: HttpUser | null | undefined): HttpUser {
    const id = Number(user?.id);
    if (!user || !Number.isInteger(id) || id <= 0) {
        throw new HttpAccessError(401, "Authentication required");
    }
    return { id, email: user.email, role: user.role };
}

function parsePositiveId(value: unknown): number | null | undefined {
    if (value === undefined || value === null || value === "") return null;
    const parsed = typeof value === "number" ? value : Number(String(value).trim());
    if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
    return parsed;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;

/** A single path segment under the caller's workspace. Slashes and `..` never become a root folder. */
export function safeUploadSegment(folder: unknown): string {
    const raw = String(folder ?? "").split(/[/\\]/).filter(Boolean)[0] ?? "";
    if (!raw || raw === "." || raw === ".." || !SAFE_SEGMENT.test(raw)) return "files";
    return raw;
}

export function buildTenantUploadKey(clientId: number, filename: string, folder: unknown, unique: string): string {
    const segment = safeUploadSegment(folder);
    const safeFilename = String(filename || "file")
        .replace(/[/\\:*?"<>|]/g, "_")
        .replace(/\.\./g, "")
        .replace(/^\.+/, "")
        .substring(0, 255) || "file";
    return `clients/${clientId}/${segment}/${unique}-${safeFilename}`;
}

export async function resolveUploadClientId(
    user: HttpUser | null | undefined,
    supplied: unknown,
    directory?: WorkspaceAccessDirectory,
): Promise<number> {
    const real = requireRealUser(user);
    const parsed = parsePositiveId(supplied);
    if (parsed === undefined) {
        throw new HttpAccessError(400, "A workspace is required");
    }
    if (parsed != null) {
        await authorizeWorkspace({ user: real }, parsed, directory, { type: "mutation" });
        return parsed;
    }
    if (!directory) {
        throw new HttpAccessError(403, "A workspace is required");
    }
    const memberships = await directory.listMemberships(real.id);
    const first = memberships.find((row) => Number.isInteger(row.clientId) && row.clientId > 0);
    if (!first) {
        throw new HttpAccessError(403, "A workspace is required");
    }
    await authorizeWorkspace({ user: real }, first.clientId, directory, { type: "mutation" });
    return first.clientId;
}

/**
 * Production fallback when the request names no workspace: the caller's
 * oldest membership. Tests pass a directory instead of hitting the database.
 */
export async function resolveUploadClientIdFromRequest(
    user: HttpUser | null | undefined,
    supplied: unknown,
    directory?: WorkspaceAccessDirectory,
): Promise<number> {
    if (directory || parsePositiveId(supplied) != null || parsePositiveId(supplied) === undefined) {
        return resolveUploadClientId(user, supplied, directory);
    }
    const real = requireRealUser(user);
    const db = await getDb();
    const { userClients } = schema;
    const rows = await db
        .select({ clientId: userClients.clientId })
        .from(userClients)
        .where(eq(userClients.userId, real.id))
        .orderBy(asc(userClients.joinedAt))
        .limit(1);
    const clientId = rows[0]?.clientId;
    if (!clientId) {
        throw new HttpAccessError(403, "A workspace is required");
    }
    await authorizeWorkspace({ user: real }, clientId, undefined, { type: "mutation" });
    return clientId;
}

export type UploadPath =
    | { kind: "client"; clientId: number; key: string }
    | { kind: "other"; key: string };

export function inspectUploadPath(requestPath: string): UploadPath {
    let decoded = requestPath || "/";
    try {
        decoded = decodeURIComponent(decoded);
    } catch {
        throw new HttpAccessError(403, "Forbidden");
    }
    if (decoded.includes("\0") || decoded.includes("\\") || decoded.split("/").some((part) => part === "..")) {
        throw new HttpAccessError(403, "Forbidden");
    }
    const key = decoded.replace(/^\/+/, "");
    if (!key) throw new HttpAccessError(403, "Forbidden");
    const client = key.match(/^clients\/(\d+)\/(.+)$/);
    if (key.startsWith("clients/")) {
        if (!client || client[2].split("/").some((part) => part === "" || part === ".")) {
            throw new HttpAccessError(403, "Forbidden");
        }
        return { kind: "client", clientId: Number(client[1]), key };
    }
    return { kind: "other", key };
}

export function uploadKeyVariants(key: string): string[] {
    const bare = key.replace(/^\/+/, "");
    return Array.from(new Set([
        bare,
        `/${bare}`,
        `/uploads/${bare}`,
        `uploads/${bare}`,
    ]));
}

export async function lookupReferencedUploadClients(key: string): Promise<number[]> {
    const db = await getDb();
    const variants = uploadKeyVariants(key);
    const ids = new Set<number>();
    const remember = (value: number | null | undefined) => {
        if (value != null && Number.isInteger(value) && value > 0) ids.add(value);
    };

    const files = await db
        .select({ clientId: schema.evidence.clientId })
        .from(schema.evidenceFiles)
        .innerJoin(schema.evidence, eq(schema.evidenceFiles.evidenceId, schema.evidence.id))
        .where(or(
            inArray(schema.evidenceFiles.fileUrl, variants),
            inArray(schema.evidenceFiles.fileKey, variants),
        ));
    files.forEach((row) => remember(row.clientId));

    const located = await db
        .select({ clientId: schema.evidence.clientId })
        .from(schema.evidence)
        .where(inArray(schema.evidence.location, variants));
    located.forEach((row) => remember(row.clientId));

    const intake = await db
        .select({ clientId: schema.intakeItems.clientId })
        .from(schema.intakeItems)
        .where(or(
            inArray(schema.intakeItems.fileUrl, variants),
            inArray(schema.intakeItems.fileKey, variants),
        ));
    intake.forEach((row) => remember(row.clientId));

    const logos = await db
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(inArray(schema.clients.logoUrl, variants));
    logos.forEach((row) => remember(row.id));

    const docs = await db
        .select({ clientId: schema.trustDocuments.clientId })
        .from(schema.trustDocuments)
        .where(inArray(schema.trustDocuments.fileUrl, variants));
    docs.forEach((row) => remember(row.clientId));

    return [...ids];
}

export async function authorizeUploadRead(args: {
    user: HttpUser | null | undefined;
    requestPath: string;
    directory?: WorkspaceAccessDirectory;
    referencedClientIds?: number[];
    lookupReferences?: (key: string) => Promise<number[]>;
}): Promise<{ key: string; clientId: number }> {
    const real = requireRealUser(args.user);
    const inspected = inspectUploadPath(args.requestPath);
    if (inspected.kind === "client") {
        await authorizeWorkspace({ user: real }, inspected.clientId, args.directory);
        return { key: inspected.key, clientId: inspected.clientId };
    }
    const referenced = args.referencedClientIds
        ?? (args.lookupReferences ? await args.lookupReferences(inspected.key) : []);
    if (referenced.length === 0) throw new HttpAccessError(403, "Forbidden");
    for (const clientId of referenced) {
        try {
            await authorizeWorkspace({ user: real }, clientId, args.directory);
        } catch (error) {
            if (error instanceof TRPCError && (error.code === "FORBIDDEN" || error.code === "UNAUTHORIZED")) {
                throw new HttpAccessError(403, "Forbidden");
            }
            throw error;
        }
    }
    return { key: inspected.key, clientId: referenced[0] };
}

type TemplateProbe = {
    isPublic: boolean;
    ownerId: number | null;
    clientId: number | null;
};

export async function authorizeGenerateStream(args: {
    user: HttpUser | null | undefined;
    clientId?: unknown;
    templateId?: unknown;
    directory?: WorkspaceAccessDirectory;
    readTemplate?: (templateId: number) => Promise<TemplateProbe | null>;
}): Promise<{ userId: number; clientId: number | null }> {
    const real = requireRealUser(args.user);
    const clientId = parsePositiveId(args.clientId);
    if (isPublicDemoVisitor(real) || (publicDemoLockEnabled() && typeof clientId === "number" && isDemoTemplateClientId(clientId))) {
        throw new HttpAccessError(403, PUBLIC_DEMO_MODEL_MESSAGE);
    }
    const templateId = parsePositiveId(args.templateId);
    if (clientId === undefined || templateId === undefined) {
        throw new HttpAccessError(400, "Invalid workspace or template");
    }
    if (templateId != null && clientId == null) {
        throw new HttpAccessError(400, "clientId is required for template generation");
    }
    if (clientId != null) {
        await authorizeWorkspace({ user: real }, clientId, args.directory);
    }
    if (templateId != null) {
        if (!args.readTemplate) {
            throw new HttpAccessError(500, "Template lookup is unavailable");
        }
        const template = await args.readTemplate(templateId);
        if (!template) throw new HttpAccessError(404, "Template not found");
        await assertTemplateRowReadable({ user: real }, template as any);
    }
    return { userId: real.id, clientId };
}
