/**
 * Workspace entitlement lookup used by requireEntitlement and by HTTP
 * routes that are not tRPC procedures.
 *
 * Hosted premium is a verified v2 lease for this workspace, signed by the
 * licence server (https://license.grcompliance.com unless LICENSE_SERVER_URL
 * is set). A plan label, VITE_ENABLE_PREMIUM, or another workspace's row
 * does not grant premium. INSTANCE_LICENSE_TIER=enterprise and
 * DEMO_INSTANCE=true stay an operator override so the demo can stay on
 * enterprise. Self-hosted ignores those variables and uses the same
 * signature check for the install.
 * Callers must already have authorized membership.
 */

import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../db";
import { clients } from "../schema";
import { licenseActivations } from "../schema/licenses";
import { isSelfHostedEdition } from "../lib/license/edition";
import {
    isInstancePremium,
    type PremiumDecision,
} from "../lib/license/entitlement";
import { activationTrustedKeys } from "../lib/license/activationTrust";
import { installInstanceIdForVerify } from "../lib/license/instanceId";
import { decisionFromActivationRow } from "../lib/license/offlineActivation";
import { resolveSelfHostedInstallDecision } from "./uiLanguageEntitlement";
import { logger } from "../lib/logger";
import { uiText, chromeLocale } from "../i18n/chromeLocale";

const FREE_TIER: PremiumDecision = { allowed: false, source: "community" };

function licenceVerifyOptions() {
    return {
        trustedKeys: activationTrustedKeys(),
        appInstanceId: installInstanceIdForVerify(),
    };
}

/** Verified lease for this workspace only. Missing or invalid stays the free tier. */
export async function hostedWorkspaceLicenseDecision(
    dbConn: { select: (...args: any[]) => any },
    clientId: number,
): Promise<PremiumDecision> {
    const built = dbConn
        .select({
            licenseStatus: licenseActivations.licenseStatus,
            deletedAt: licenseActivations.deletedAt,
            metadata: licenseActivations.metadata,
            clientId: licenseActivations.clientId,
        })
        .from(licenseActivations)
        .where(and(
            eq(licenseActivations.clientId, clientId),
            eq(licenseActivations.licenseStatus, "active"),
            isNull(licenseActivations.deletedAt),
        ));
    const rows = typeof built?.limit === "function" ? await built.limit(32) : await built;
    const list = Array.isArray(rows) ? rows : [];
    const options = licenceVerifyOptions();
    for (const row of list) {
        if (row?.clientId !== clientId) continue;
        const decision = decisionFromActivationRow(row, options);
        if (decision.allowed) return decision;
    }
    return FREE_TIER;
}

/**
 * Returns the decision when the workspace is not entitled so a page guard
 * can redirect without treating a free plan as a failed request.
 * The instance override is checked after the workspace exists, and it does
 * not read the plan row. Every other hosted workspace needs its own lease.
 */
export async function readWorkspacePremiumDecision(clientId: number): Promise<PremiumDecision> {
    if (!Number.isInteger(clientId) || clientId <= 0) {
        throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "clientContextRequiredForPremiumFeatures") });
    }
    try {
        const dbConn = await getDb();
        if (!dbConn) {
            throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "failedToVerifySubscriptionStatus") });
        }
        const [client] = await dbConn.select({ id: clients.id })
            .from(clients)
            .where(eq(clients.id, clientId))
            .limit(1);
        if (!client) {
            throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "clientNotFound") });
        }
        if (!isSelfHostedEdition() && isInstancePremium()) {
            return { allowed: true, source: "instance" };
        }
        if (isSelfHostedEdition()) {
            return resolveSelfHostedInstallDecision();
        }
        return hostedWorkspaceLicenseDecision(dbConn, clientId);
    } catch (err) {
        if (err instanceof TRPCError) throw err;
        logger.error({ message: "[PremiumGuard] Error checking premium access", error: err });
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: uiText(chromeLocale(), "failedToVerifySubscriptionStatus") });
    }
}

/**
 * Same decision as requireEntitlement, for a workspace id the caller already
 * resolved. `clientId` is that workspace (the record owner after
 * bindRecordWorkspace). A client-supplied id on `ctx` is ignored.
 * `feature` names the gate for the caller. The denial is unchanged:
 * A missing or invalid licence is FORBIDDEN (free tier).
 * On the hosted edition, INSTANCE_LICENSE_TIER=enterprise or
 * DEMO_INSTANCE=true still grants access. The self-hosted edition ignores
 * those variables and VITE_ENABLE_PREMIUM.
 */
export async function requireEntitlementForClient(
    ctx: { clientId?: number | null } | null | undefined,
    clientId: number,
    feature = "premium",
): Promise<PremiumDecision> {
    void ctx;
    void feature;
    return assertWorkspaceEntitled(clientId);
}

export async function assertWorkspaceEntitled(clientId: number): Promise<PremiumDecision> {
    const decision = await readWorkspacePremiumDecision(clientId);
    if (!decision.allowed) {
        throw new TRPCError({
            code: decision.source === "community" ? "FORBIDDEN" : "PRECONDITION_FAILED",
            message: uiText(
                chromeLocale(),
                decision.source === "community"
                    ? "premiumFeaturesAreDisabledInThisEnvironment"
                    : "thisFeatureRequiresAProOrEnterpriseSubscription",
            ),
        });
    }
    return decision;
}
