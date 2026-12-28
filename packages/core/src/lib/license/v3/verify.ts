/**
 * License file format v3 verifier.
 *
 * Additive successor to v2 (`../v2/verify.ts`). Keeps the exact same Ed25519
 * envelope, canonical JSON signing contract, pinned production key map, and
 * fail-closed check order, while adding explicit capability claims for:
 * - `core_free` permanent (non-expiring) single-client licences
 * - `enterprise` (MSSP) multi-client / white-label licences
 *
 * Production trust is shared with `TRUSTED_LICENSE_KEYS` in `v2/verify.ts`.
 * No production private key ever lives in this repository.
 */

import { createPublicKey, verify as ed25519Verify, type KeyObject } from "crypto";
import {
  canonicalLicenseJson,
  LICENSE_V2_ALG,
  LICENSE_V2_DAY_MS,
  LICENSE_V2_DEFAULT_GRACE_DAYS,
  LICENSE_V2_MAX_CLOCK_ROLLBACK_MS,
  LICENSE_V2_TEST_KID,
  TRUSTED_LICENSE_KEYS,
  testKeysPermitted,
  type LicenseV2Acceptance,
  type LicenseV2Failure,
  type LicenseV2Mode,
  type VerifyLicenseV2Options,
} from "../v2/verify";

export const LICENSE_V3_VERSION = 3 as const;
export const LICENSE_V3_ALG = LICENSE_V2_ALG;
export const LICENSE_V3_DEFAULT_GRACE_DAYS = LICENSE_V2_DEFAULT_GRACE_DAYS;
export const LICENSE_V3_DAY_MS = LICENSE_V2_DAY_MS;
export const LICENSE_V3_MAX_CLOCK_ROLLBACK_MS = LICENSE_V2_MAX_CLOCK_ROLLBACK_MS;
export const LICENSE_V3_TEST_KID = LICENSE_V2_TEST_KID;

const MAX_DOCUMENT_CHARS = 65_536;
const MAX_SEATS = 100_000;
const MAX_DEMO_WORKSPACES = 10;
const MAX_GRACE_DAYS = 366_000;
const ENVELOPE_KEYS = ["alg", "kid", "payload", "sig", "v"] as const;

const PAYLOAD_KEYS = new Set([
  "cid",
  "customer",
  "features",
  "graceDays",
  "iat",
  "instanceId",
  "lid",
  "maxDemoWorkspaces",
  "maxUsers",
  "maxWorkspaces",
  "mode",
  "multiClient",
  "nbf",
  "paidThrough",
  "permanent",
  "supplierOversight",
  "tier",
  "trustCenterPublish",
  "validUntil",
  "whiteLabel",
]);

export type LicenseV3Tier = "core_free" | "premium" | "enterprise";
export type LicenseV3Mode = LicenseV2Mode;
export type LicenseV3Acceptance = LicenseV2Acceptance;
export type LicenseV3SupplierOversight = "none" | "limited" | "full";

export type LicenseV3Failure =
  | LicenseV2Failure
  | "permanent_not_allowed"
  | "claim_not_allowed_for_tier";

export interface LicenseV3Payload {
  lid: string;
  cid: string;
  customer: string;
  tier: LicenseV3Tier;
  permanent: boolean;
  features: string[];
  maxUsers: number;
  maxWorkspaces: number;
  maxDemoWorkspaces: number;
  whiteLabel: boolean;
  multiClient: boolean;
  trustCenterPublish: boolean;
  supplierOversight?: LicenseV3SupplierOversight;
  paidThrough?: string;
  validUntil?: string;
  graceDays: number;
  instanceId?: string;
  mode: LicenseV3Mode;
  iat: string;
  nbf: string;
}

export type LicenseV3Result =
  | { ok: true; status: LicenseV3Acceptance; kid: string; payload: LicenseV3Payload }
  | { ok: false; reason: LicenseV3Failure };

export type VerifyLicenseV3Options = VerifyLicenseV2Options;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;
const KID_RE = /^[A-Za-z0-9._-]{1,64}$/;
const FEATURE_RE = /^[a-z0-9_.:-]{1,64}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const SUPPLIER_OVERSIGHT_VALUES = new Set<LicenseV3SupplierOversight>(["none", "limited", "full"]);

function fail(reason: LicenseV3Failure): LicenseV3Result {
  return { ok: false, reason };
}

export function licenseV3Expect(result: LicenseV3Result): LicenseV3Acceptance | LicenseV3Failure {
  return result.ok ? result.status : result.reason;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeUtf8(bytes: Buffer): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function decodeBase64Url(value: string): Buffer | null {
  if (value.length === 0 || value.length > MAX_DOCUMENT_CHARS) return null;
  if (!BASE64URL_RE.test(value)) return null;
  const bytes = Buffer.from(value, "base64url");
  if (bytes.length === 0) return null;
  if (bytes.toString("base64url") !== value) return null;
  return bytes;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = TIMESTAMP_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    return null;
  }
  return ms;
}

function resolveNow(now: Date | string | undefined): number | null {
  if (now === undefined) {
    const ms = Date.now();
    return Number.isFinite(ms) ? ms : null;
  }
  if (now instanceof Date) {
    const ms = now.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof now === "string") return parseTimestamp(now);
  return null;
}

function resolveLastAcceptedIat(value: Date | string): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return parseTimestamp(value);
}

function rawEd25519Key(key: KeyObject): Buffer | null {
  try {
    const der = key.export({ type: "spki", format: "der" });
    if (der.length !== 44) return null;
    return der.subarray(12);
  } catch {
    return null;
  }
}

function loadPinnedKey(pem: string): KeyObject | "placeholder" {
  let key: KeyObject;
  try {
    key = createPublicKey(pem);
  } catch {
    return "placeholder";
  }
  if (key.asymmetricKeyType !== "ed25519") return "placeholder";
  const raw = rawEd25519Key(key);
  if (!raw || raw.length !== 32) return "placeholder";
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] !== 0) return key;
  }
  return "placeholder";
}

function trustMap(options: VerifyLicenseV3Options): Readonly<Record<string, string>> {
  const source = options.trustedKeys ?? TRUSTED_LICENSE_KEYS;
  if (testKeysPermitted()) return source;
  if (!Object.prototype.hasOwnProperty.call(source, LICENSE_V3_TEST_KID)) return source;
  const copy: Record<string, string> = {};
  for (const [kid, pem] of Object.entries(source)) {
    if (kid !== LICENSE_V3_TEST_KID) copy[kid] = pem;
  }
  return copy;
}

type ParsePayloadOutcome =
  | { ok: true; payload: LicenseV3Payload }
  | { ok: false; reason: "bad_payload" | "permanent_not_allowed" | "claim_not_allowed_for_tier" };

function parsePayload(parsed: unknown): ParsePayloadOutcome {
  if (!isRecord(parsed)) return { ok: false, reason: "bad_payload" };
  for (const key of Object.keys(parsed)) {
    if (!PAYLOAD_KEYS.has(key)) return { ok: false, reason: "bad_payload" };
  }

  const lid = parsed.lid;
  const cid = parsed.cid;
  const customer = parsed.customer;
  const tier = parsed.tier;
  const features = parsed.features;
  const mode = parsed.mode;

  if (typeof lid !== "string" || !UUID_RE.test(lid)) return { ok: false, reason: "bad_payload" };
  if (typeof cid !== "string" || !UUID_RE.test(cid)) return { ok: false, reason: "bad_payload" };
  if (typeof customer !== "string" || customer.length < 1 || customer.length > 200) {
    return { ok: false, reason: "bad_payload" };
  }
  if (customer.includes("@") || /[\u0000-\u001F\u007F]/.test(customer)) {
    return { ok: false, reason: "bad_payload" };
  }
  if (tier !== "core_free" && tier !== "premium" && tier !== "enterprise") {
    return { ok: false, reason: "bad_payload" };
  }
  if (mode !== "online" && mode !== "offline") return { ok: false, reason: "bad_payload" };
  if (!Array.isArray(features) || features.length > 32) return { ok: false, reason: "bad_payload" };

  const featureList: string[] = [];
  for (let i = 0; i < features.length; i += 1) {
    const feature = features[i];
    if (typeof feature !== "string" || !FEATURE_RE.test(feature)) {
      return { ok: false, reason: "bad_payload" };
    }
    if (i > 0 && feature <= featureList[i - 1]) return { ok: false, reason: "bad_payload" };
    featureList.push(feature);
  }

  if (
    !Number.isSafeInteger(parsed.maxUsers) ||
    (parsed.maxUsers as number) < 1 ||
    (parsed.maxUsers as number) > MAX_SEATS
  ) {
    return { ok: false, reason: "bad_payload" };
  }
  if (
    !Number.isSafeInteger(parsed.maxWorkspaces) ||
    (parsed.maxWorkspaces as number) < 1 ||
    (parsed.maxWorkspaces as number) > MAX_SEATS
  ) {
    return { ok: false, reason: "bad_payload" };
  }

  let permanent = false;
  if (parsed.permanent !== undefined) {
    if (typeof parsed.permanent !== "boolean") return { ok: false, reason: "bad_payload" };
    permanent = parsed.permanent;
  }

  let maxDemoWorkspaces = 1;
  if (parsed.maxDemoWorkspaces !== undefined) {
    if (
      !Number.isSafeInteger(parsed.maxDemoWorkspaces) ||
      (parsed.maxDemoWorkspaces as number) < 0 ||
      (parsed.maxDemoWorkspaces as number) > MAX_DEMO_WORKSPACES
    ) {
      return { ok: false, reason: "bad_payload" };
    }
    maxDemoWorkspaces = parsed.maxDemoWorkspaces as number;
  }

  let whiteLabel = false;
  if (parsed.whiteLabel !== undefined) {
    if (typeof parsed.whiteLabel !== "boolean") return { ok: false, reason: "bad_payload" };
    whiteLabel = parsed.whiteLabel;
  }

  let multiClient = false;
  if (parsed.multiClient !== undefined) {
    if (typeof parsed.multiClient !== "boolean") return { ok: false, reason: "bad_payload" };
    multiClient = parsed.multiClient;
  }

  let trustCenterPublish = true;
  if (parsed.trustCenterPublish !== undefined) {
    if (typeof parsed.trustCenterPublish !== "boolean") return { ok: false, reason: "bad_payload" };
    trustCenterPublish = parsed.trustCenterPublish;
  }

  let supplierOversight: LicenseV3SupplierOversight | undefined;
  if (parsed.supplierOversight !== undefined) {
    if (
      typeof parsed.supplierOversight !== "string" ||
      !SUPPLIER_OVERSIGHT_VALUES.has(parsed.supplierOversight as LicenseV3SupplierOversight)
    ) {
      return { ok: false, reason: "bad_payload" };
    }
    supplierOversight = parsed.supplierOversight as LicenseV3SupplierOversight;
  }

  if (parseTimestamp(parsed.iat) === null || parseTimestamp(parsed.nbf) === null) {
    return { ok: false, reason: "bad_payload" };
  }

  let paidThrough: string | undefined;
  if (parsed.paidThrough !== undefined) {
    if (parseTimestamp(parsed.paidThrough) === null) return { ok: false, reason: "bad_payload" };
    paidThrough = parsed.paidThrough as string;
  } else if (!permanent) {
    return { ok: false, reason: "bad_payload" };
  }

  let validUntil: string | undefined;
  if (parsed.validUntil !== undefined) {
    if (parseTimestamp(parsed.validUntil) === null) return { ok: false, reason: "bad_payload" };
    validUntil = parsed.validUntil as string;
  } else if (!permanent) {
    return { ok: false, reason: "bad_payload" };
  }

  let graceDays = LICENSE_V3_DEFAULT_GRACE_DAYS;
  if (parsed.graceDays !== undefined) {
    if (
      !Number.isSafeInteger(parsed.graceDays) ||
      (parsed.graceDays as number) < 0 ||
      (parsed.graceDays as number) > MAX_GRACE_DAYS
    ) {
      return { ok: false, reason: "bad_payload" };
    }
    graceDays = parsed.graceDays as number;
  }
  if (!Number.isSafeInteger(graceDays * LICENSE_V3_DAY_MS)) {
    return { ok: false, reason: "bad_payload" };
  }

  let instanceId: string | undefined;
  if (parsed.instanceId !== undefined) {
    if (typeof parsed.instanceId !== "string" || !UUID_RE.test(parsed.instanceId)) {
      return { ok: false, reason: "bad_payload" };
    }
    instanceId = parsed.instanceId;
  }

  // Tier & claim invariants (fail closed)
  if (permanent && tier !== "core_free") {
    return { ok: false, reason: "permanent_not_allowed" };
  }
  if ((whiteLabel || multiClient) && tier !== "enterprise") {
    return { ok: false, reason: "claim_not_allowed_for_tier" };
  }
  if (tier === "core_free" && (parsed.maxWorkspaces as number) !== 1) {
    return { ok: false, reason: "claim_not_allowed_for_tier" };
  }

  const payload: LicenseV3Payload = {
    lid,
    cid,
    customer,
    tier,
    permanent,
    features: featureList,
    maxUsers: parsed.maxUsers as number,
    maxWorkspaces: parsed.maxWorkspaces as number,
    maxDemoWorkspaces,
    whiteLabel,
    multiClient,
    trustCenterPublish,
    graceDays,
    mode,
    iat: parsed.iat as string,
    nbf: parsed.nbf as string,
  };

  if (supplierOversight !== undefined) payload.supplierOversight = supplierOversight;
  if (paidThrough !== undefined) payload.paidThrough = paidThrough;
  if (validUntil !== undefined) payload.validUntil = validUntil;
  if (instanceId !== undefined) payload.instanceId = instanceId;

  return { ok: true, payload };
}

function readEnvelope(input: unknown): Record<string, unknown> | null {
  let document: unknown = input;
  if (typeof input === "string") {
    if (input.length === 0 || input.length > MAX_DOCUMENT_CHARS) return null;
    try {
      document = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!isRecord(document)) return null;
  const keys = Object.keys(document);
  if (keys.length !== ENVELOPE_KEYS.length) return null;
  for (const key of ENVELOPE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(document, key)) return null;
  }
  return document;
}

/**
 * Verify one v3 licence envelope. Fails closed on any unknown key, invalid
 * signature, non-canonical JSON, disallowed tier/claim combination, clock
 * rollback, instance mismatch, or expired validity window.
 */
export function verifyLicenseV3(input: unknown, options: VerifyLicenseV3Options = {}): LicenseV3Result {
  const document = readEnvelope(input);
  if (!document) return fail("bad_envelope");

  const version = document.v;
  const alg = document.alg;
  const kidValue = document.kid;
  const payloadField = document.payload;
  const sigField = document.sig;
  if (
    typeof version !== "number" ||
    typeof alg !== "string" ||
    typeof kidValue !== "string" ||
    typeof payloadField !== "string" ||
    typeof sigField !== "string"
  ) {
    return fail("bad_envelope");
  }
  if (!KID_RE.test(kidValue)) return fail("bad_envelope");
  if (version !== LICENSE_V3_VERSION) return fail("bad_version");
  if (alg !== LICENSE_V3_ALG) return fail("bad_alg");

  const trusted = trustMap(options);
  if (!Object.prototype.hasOwnProperty.call(trusted, kidValue)) return fail("unknown_kid");
  const pem = trusted[kidValue];
  if (typeof pem !== "string") return fail("placeholder_key");
  const key = loadPinnedKey(pem);
  if (key === "placeholder") return fail("placeholder_key");

  const payloadBytes = decodeBase64Url(payloadField);
  const signature = decodeBase64Url(sigField);
  if (!payloadBytes || !signature) return fail("bad_encoding");

  let signatureOk = false;
  try {
    signatureOk = signature.length === 64 && ed25519Verify(null, payloadBytes, key, signature);
  } catch {
    signatureOk = false;
  }
  if (!signatureOk) return fail("bad_signature");

  const text = decodeUtf8(payloadBytes);
  if (text === null) return fail("bad_payload");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("bad_payload");
  }

  const canonical = canonicalLicenseJson(parsed);
  if (canonical === null) return fail("non_canonical");
  const canonicalBytes = Buffer.from(canonical, "utf8");
  if (canonicalBytes.length !== payloadBytes.length || !canonicalBytes.equals(payloadBytes)) {
    return fail("non_canonical");
  }

  const parsedOutcome = parsePayload(parsed);
  if (!parsedOutcome.ok) return fail(parsedOutcome.reason);
  const { payload } = parsedOutcome;

  const nowMs = resolveNow(options.now);
  if (nowMs === null) return fail("bad_envelope");

  const previous = options.lastAcceptedIat;
  if (previous !== undefined && previous !== null && previous !== "") {
    const seen = resolveLastAcceptedIat(previous);
    if (seen === null || nowMs + LICENSE_V3_MAX_CLOCK_ROLLBACK_MS < seen) {
      return fail("clock_rollback");
    }
  }

  const appInstanceId = (options.appInstanceId ?? "").trim();
  if (payload.instanceId && appInstanceId && payload.instanceId !== appInstanceId) {
    return fail("instance_mismatch");
  }

  const nbfMs = parseTimestamp(payload.nbf);
  if (nbfMs === null) return fail("bad_payload");
  if (nowMs < nbfMs) return fail("too_early");

  // Permanent licences never expire
  if (payload.permanent) {
    return { ok: true, status: "ok", kid: kidValue, payload };
  }

  const validUntilMs = parseTimestamp(payload.validUntil);
  if (validUntilMs === null) return fail("bad_payload");
  if (nowMs <= validUntilMs) {
    return { ok: true, status: "ok", kid: kidValue, payload };
  }
  const graceEnd = validUntilMs + payload.graceDays * LICENSE_V3_DAY_MS;
  if (nowMs <= graceEnd) {
    return { ok: true, status: "grace", kid: kidValue, payload };
  }
  return fail("expired");
}
