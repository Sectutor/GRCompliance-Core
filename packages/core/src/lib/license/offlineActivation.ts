/**
 * Offline v2 activation.
 *
 * A .lic file is a v2 envelope. verifyLicenseV2 checks it against
 * TRUSTED_LICENSE_KEYS. Production does not read a public key from the
 * environment. LICENSE_V2_TEST_PUBLIC_KEY is merged only when Vitest is
 * running and the edition is not self-hosted. NODE_ENV does not admit it.
 * The verifier also drops grc-test-1 on a self-hosted build, and whenever
 * Vitest is not the process, even if a caller passes that kid in.
 *
 * v1 files are rejected. The license server issues v2 envelopes. The v1
 * parser and its all-zero placeholder key have been removed. No public-key
 * environment override is consulted. No issued v1 file is accepted here.
 *
 * Premium comes only from a verified envelope stored on the activation row.
 * An unsigned licenseType, a plan tier, a revoked row, a refunded row, or a
 * failed verification is Community.
 */

import { decisionForVerifiedUiLanguage } from "../../server/uiLanguageEntitlement";
import { activationTrustedKeys } from "./activationTrust";
import type { PremiumDecision } from "./entitlement";
import {
  type LicenseV2Payload,
  type VerifyLicenseV2Options,
} from "./v2/verify";
import type { LicenseV3Failure, LicenseV3Payload } from "./v3/verify";
import {
  normalizeVerifiedClaims,
  verifyAnyLicense,
  type LicenseAnyResult,
} from "./verifyAny";

export { activationTrustedKeys };

const COMMUNITY: PremiumDecision = { allowed: false, source: "community" };
const BLOCKED_STATUS = new Set(["revoked", "refunded", "suspended", "expired", "canceled", "cancelled"]);
const ENVELOPE_KEYS = ["alg", "kid", "payload", "sig", "v"] as const;

export type OfflineLicenseFailure = "legacy_v1" | "malformed" | LicenseV3Failure;

export type VerifiedLicensePayload = LicenseV2Payload | LicenseV3Payload;

export type OfflineLicenseCheck =
  | {
      ok: true;
      version: 2 | 3;
      status: "ok" | "grace";
      kid: string;
      payload: VerifiedLicensePayload;
      envelope: Record<string, unknown>;
    }
  | { ok: false; code: OfflineLicenseFailure };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function envelopeFromActivation(metadata: unknown): unknown | null {
  if (!isRecord(metadata)) return null;
  if ((metadata.v === 2 || metadata.v === 3) && typeof metadata.payload === "string" && typeof metadata.sig === "string") {
    return metadata;
  }
  const nested = metadata.envelope;
  if (isRecord(nested)) return nested;
  if (typeof nested === "string") {
    try {
      return JSON.parse(nested) as unknown;
    } catch {
      return null;
    }
  }
  return null;
}

function signedEnvelope(document: Record<string, unknown>): Record<string, unknown> | null {
  const envelope: Record<string, unknown> = {};
  for (const key of ENVELOPE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(document, key)) return null;
    envelope[key] = document[key];
  }
  if (Object.keys(document).length !== ENVELOPE_KEYS.length) return null;
  return envelope;
}

export function verifyOfflineLicenseFile(
  fileContent: string,
  options: VerifyLicenseV2Options = {},
): OfflineLicenseCheck {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileContent);
  } catch {
    return { ok: false, code: "malformed" };
  }
  if (!isRecord(parsed)) return { ok: false, code: "malformed" };
  if (parsed.v !== 2 && parsed.v !== 3 && (typeof parsed.licenseKey === "string" || typeof parsed.signature === "string")) {
    return { ok: false, code: "legacy_v1" };
  }
  const envelope = signedEnvelope(parsed);
  if (!envelope) return { ok: false, code: "malformed" };

  const result = verifyAnyLicense(envelope, options);
  if (!result.ok) return { ok: false, code: result.reason };
  return {
    ok: true,
    version: result.version,
    status: result.status,
    kid: result.kid,
    payload: result.payload,
    envelope,
  };
}

/** Professional and Lifetime are both tier premium. core_free maps to "core_free". */
export function storedTierForPayload(payload: VerifiedLicensePayload): string {
  if (payload.tier === "core_free") return "core_free";
  if (payload.features.includes("plan.lifetime")) return "lifetime";
  if (payload.tier === "enterprise") return "enterprise";
  return "professional";
}

export function activationMetadata(check: Extract<OfflineLicenseCheck, { ok: true }>): Record<string, unknown> {
  const normalized = normalizeVerifiedClaims(
    check.version === 2
      ? { ok: true, version: 2, status: check.status, kid: check.kid, payload: check.payload as LicenseV2Payload }
      : { ok: true, version: 3, status: check.status, kid: check.kid, payload: check.payload as LicenseV3Payload }
  );
  return {
    envelope: check.envelope,
    version: check.version,
    kid: check.kid,
    acceptance: check.status,
    mode: check.payload.mode,
    paidThrough: normalized.paidThrough,
    graceDays: check.payload.graceDays,
    tier: check.payload.tier,
    permanent: normalized.permanent,
    multiClient: normalized.multiClient,
    whiteLabel: normalized.whiteLabel,
    trustCenterPublish: normalized.trustCenterPublish,
    supplierOversight: normalized.supplierOversight,
    maxDemoWorkspaces: normalized.maxDemoWorkspaces,
  };
}

/**
 * Same rule as the language check: an active row whose envelope verifies
 * as core_free, premium, or enterprise (v2 or v3). Anything else is Community.
 */
export function decisionFromActivationRow(
  row: { licenseStatus?: string | null; deletedAt?: unknown; metadata?: unknown } | null | undefined,
  options: VerifyLicenseV2Options = {},
): PremiumDecision {
  if (!row || row.deletedAt) return COMMUNITY;
  const status = String(row.licenseStatus || "").toLowerCase();
  if (status !== "active" || BLOCKED_STATUS.has(status)) return COMMUNITY;
  const document = envelopeFromActivation(row.metadata);
  if (!document) return COMMUNITY;
  return decisionForVerifiedUiLanguage(verifyAnyLicense(document, options));
}

export function firstEntitledActivation<T extends { licenseStatus?: string | null; deletedAt?: unknown; metadata?: unknown }>(
  rows: readonly T[],
  options: VerifyLicenseV2Options = {},
): { row: T; result: Extract<LicenseAnyResult, { ok: true }> } | null {
  for (const row of rows) {
    if (decisionFromActivationRow(row, options).allowed) {
      const result = verifyAnyLicense(envelopeFromActivation(row.metadata), options);
      if (result.ok) return { row, result };
    }
  }
  return null;
}
