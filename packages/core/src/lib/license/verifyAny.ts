/**
 * Version-dispatching licence verifier.
 *
 * Reads `v` from a signed licence envelope (raw JSON string or parsed object)
 * and dispatches to `verifyLicenseV2` (`v: 2`) or `verifyLicenseV3` (`v: 3`).
 * Any other version fails closed with `bad_version`.
 */

import {
  LICENSE_V2_VERSION,
  verifyLicenseV2,
  type LicenseV2Acceptance,
  type LicenseV2Payload,
  type VerifyLicenseV2Options,
} from "./v2/verify";
import {
  LICENSE_V3_VERSION,
  verifyLicenseV3,
  type LicenseV3Failure,
  type LicenseV3Payload,
  type LicenseV3SupplierOversight,
  type LicenseV3Tier,
} from "./v3/verify";

const MAX_DOCUMENT_CHARS = 65_536;

export type LicenseAnyResult =
  | { ok: true; version: 2; status: LicenseV2Acceptance; kid: string; payload: LicenseV2Payload }
  | { ok: true; version: 3; status: LicenseV2Acceptance; kid: string; payload: LicenseV3Payload }
  | { ok: false; reason: LicenseV3Failure };

export interface NormalizedLicenseClaims {
  version: 2 | 3;
  tier: LicenseV3Tier;
  permanent: boolean;
  multiClient: boolean;
  whiteLabel: boolean;
  trustCenterPublish: boolean;
  supplierOversight: LicenseV3SupplierOversight;
  maxUsers: number;
  maxWorkspaces: number;
  maxDemoWorkspaces: number;
  validUntil: string | null;
  paidThrough: string | null;
  features: string[];
}

export function verifyAnyLicense(
  input: unknown,
  options: VerifyLicenseV2Options = {}
): LicenseAnyResult {
  let doc: unknown = input;
  if (typeof input === "string") {
    if (input.length === 0 || input.length > MAX_DOCUMENT_CHARS) {
      return { ok: false, reason: "bad_envelope" };
    }
    try {
      doc = JSON.parse(input);
    } catch {
      return { ok: false, reason: "bad_envelope" };
    }
  }

  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    return { ok: false, reason: "bad_envelope" };
  }

  const v = (doc as Record<string, unknown>).v;
  if (typeof v !== "number") {
    return { ok: false, reason: "bad_envelope" };
  }

  if (v === LICENSE_V2_VERSION) {
    const res = verifyLicenseV2(doc, options);
    if (!res.ok) return res;
    return { ok: true, version: 2, status: res.status, kid: res.kid, payload: res.payload };
  }

  if (v === LICENSE_V3_VERSION) {
    const res = verifyLicenseV3(doc, options);
    if (!res.ok) return res;
    return { ok: true, version: 3, status: res.status, kid: res.kid, payload: res.payload };
  }

  return { ok: false, reason: "bad_version" };
}

export function licenseAnyExpect(result: LicenseAnyResult): LicenseV2Acceptance | LicenseV3Failure {
  return result.ok ? result.status : result.reason;
}

/**
 * Normalize verified v2 or v3 payload into a single claim shape for downstream
 * entitlement guards and activation storage.
 *
 * Note: v2 `enterprise` licences do NOT automatically receive `multiClient` or
 * `whiteLabel` — those are explicit v3 capability claims.
 */
export function normalizeVerifiedClaims(
  result: Extract<LicenseAnyResult, { ok: true }>
): NormalizedLicenseClaims {
  if (result.version === 2) {
    return {
      version: 2,
      tier: result.payload.tier,
      permanent: false,
      multiClient: false,
      whiteLabel: false,
      trustCenterPublish: true,
      supplierOversight: "none",
      maxUsers: result.payload.maxUsers,
      maxWorkspaces: result.payload.maxWorkspaces,
      maxDemoWorkspaces: 1,
      validUntil: result.payload.validUntil,
      paidThrough: result.payload.paidThrough,
      features: result.payload.features,
    };
  }

  return {
    version: 3,
    tier: result.payload.tier,
    permanent: result.payload.permanent,
    multiClient: result.payload.multiClient,
    whiteLabel: result.payload.whiteLabel,
    trustCenterPublish: result.payload.trustCenterPublish,
    supplierOversight:
      result.payload.supplierOversight ??
      (result.payload.tier === "enterprise" ? "full" : "limited"),
    maxUsers: result.payload.maxUsers,
    maxWorkspaces: result.payload.maxWorkspaces,
    maxDemoWorkspaces: result.payload.maxDemoWorkspaces,
    validUntil: result.payload.validUntil ?? null,
    paidThrough: result.payload.paidThrough ?? null,
    features: result.payload.features,
  };
}
