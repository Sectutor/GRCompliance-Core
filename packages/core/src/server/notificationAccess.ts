import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import * as db from "../db";
import { users } from "../schema";
import {
    getDefaultWorkspaceDirectory,
    requireWorkspaceEditor,
    type WorkspaceAccessDirectory,
} from "./workspaceAccess";

import { uiText, chromeLocale } from "@/i18n/chromeLocale";
/** Five outbound notification emails per caller per ten minutes. */
export const SEND_EVENT_LIMIT = 5;
export const SEND_EVENT_WINDOW_MS = 10 * 60 * 1000;

/**
 * Cap on distinct in-process buckets. This limiter is a single-process
 * backstop: counts reset when the process restarts and are not shared
 * across instances. Idle keys expire with their window and are dropped.
 */
export const SEND_EVENT_RATE_LIMIT_MAX_KEYS = 1024;

/**
 * Workspace notification events this procedure may trigger.
 * Auth and account templates (password reset, magic link, welcome) are absent.
 */
export const ALLOWED_SEND_EVENTS = ["SECURITY_MFA_CHANGED", "SECURITY_NEW_DEVICE"] as const;

/**
 * Caller-supplied template fields for each allowed event.
 * Platform fields such as appUrl are not in this list.
 */
export const SEND_EVENT_CALLER_FIELDS: Record<(typeof ALLOWED_SEND_EVENTS)[number], readonly string[]> = {
    SECURITY_MFA_CHANGED: ["action"],
    SECURITY_NEW_DEVICE: ["location", "time", "browser"],
};

const SEND_EVENT_FIELD_MAX = 200;

/** Keep only allow-listed scalar fields. Objects, links, and platform keys are dropped. */
export function pickSendEventData(
    event: string,
    data: Record<string, unknown> | undefined,
): Record<string, string> {
    const allowed = SEND_EVENT_CALLER_FIELDS[event as keyof typeof SEND_EVENT_CALLER_FIELDS] ?? [];
    const picked: Record<string, string> = {};
    for (const key of allowed) {
        const value = data?.[key];
        if (typeof value === "string") {
            const trimmed = value.trim();
            if (trimmed) picked[key] = trimmed.slice(0, SEND_EVENT_FIELD_MAX);
        } else if (typeof value === "number" || typeof value === "boolean") {
            picked[key] = String(value).slice(0, SEND_EVENT_FIELD_MAX);
        }
    }
    return picked;
}

/** Allow-listed caller fields first, then platform fields that must win. */
export function sealSendEventTemplateData(
    event: string,
    data: Record<string, unknown> | undefined,
    platform: { appUrl: string },
): Record<string, string> {
    return {
        ...pickSendEventData(event, data),
        appUrl: platform.appUrl,
    };
}

const buckets = new Map<string, number[]>();

export function resetOutboundRateLimits() {
    buckets.clear();
}

export function outboundRateLimitKeyCount() {
    return buckets.size;
}

function pruneExpired(now: number, windowMs: number) {
    for (const [key, stamps] of buckets) {
        const recent = stamps.filter((stamp) => now - stamp < windowMs);
        if (recent.length === 0) buckets.delete(key);
        else if (recent.length !== stamps.length) buckets.set(key, recent);
    }
}

/**
 * In-process limiter. Redis rate limiting fails open when Redis is down,
 * so this bucket is what actually stops a relay. It always runs.
 * Keys expire after `windowMs` and the map stays within
 * SEND_EVENT_RATE_LIMIT_MAX_KEYS active keys.
 */
export function consumeRateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
    pruneExpired(now, windowMs);
    const existing = buckets.get(key);
    if (!existing && buckets.size >= SEND_EVENT_RATE_LIMIT_MAX_KEYS) {
        throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: uiText(chromeLocale(), "tooManyRequestsPleaseTryAgainLater"),
        });
    }
    const recent = (existing ?? []).filter((stamp) => now - stamp < windowMs);
    if (recent.length >= limit) {
        buckets.set(key, recent);
        throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: uiText(chromeLocale(), "tooManyRequestsPleaseTryAgainLater"),
        });
    }
    recent.push(now);
    buckets.set(key, recent);
}

export type RecipientUser = { id: number; role: string | null };

export type RecipientLookup = (email: string) => Promise<RecipientUser[]>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseNotificationRecipients(to: string): string[] {
    const parts = to
        .split(/[,;]+/)
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
    if (parts.length === 0 || parts.length > 5 || parts.some((part) => !EMAIL_RE.test(part))) {
        throw new TRPCError({
            code: "BAD_REQUEST",
            message: uiText(chromeLocale(), "aWorkspaceMemberEmailIsRequired"),
        });
    }
    return [...new Set(parts)];
}

async function defaultRecipientLookup(email: string): Promise<RecipientUser[]> {
    const dbConn = await db.getDb();
    const rows = await dbConn
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`);
    return rows.map((row) => ({ id: row.id, role: row.role ?? null }));
}

function assertAllowedSendEvent(event: string) {
    if (!(ALLOWED_SEND_EVENTS as readonly string[]).includes(event)) {
        throw new TRPCError({
            code: "BAD_REQUEST",
            message: uiText(chromeLocale(), "thisNotificationEventIsNotAllowed"),
        });
    }
}

/**
 * sendEvent may only mail members of the caller's workspace.
 * The caller must be an editor of that workspace. Viewers are refused.
 * A platform-admin address is not a recipient unless that person is a member.
 */
export async function assertSendEventAllowed(args: {
    ctx: { user?: { id: number; role?: string | null; email?: string | null } | null };
    clientId: number;
    to: string;
    event: string;
    directory?: WorkspaceAccessDirectory;
    lookupRecipients?: RecipientLookup;
    now?: number;
}): Promise<{ clientRole: string; recipients: string[] }> {
    const access = await requireWorkspaceEditor(args.ctx, args.clientId, args.directory);
    const userId = args.ctx.user?.id;
    if (!userId) {
        throw new TRPCError({
            code: "UNAUTHORIZED",
            message: uiText(chromeLocale(), "authenticationRequiredForClientAccess"),
        });
    }
    assertAllowedSendEvent(args.event);
    consumeRateLimit(`notifications.sendEvent:user:${userId}`, SEND_EVENT_LIMIT, SEND_EVENT_WINDOW_MS, args.now);
    consumeRateLimit(
        `notifications.sendEvent:workspace:${args.clientId}`,
        SEND_EVENT_LIMIT * 4,
        SEND_EVENT_WINDOW_MS,
        args.now,
    );

    const recipients = parseNotificationRecipients(args.to);
    const lookup = args.lookupRecipients ?? defaultRecipientLookup;
    const directory = args.directory ?? await getDefaultWorkspaceDirectory();
    for (const email of recipients) {
        const matches = await lookup(email);
        let allowed = false;
        for (const user of matches) {
            const membership = await directory.findMembership(user.id, args.clientId);
            if (membership) {
                allowed = true;
                break;
            }
        }
        if (!allowed) {
            throw new TRPCError({
                code: "FORBIDDEN",
                message: uiText(chromeLocale(), "recipientIsNotAMemberOfThisWorkspace"),
            });
        }
    }
    return { clientRole: access.clientRole, recipients };
}
