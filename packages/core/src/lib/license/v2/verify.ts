/**
 * License file format v2 verifier.
 *
 * The envelope is JSON with exactly these keys:
 * `{ "v": 2, "alg": "Ed25519", "kid": "<key id>", "payload": "<base64url>", "sig": "<base64url>" }`
 *
 * `payload` is the base64url encoding of the exact UTF-8 canonical JSON bytes
 * that were signed. The signature covers those bytes, not the base64url text
 * and not the envelope. Whitespace in the envelope is insignificant. A space
 * or a reordered key inside the payload is a different document.
 *
 * Check order, and the reason strings, are the shared contract:
 * bad_envelope, bad_version, bad_alg, unknown_kid, placeholder_key,
 * bad_encoding, bad_signature, bad_payload, non_canonical, clock_rollback,
 * instance_mismatch, too_early, then ok / grace / expired.
 *
 * Production trust is `TRUSTED_LICENSE_KEYS`. The only pinned kid is
 * `grc-prod-2026-10`. This module does not read a public key from the
 * environment and does not consult NODE_ENV. The published test kid
 * `grc-test-1` is accepted only when `testKeysPermitted` is true: Vitest
 * set `VITEST=true` and the edition is not the self-hosted build. A
 * self-hosted image refuses that kid even if a caller passes it in
 * `trustedKeys`. An unknown kid,
 * the all-zero placeholder, a bad signature, a non-canonical payload, a schema
 * failure, a clock more than 24 hours behind the last accepted iat, an
 * instance mismatch, and a document past validUntil plus grace all fail closed.
 *
 * v1 files are not verified. The old parser and its placeholder public key
 * are gone. Activation rejects a v1 document. Offline activation and the
 * language check call this verifier.
 */

import { createPublicKey, verify as ed25519Verify, type KeyObject } from "crypto";
import { isSelfHostedEdition } from "../edition";

export const LICENSE_V2_VERSION = 2 as const;
export const LICENSE_V2_ALG = "Ed25519" as const;
export const LICENSE_V2_DEFAULT_GRACE_DAYS = 14;
export const LICENSE_V2_DAY_MS = 86_400_000;
export const LICENSE_V2_MAX_CLOCK_ROLLBACK_MS = LICENSE_V2_DAY_MS;
/** RFC 8032 §7.1 test 1 kid. Production must not trust it. */
export const LICENSE_V2_TEST_KID = "grc-test-1";

const MAX_DOCUMENT_CHARS = 65_536;
const MAX_SEATS = 100_000;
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
  "maxUsers",
  "maxWorkspaces",
  "mode",
  "nbf",
  "paidThrough",
  "tier",
  "validUntil",
]);

/**
 * The v1 all-zero placeholder. A pin whose raw Ed25519 bytes are all zero,
 * or a pin that is not a usable Ed25519 public key, is not trusted.
 */
export const PLACEHOLDER_ED25519_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
-----END PUBLIC KEY-----`;

/**
 * Production Ed25519 public keys, keyed by `kid`.
 *
 * `grc-prod-2026-10` is the license server's production signing key. The
 * value is that key's SPKI public key. SHA-256 of the SPKI DER is
 * 8b29e0e1a13de0a4f1aadb9bf113060c62c003b29436367fde6452ea94386eb4.
 * SHA-256 of the raw 32-byte key is
 * cda333fb7fcf942041190f95627c99e3788904ed59e33a307aa1fccfb974e6fd.
 * Do not insert `grc-test-1` or any key from `v2/vectors/` here.
 */
export const TRUSTED_LICENSE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  "grc-prod-2026-10": `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEADYLETU0+S1auJ/23hrYVLBL30d8BR789MKf8/aQZn4k=
-----END PUBLIC KEY-----`,
});

export type LicenseV2Tier = "premium" | "enterprise";
export type LicenseV2Mode = "online" | "offline";
export type LicenseV2Acceptance = "ok" | "grace";

export type LicenseV2Failure =
  | "bad_envelope"
  | "bad_version"
  | "bad_alg"
  | "unknown_kid"
  | "placeholder_key"
  | "bad_encoding"
  | "bad_signature"
  | "bad_payload"
  | "non_canonical"
  | "clock_rollback"
  | "instance_mismatch"
  | "too_early"
  | "expired";

export interface LicenseV2Payload {
  lid: string;
  cid: string;
  customer: string;
  tier: LicenseV2Tier;
  features: string[];
  maxUsers: number;
  maxWorkspaces: number;
  paidThrough: string;
  validUntil: string;
  graceDays: number;
  instanceId?: string;
  mode: LicenseV2Mode;
  iat: string;
  nbf: string;
}

export type LicenseV2Result =
  | { ok: true; status: LicenseV2Acceptance; kid: string; payload: LicenseV2Payload }
  | { ok: false; reason: LicenseV2Failure };

export interface VerifyLicenseV2Options {
  /** Defaults to the current time. Tests pass a Date or a `YYYY-MM-DDTHH:mm:ssZ` string. */
  now?: Date | string;
  /**
   * Replaces `TRUSTED_LICENSE_KEYS` for this call. Production callers omit it.
   * Keys are not merged. `grc-test-1` is removed unless `testKeysPermitted`.
   */
  trustedKeys?: Readonly<Record<string, string>>;
  /** This install's instance id. Compared only when the payload is bound. */
  appInstanceId?: string | null;
  /**
   * `iat` of the last lease this install accepted.
   * `now + 24h < lastAcceptedIat` fails closed.
   */
  lastAcceptedIat?: Date | string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;
const KID_RE = /^[A-Za-z0-9._-]{1,64}$/;
const FEATURE_RE = /^[a-z0-9_.:-]{1,64}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

function fail(reason: LicenseV2Failure): LicenseV2Result {
  return { ok: false, reason };
}

/** The contract's `expect` value: `ok`, `grace`, or a failure reason. */
export function licenseV2Expect(result: LicenseV2Result): LicenseV2Acceptance | LicenseV2Failure {
  return result.ok ? result.status : result.reason;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Canonical JSON for this format. Returns null when the value contains a
 * non-integer number, so a signed float cannot compare equal.
 * Key order is UTF-16 code units. Strings use JSON.stringify escaping.
 */
export function canonicalLicenseJson(value: unknown): string | null {
  return encodeCanonical(value);
}

function encodeCanonical(value: unknown): string | null {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isSafeInteger(value)) return null;
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) {
      const encoded = encodeCanonical(item);
      if (encoded === null) return null;
      parts.push(encoded);
    }
    return `[${parts.join(",")}]`;
  }
  if (!isRecord(value)) return null;
  const parts: string[] = [];
  for (const key of Object.keys(value).sort()) {
    const child = value[key];
    if (child === undefined) continue;
    const encoded = encodeCanonical(child);
    if (encoded === null) return null;
    parts.push(`${JSON.stringify(key)}:${encoded}`);
  }
  return `{${parts.join(",")}}`;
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

/**
 * Test keys exist for Vitest. NODE_ENV is not a signal. The self-hosted
 * edition never admits them, including when VITEST is set on a buyer image.
 * `setEditionForTests` is a no-op unless Vitest itself set VITEST.
 */
export function testKeysPermitted(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VITEST === "true" && !isSelfHostedEdition();
}

function trustMap(options: VerifyLicenseV2Options): Readonly<Record<string, string>> {
  const source = options.trustedKeys ?? TRUSTED_LICENSE_KEYS;
  if (testKeysPermitted()) return source;
  if (!Object.prototype.hasOwnProperty.call(source, LICENSE_V2_TEST_KID)) return source;
  const copy: Record<string, string> = {};
  for (const [kid, pem] of Object.entries(source)) {
    if (kid !== LICENSE_V2_TEST_KID) copy[kid] = pem;
  }
  return copy;
}

function parsePayload(parsed: unknown): LicenseV2Payload | null {
  if (!isRecord(parsed)) return null;
  for (const key of Object.keys(parsed)) {
    if (!PAYLOAD_KEYS.has(key)) return null;
  }

  const lid = parsed.lid;
  const cid = parsed.cid;
  const customer = parsed.customer;
  const tier = parsed.tier;
  const features = parsed.features;
  const mode = parsed.mode;
  if (typeof lid !== "string" || !UUID_RE.test(lid)) return null;
  if (typeof cid !== "string" || !UUID_RE.test(cid)) return null;
  if (typeof customer !== "string" || customer.length < 1 || customer.length > 200) return null;
  if (customer.includes("@") || /[\u0000-\u001F\u007F]/.test(customer)) return null;
  if (tier !== "premium" && tier !== "enterprise") return null;
  if (mode !== "online" && mode !== "offline") return null;
  if (!Array.isArray(features) || features.length > 32) return null;

  const featureList: string[] = [];
  for (let i = 0; i < features.length; i += 1) {
    const feature = features[i];
    if (typeof feature !== "string" || !FEATURE_RE.test(feature)) return null;
    if (i > 0 && feature <= featureList[i - 1]) return null;
    featureList.push(feature);
  }

  if (!Number.isSafeInteger(parsed.maxUsers) || (parsed.maxUsers as number) < 1 || (parsed.maxUsers as number) > MAX_SEATS) {
    return null;
  }
  if (
    !Number.isSafeInteger(parsed.maxWorkspaces) ||
    (parsed.maxWorkspaces as number) < 1 ||
    (parsed.maxWorkspaces as number) > MAX_SEATS
  ) {
    return null;
  }

  if (parseTimestamp(parsed.paidThrough) === null || parseTimestamp(parsed.validUntil) === null) return null;
  if (parseTimestamp(parsed.iat) === null || parseTimestamp(parsed.nbf) === null) return null;

  let graceDays = LICENSE_V2_DEFAULT_GRACE_DAYS;
  if (parsed.graceDays !== undefined) {
    if (!Number.isSafeInteger(parsed.graceDays) || (parsed.graceDays as number) < 0 || (parsed.graceDays as number) > MAX_GRACE_DAYS) {
      return null;
    }
    graceDays = parsed.graceDays as number;
  }
  if (!Number.isSafeInteger(graceDays * LICENSE_V2_DAY_MS)) return null;

  const payload: LicenseV2Payload = {
    lid,
    cid,
    customer,
    tier,
    features: featureList,
    maxUsers: parsed.maxUsers as number,
    maxWorkspaces: parsed.maxWorkspaces as number,
    paidThrough: parsed.paidThrough as string,
    validUntil: parsed.validUntil as string,
    graceDays,
    mode,
    iat: parsed.iat as string,
    nbf: parsed.nbf as string,
  };

  if (parsed.instanceId !== undefined) {
    if (typeof parsed.instanceId !== "string" || !UUID_RE.test(parsed.instanceId)) return null;
    payload.instanceId = parsed.instanceId;
  }
  return payload;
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
 * Verify one v2 envelope. `input` is the raw JSON string or an already
 * parsed object. Signature bytes are the decoded payload, compared again
 * after canonical re-encoding.
 */
export function verifyLicenseV2(input: unknown, options: VerifyLicenseV2Options = {}): LicenseV2Result {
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
  if (version !== LICENSE_V2_VERSION) return fail("bad_version");
  if (alg !== LICENSE_V2_ALG) return fail("bad_alg");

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

  const payload = parsePayload(parsed);
  if (!payload) return fail("bad_payload");

  const nowMs = resolveNow(options.now);
  if (nowMs === null) return fail("bad_envelope");

  const previous = options.lastAcceptedIat;
  if (previous !== undefined && previous !== null && previous !== "") {
    const seen = resolveLastAcceptedIat(previous);
    if (seen === null || nowMs + LICENSE_V2_MAX_CLOCK_ROLLBACK_MS < seen) return fail("clock_rollback");
  }

  const appInstanceId = (options.appInstanceId ?? "").trim();
  if (payload.instanceId && appInstanceId && payload.instanceId !== appInstanceId) {
    return fail("instance_mismatch");
  }

  const nbfMs = parseTimestamp(payload.nbf);
  const validUntilMs = parseTimestamp(payload.validUntil);
  if (nbfMs === null || validUntilMs === null) return fail("bad_payload");
  if (nowMs < nbfMs) return fail("too_early");
  if (nowMs <= validUntilMs) {
    return { ok: true, status: "ok", kid: kidValue, payload };
  }
  const graceEnd = validUntilMs + payload.graceDays * LICENSE_V2_DAY_MS;
  if (nowMs <= graceEnd) {
    return { ok: true, status: "grace", kid: kidValue, payload };
  }
  return fail("expired");
}
