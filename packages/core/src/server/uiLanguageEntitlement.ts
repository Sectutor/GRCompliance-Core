/**
 * Who may use a non-English interface language.
 *
 * Multilingual interface support is a Core Open Source feature in ComplianceOS
 * so community users can adopt and contribute improvements to all shipped
 * languages. `resolveServerUiLanguageDecision` and
 * `resolveCallerUiLanguageDecision` therefore always allow interface languages
 * across Community, Self-Hosted, and Hosted editions.
 *
 * `resolveSelfHostedInstallDecision`, `decisionForVerifiedUiLanguage`, and
 * `resolveVerifiedSelfHostLanguage` remain strictly gated by signed v2
 * activation documents (verified via `verifyLicenseV2` and pinned keys) because
 * they are used by Premium/Enterprise features (SSO, autonomous agents,
 * entitlementGuard, and offline activation).
 */

import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../db";
import type { PremiumDecision } from "../lib/license/entitlement";
import {
    type LicenseV2Result,
    type VerifyLicenseV2Options,
} from "../lib/license/v2/verify";
import { verifyAnyLicense, type LicenseAnyResult } from "../lib/license/verifyAny";
import { activationTrustedKeys } from "../lib/license/activationTrust";
import { installInstanceIdForVerify } from "../lib/license/instanceId";
import { licenseActivations } from "../schema";

const COMMUNITY: PremiumDecision = { allowed: false, source: "community" };
const CORE_OPEN: PremiumDecision = { allowed: true, source: "community" };

export function resolveServerUiLanguageDecision(
    _env: NodeJS.ProcessEnv = process.env,
): PremiumDecision {
    return CORE_OPEN;
}

/** A verified v2/v3 acceptance. core_free, premium, and enterprise unlock the Premium toolkit. */
export function decisionForVerifiedUiLanguage(result: LicenseV2Result | LicenseAnyResult): PremiumDecision {
    if (!result.ok) return COMMUNITY;
    if (
        result.payload.tier === "core_free" ||
        result.payload.tier === "premium" ||
        result.payload.tier === "enterprise"
    ) {
        return { allowed: true, source: "plan" };
    }
    return COMMUNITY;
}

export function resolveVerifiedSelfHostLanguage(
    documents: readonly unknown[],
    options: VerifyLicenseV2Options = {},
): PremiumDecision {
    for (const document of documents) {
        const decision = decisionForVerifiedUiLanguage(verifyAnyLicense(document, options));
        if (decision.allowed) return decision;
    }
    return COMMUNITY;
}

function envelopeFromActivation(metadata: unknown): unknown | null {
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
    const record = metadata as Record<string, unknown>;
    if ((record.v === 2 || record.v === 3) && typeof record.payload === "string" && typeof record.sig === "string") {
        return record;
    }
    const nested = record.envelope;
    if (nested && typeof nested === "object") return nested;
    if (typeof nested === "string") {
        try {
            return JSON.parse(nested) as unknown;
        } catch {
            return null;
        }
    }
    return null;
}

async function loadActivatedLicenseDocuments(): Promise<unknown[]> {
    try {
        const db = await getDb();
        if (!db) return [];
        const rows = await db
            .select({
                metadata: licenseActivations.metadata,
                licenseStatus: licenseActivations.licenseStatus,
                deletedAt: licenseActivations.deletedAt,
            })
            .from(licenseActivations)
            .where(and(
                eq(licenseActivations.licenseStatus, "active"),
                isNull(licenseActivations.deletedAt),
            ));
        const documents: unknown[] = [];
        for (const row of rows) {
            if (row.licenseStatus !== "active" || row.deletedAt) continue;
            const document = envelopeFromActivation(row.metadata);
            if (document) documents.push(document);
        }
        return documents;
    } catch {
        return [];
    }
}

function withActivationTrust(options: VerifyLicenseV2Options): VerifyLicenseV2Options {
    const next: VerifyLicenseV2Options = { ...options };
    if (!next.trustedKeys) {
        const trustedKeys = activationTrustedKeys();
        if (trustedKeys) next.trustedKeys = trustedKeys;
    }
    if (next.appInstanceId === undefined) {
        next.appInstanceId = installInstanceIdForVerify();
    }
    return next;
}

/** Self-hosted premium is a verified activation for this install, not a plan row. */
export async function resolveSelfHostedInstallDecision(
    licenseVerify: VerifyLicenseV2Options = {},
): Promise<PremiumDecision> {
    const documents = await loadActivatedLicenseDocuments();
    return resolveVerifiedSelfHostLanguage(documents, withActivationTrust(licenseVerify));
}

export async function resolveCallerUiLanguageDecision(
    _userId: unknown,
    _licenseVerify: VerifyLicenseV2Options = {},
): Promise<PremiumDecision> {
    return CORE_OPEN;
}
