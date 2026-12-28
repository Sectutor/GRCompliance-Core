/**
 * Ed25519 Cryptographic Signing, JWKS, did:web, and W3C Verifiable Credentials
 *
 * Replaces unsigned SHA-256 digests with asymmetric Ed25519 (EdDSA) signatures
 * and HMAC-SHA256 signed, expiring invite tokens so self-hosted GRCompliance
 * instances can cryptographically verify each other's Supplier Passports,
 * Board Liability Dossiers, and CI/CD Compliance Attestations.
 */

import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { assertPublicWebhookTarget } from "../webhooks/ssrfGuard";

export interface Ed25519PublicJwk {
  kty: "OKP";
  crv: "Ed25519";
  x: string;
  kid: string;
  use: "sig";
  alg: "EdDSA";
}

export interface JwksDocument {
  keys: Ed25519PublicJwk[];
}

export interface VerifiableCredentialEnvelope<T = Record<string, unknown>> {
  "@context": string[];
  type: string[];
  id: string;
  issuer: string;
  issuanceDate: string;
  expirationDate?: string;
  credentialSubject: T;
  proof: {
    type: "Ed25519Signature2020";
    created: string;
    proofPurpose: "assertionMethod";
    verificationMethod: string;
    jws: string;
    kid: string;
  };
}

export interface VerifyResult<T = Record<string, unknown>> {
  valid: boolean;
  reason?: string;
  kid?: string;
  issuer?: string;
  issuedAt?: string;
  expiresAt?: string;
  payload?: T;
  federated?: boolean;
}

interface StoredKeyMaterial {
  kid: string;
  privateKeyPem: string;
  publicKeyPem: string;
  createdAt: string;
}

let cachedKeys: {
  kid: string;
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicJwk: Ed25519PublicJwk;
} | null = null;

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

function computeKeyId(publicKey: crypto.KeyObject): string {
  const spki = publicKey.export({ type: "spki", format: "der" });
  const digest = crypto.createHash("sha256").update(spki).digest();
  return `grc-ed25519-${base64UrlEncode(digest.subarray(0, 12))}`;
}

function toPublicJwk(publicKey: crypto.KeyObject, kid: string): Ed25519PublicJwk {
  const raw = publicKey.export({ format: "jwk" }) as { kty: string; crv: string; x: string };
  return {
    kty: "OKP",
    crv: "Ed25519",
    x: raw.x,
    kid,
    use: "sig",
    alg: "EdDSA",
  };
}

function getKeyStoragePath(): string {
  const custom = process.env.GRCOMPLIANCE_SIGNING_KEY_PATH;
  if (custom) return path.resolve(custom);
  return path.resolve(process.cwd(), "storage", "signing-keys", "ed25519.json");
}

function loadOrCreateSigningKeys() {
  if (cachedKeys) return cachedKeys;

  // 1. Environment variable override (recommended for multi-replica / k8s)
  const envPem = process.env.GRCOMPLIANCE_SIGNING_PRIVATE_KEY_PEM;
  if (envPem && envPem.includes("BEGIN PRIVATE KEY")) {
    const privateKey = crypto.createPrivateKey(envPem.replace(/\\n/g, "\n"));
    const publicKey = crypto.createPublicKey(privateKey);
    const kid = computeKeyId(publicKey);
    cachedKeys = { kid, privateKey, publicKey, publicJwk: toPublicJwk(publicKey, kid) };
    return cachedKeys;
  }

  // 2. Persistent key file on disk (skipped in unit test mode unless explicitly configured)
  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  const keyPath = getKeyStoragePath();

  if (!isTest || process.env.GRCOMPLIANCE_SIGNING_KEY_PATH) {
    try {
      if (fs.existsSync(keyPath)) {
        const stored = JSON.parse(fs.readFileSync(keyPath, "utf8")) as StoredKeyMaterial;
        const privateKey = crypto.createPrivateKey(stored.privateKeyPem);
        const publicKey = crypto.createPublicKey(privateKey);
        const kid = stored.kid || computeKeyId(publicKey);
        cachedKeys = { kid, privateKey, publicKey, publicJwk: toPublicJwk(publicKey, kid) };
        return cachedKeys;
      }
    } catch (err) {
      console.warn("[Ed25519Signer] Could not read persisted signing key, regenerating:", err);
    }
  }

  // 3. Generate a fresh Ed25519 keypair
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const kid = computeKeyId(publicKey);
  cachedKeys = { kid, privateKey, publicKey, publicJwk: toPublicJwk(publicKey, kid) };

  if (!isTest || process.env.GRCOMPLIANCE_SIGNING_KEY_PATH) {
    try {
      fs.mkdirSync(path.dirname(keyPath), { recursive: true });
      const material: StoredKeyMaterial = {
        kid,
        privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
        publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
        createdAt: new Date().toISOString(),
      };
      fs.writeFileSync(keyPath, JSON.stringify(material, null, 2), { mode: 0o600 });
    } catch (err) {
      console.warn("[Ed25519Signer] Could not persist signing key to disk (using ephemeral key):", err);
    }
  }

  return cachedKeys;
}

/** Reset in-memory key cache (intended for unit tests). */
export function _resetSigningKeyCacheForTests(): void {
  cachedKeys = null;
}

export function getInstanceKeyId(): string {
  return loadOrCreateSigningKeys().kid;
}

export function getPublicJwk(): Ed25519PublicJwk {
  return loadOrCreateSigningKeys().publicJwk;
}

export function getJwksDocument(): JwksDocument {
  return { keys: [getPublicJwk()] };
}

export function getDidWebId(origin: string): string {
  try {
    const u = new URL(origin);
    const hostPort = u.port ? `${u.hostname}%3A${u.port}` : u.hostname;
    return `did:web:${hostPort}`;
  } catch {
    return "did:web:localhost";
  }
}

export function getDidWebDocument(origin: string) {
  const did = getDidWebId(origin);
  const jwk = getPublicJwk();
  const verificationMethodId = `${did}#${jwk.kid}`;
  return {
    "@context": [
      "https://www.w3.org/ns/did/v1",
      "https://w3id.org/security/suites/jws-2020/v1",
    ],
    id: did,
    verificationMethod: [
      {
        id: verificationMethodId,
        type: "JsonWebKey2020",
        controller: did,
        publicKeyJwk: jwk,
      },
    ],
    assertionMethod: [verificationMethodId],
    authentication: [verificationMethodId],
  };
}

/**
 * Sign any JSON payload as a compact EdDSA (Ed25519) JWS.
 */
export function signPayloadJws<T extends Record<string, unknown>>(
  payload: T,
  options?: {
    issuerOrigin?: string;
    typ?: string;
    expiresInSeconds?: number;
  },
): string {
  const { kid, privateKey } = loadOrCreateSigningKeys();
  const nowSec = Math.floor(Date.now() / 1000);
  const header = {
    alg: "EdDSA",
    typ: options?.typ ?? "JWT",
    kid,
  };

  const claims: Record<string, unknown> = {
    ...payload,
    iat: nowSec,
  };
  if (options?.issuerOrigin) {
    claims.iss = options.issuerOrigin.replace(/\/+$/, "");
  }
  if (options?.expiresInSeconds && options.expiresInSeconds > 0) {
    claims.exp = nowSec + options.expiresInSeconds;
  }

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.sign(null, Buffer.from(signingInput, "utf8"), privateKey);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

/**
 * Wrap a compliance artifact (Supplier Passport, Board Dossier, CI Attestation)
 * in a W3C Verifiable Credential with an Ed25519 JWS proof.
 */
export function signVerifiableCredential<T extends Record<string, unknown>>(
  subject: T,
  options: {
    credentialId: string;
    credentialType: string;
    issuerOrigin: string;
    expiresInDays?: number;
  },
): VerifiableCredentialEnvelope<T> {
  const now = new Date();
  const issuanceDate = now.toISOString();
  const expiresInSeconds = options.expiresInDays ? options.expiresInDays * 86400 : 365 * 86400;
  const expirationDate = new Date(now.getTime() + expiresInSeconds * 1000).toISOString();
  const did = getDidWebId(options.issuerOrigin);
  const kid = getInstanceKeyId();

  const jws = signPayloadJws(
    {
      vcType: options.credentialType,
      credentialId: options.credentialId,
      credentialSubject: subject,
    },
    {
      issuerOrigin: options.issuerOrigin,
      typ: "vc+ld+json",
      expiresInSeconds,
    },
  );

  return {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://w3id.org/security/suites/ed25519-2020/v1",
    ],
    type: ["VerifiableCredential", options.credentialType],
    id: options.credentialId,
    issuer: did,
    issuanceDate,
    expirationDate,
    credentialSubject: subject,
    proof: {
      type: "Ed25519Signature2020",
      created: issuanceDate,
      proofPurpose: "assertionMethod",
      verificationMethod: `${did}#${kid}`,
      jws,
      kid,
    },
  };
}

/**
 * Verify a compact EdDSA JWS against either the local instance key or a supplied JWK.
 */
export function verifySignedJws<T = Record<string, unknown>>(
  jws: string,
  externalPublicJwk?: Ed25519PublicJwk,
): VerifyResult<T> {
  const parts = jws.trim().split(".");
  if (parts.length !== 3) {
    return { valid: false, reason: "malformed_jws" };
  }

  try {
    const [encodedHeader, encodedPayload, encodedSig] = parts;
    const header = JSON.parse(base64UrlDecode(encodedHeader).toString("utf8")) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "EdDSA") {
      return { valid: false, reason: "unsupported_algorithm" };
    }

    const payload = JSON.parse(base64UrlDecode(encodedPayload).toString("utf8")) as Record<
      string,
      unknown
    >;
    const sigBuf = base64UrlDecode(encodedSig);
    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8");

    let publicKey: crypto.KeyObject;
    if (externalPublicJwk) {
      publicKey = crypto.createPublicKey({ key: externalPublicJwk as any, format: "jwk" });
    } else {
      const local = loadOrCreateSigningKeys();
      if (header.kid && header.kid !== local.kid) {
        return { valid: false, reason: "unknown_key_id", kid: header.kid };
      }
      publicKey = local.publicKey;
    }

    const ok = crypto.verify(null, signingInput, publicKey, sigBuf);
    if (!ok) {
      return { valid: false, reason: "invalid_signature", kid: header.kid };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === "number" && payload.exp < nowSec) {
      return {
        valid: false,
        reason: "expired",
        kid: header.kid,
        issuer: typeof payload.iss === "string" ? payload.iss : undefined,
        expiresAt: new Date(payload.exp * 1000).toISOString(),
      };
    }

    return {
      valid: true,
      kid: header.kid,
      issuer: typeof payload.iss === "string" ? payload.iss : undefined,
      issuedAt: typeof payload.iat === "number" ? new Date(payload.iat * 1000).toISOString() : undefined,
      expiresAt: typeof payload.exp === "number" ? new Date(payload.exp * 1000).toISOString() : undefined,
      payload: payload as T,
      federated: Boolean(externalPublicJwk),
    };
  } catch {
    return { valid: false, reason: "parse_error" };
  }
}

/**
 * Verify either a raw compact JWS or a W3C VerifiableCredentialEnvelope.
 * If the signing key does not match the local instance and `allowRemoteFederation`
 * is true, fetches `${iss}/.well-known/jwks.json` (guarded against SSRF) to verify
 * cross-instance federated artifacts.
 */
export async function verifyArtifactOrFederated(
  input: string | VerifiableCredentialEnvelope,
  options?: { allowRemoteFederation?: boolean; fetchImpl?: typeof fetch },
): Promise<VerifyResult> {
  let jws: string;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed) as Partial<VerifiableCredentialEnvelope>;
        if (!parsed.proof?.jws) {
          return { valid: false, reason: "missing_proof_jws" };
        }
        jws = parsed.proof.jws;
      } catch {
        return { valid: false, reason: "invalid_json" };
      }
    } else {
      jws = trimmed;
    }
  } else {
    if (!input?.proof?.jws) {
      return { valid: false, reason: "missing_proof_jws" };
    }
    jws = input.proof.jws;
  }

  // First try local verification
  const localResult = verifySignedJws(jws);
  if (localResult.valid || localResult.reason !== "unknown_key_id") {
    return localResult;
  }

  if (!options?.allowRemoteFederation) {
    return localResult;
  }

  // Federated verification via issuer's /.well-known/jwks.json
  try {
    const parts = jws.split(".");
    const header = JSON.parse(base64UrlDecode(parts[0]).toString("utf8")) as { kid?: string };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString("utf8")) as { iss?: string };
    if (!payload.iss || !/^https?:\/\//i.test(payload.iss)) {
      return { valid: false, reason: "missing_federated_issuer" };
    }

    const jwksUrl = `${payload.iss.replace(/\/+$/, "")}/.well-known/jwks.json`;
    await assertPublicWebhookTarget(jwksUrl);

    const doFetch = options.fetchImpl ?? fetch;
    const res = await doFetch(jwksUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { valid: false, reason: `federated_jwks_http_${res.status}` };
    }

    const jwks = (await res.json()) as Partial<JwksDocument>;
    const matched = (jwks.keys ?? []).find(
      (k) => k.kty === "OKP" && k.crv === "Ed25519" && (!header.kid || k.kid === header.kid),
    );
    if (!matched) {
      return { valid: false, reason: "federated_key_not_found", kid: header.kid };
    }

    return verifySignedJws(jws, matched);
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? `federation_error:${err.message}` : "federation_error",
    };
  }
}

// ── HMAC-SHA256 Signed Invite Tokens (with expiry + nonce) ───────────────────

function getInviteHmacSecret(): Buffer {
  const envSecret =
    process.env.SUPPLIER_INVITE_SECRET ||
    process.env.JWT_SECRET ||
    process.env.COLLECTOR_CREDENTIALS_KEY;
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash("sha256").update(envSecret).digest();
  }
  // Derive deterministically from the instance Ed25519 private key DER
  const { privateKey } = loadOrCreateSigningKeys();
  const der = privateKey.export({ type: "pkcs8", format: "der" });
  return crypto.createHash("sha256").update(der).update("invite-hmac-v1").digest();
}

export interface SignedInvitePayload {
  clientId: number;
  vendorId: number;
  vendorName?: string;
  issuerName?: string;
  nonce: string;
  iat: number;
  exp: number;
}

export function signSupplierInviteToken(
  payload: { clientId: number; vendorId: number; vendorName?: string; issuerName?: string },
  ttlSeconds: number = 14 * 86400,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const full: SignedInvitePayload = {
    ...payload,
    nonce: crypto.randomBytes(8).toString("hex"),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(full));
  const sig = base64UrlEncode(
    crypto.createHmac("sha256", getInviteHmacSecret()).update(body).digest(),
  );
  return `v2.${body}.${sig}`;
}

export function verifySupplierInviteToken(token: string): {
  valid: boolean;
  payload?: SignedInvitePayload;
  reason?: string;
} {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "v2") {
    return { valid: false, reason: "invalid_format" };
  }
  const [, body, providedSig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", getInviteHmacSecret()).update(body).digest(),
  );
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "invalid_signature" };
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(body).toString("utf8")) as SignedInvitePayload;
    if (typeof parsed.clientId !== "number" || typeof parsed.vendorId !== "number") {
      return { valid: false, reason: "invalid_payload" };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp === "number" && parsed.exp < nowSec) {
      return { valid: false, reason: "expired" };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "parse_error" };
  }
}
