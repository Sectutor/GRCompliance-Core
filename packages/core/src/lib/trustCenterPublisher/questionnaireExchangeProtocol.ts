/**
 * Zero-Trust Signed GRCompliance Questionnaire Exchange Protocol (v1).
 *
 * Security-First Guarantees:
 * 1. Certified Senders Only: Every inbound questionnaire JWS MUST verify
 *    against an Ed25519 public key belonging to a certified, non-revoked
 *    GRCompliance publisher (via the EU Trust Center Hub key registry or an
 *    explicitly trusted local certificate). Uncertified or forged links are
 *    rejected fail-closed before ever touching the workspace database.
 * 2. Anti-Injection / Anti-Phishing Sanitization: Strict allow-listed Zod
 *    schemas reject HTML tags, script payloads, javascript:/data: URIs, and
 *    arbitrary external URLs inside questionnaire text.
 * 3. Nonce & Exchange-ID Replay Binding: Every supplier answer envelope is
 *    signed with the supplier's Ed25519 key and cryptographically bound to the
 *    original `exchangeId` and `nonce`.
 * 4. Quarantine-First Ingestion: Verified requests are previewed to an
 *    authorized workspace editor before explicit import.
 */

import * as crypto from "crypto";
import { z } from "zod";
import {
  getInstanceKeyId,
  getPublicJwk,
  signPayloadJws,
  type Ed25519PublicJwk,
} from "../trust/ed25519Signer";

const UNSAFE_CONTENT_PATTERN =
  /(<\s*\/?\s*[a-z][^>]*>|javascript:|data:text\/html|vbscript:|https?:\/\/)/i;

function isSafePlainText(value: string): boolean {
  return !UNSAFE_CONTENT_PATTERN.test(value);
}

/**
 * Strips HTML tags, javascript:/data: URIs, and raw http(s) URLs from imported
 * spreadsheet text so user-imported workbooks (e.g. CSA CAIQ, SIG, custom Excel)
 * pass strict zero-trust anti-injection validation cleanly.
 */
export function sanitizeExchangePlainText(value: string, maxLen: number): string {
  return String(value ?? "")
    .replace(/<\s*\/?\s*[a-z][^>]*>/gi, " ")
    .replace(/(javascript:|data:text\/html|vbscript:)/gi, "")
    .replace(/https?:\/\/\S+/gi, "[link removed]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

const SafeText = (maxLen: number, minLen = 1) =>
  z
    .string()
    .trim()
    .min(minLen)
    .max(maxLen)
    .refine(isSafePlainText, {
      message: "Contains disallowed HTML, script, or external URL content",
    });

export const ExchangeQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/),
    domain: SafeText(120),
    framework: SafeText(64),
    question: SafeText(500),
    required: z.boolean().default(true),
  })
  .strict();

export type ExchangeQuestion = z.infer<typeof ExchangeQuestionSchema>;

export const ExchangeRequestEnvelopeSchema = z
  .object({
    v: z.literal(1),
    type: z.literal("grc_questionnaire_request"),
    exchangeId: z.string().uuid(),
    nonce: z.string().regex(/^[a-f0-9]{16,64}$/i),
    issuedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    reviewCycleDays: z.number().int().min(30).max(730).default(365),
    packId: z.string().trim().min(1).max(64),
    buyer: z
      .object({
        publisherId: z.string().trim().min(4).max(128),
        organizationName: SafeText(160),
        domain: z
          .string()
          .trim()
          .min(3)
          .max(160)
          .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "Invalid buyer domain"),
        country: z.string().trim().min(2).max(4),
        certifiedTier: z.enum(["core_free", "enterprise"]),
      })
      .strict(),
    supplier: z
      .object({
        name: SafeText(160),
        email: z.string().trim().email().max(254),
      })
      .strict(),
    questions: z.array(ExchangeQuestionSchema).min(1).max(500),
  })
  .strict();

export type ExchangeRequestEnvelope = z.infer<typeof ExchangeRequestEnvelopeSchema>;

export const ExchangeAnswerItemSchema = z
  .object({
    questionId: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/),
    answer: z.enum(["Yes", "Partial", "No", "N/A"]),
    substantiation: SafeText(1500, 5),
    evidenceSource: SafeText(240),
    liveBacked: z.boolean(),
    vaultMatched: z.boolean().optional(),
  })
  .strict();

export type ExchangeAnswerItem = z.infer<typeof ExchangeAnswerItemSchema>;

export const ExchangeResponseEnvelopeSchema = z
  .object({
    v: z.literal(1),
    type: z.literal("grc_questionnaire_response"),
    exchangeId: z.string().uuid(),
    nonce: z.string().regex(/^[a-f0-9]{16,64}$/i),
    submittedAt: z.string().datetime(),
    mode: z.enum(["grc_live_backed", "manual_portal"]),
    supplier: z
      .object({
        publisherId: z.string().trim().min(4).max(128),
        organizationName: SafeText(160),
        domain: z
          .string()
          .trim()
          .min(3)
          .max(160)
          .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i),
      })
      .strict(),
    answers: z.array(ExchangeAnswerItemSchema).min(1).max(500),
  })
  .strict();

export type ExchangeResponseEnvelope = z.infer<typeof ExchangeResponseEnvelopeSchema>;

export interface CertifiedPublisherRecord {
  publisherId: string;
  kid: string;
  certified: boolean;
  status: "active" | "revoked";
  publicJwk: Ed25519PublicJwk;
  organizationName?: string;
}

export const STANDARD_EXCHANGE_PACKS: Record<
  string,
  { id: string; label: string; description: string; paidOnly: boolean; questions: ExchangeQuestion[] }
> = {
  nis2_art21: {
    id: "nis2_art21",
    label: "EU NIS2 Art. 21 & ISO 27001 Standard Pack",
    description: "10 canonical EU supply-chain security questions mapped to NIS2 Article 21 & ISO/IEC 27001.",
    paidOnly: false,
    questions: [
      {
        id: "NIS2-01",
        domain: "Information Security Governance",
        framework: "NIS2 Art. 21(2)(a)",
        question: "Do you maintain a formal, management-approved Information Security Policy reviewed at least annually?",
        required: true,
      },
      {
        id: "NIS2-02",
        domain: "Risk Management",
        framework: "NIS2 Art. 21(2)(a)",
        question: "Do you conduct periodic cybersecurity risk assessments and maintain a documented Risk Treatment Plan?",
        required: true,
      },
      {
        id: "NIS2-03",
        domain: "Incident Handling & Art. 23 Reporting",
        framework: "NIS2 Art. 21(2)(b)",
        question: "Can you notify affected customers and national CSIRTs within 24 hours (early warning) and 72 hours of a significant incident?",
        required: true,
      },
      {
        id: "NIS2-04",
        domain: "Business Continuity & Backups",
        framework: "NIS2 Art. 21(2)(c)",
        question: "Are automated encrypted backups, disaster recovery, and Business Continuity Plans tested regularly?",
        required: true,
      },
      {
        id: "NIS2-05",
        domain: "Supply Chain & Subprocessors",
        framework: "NIS2 Art. 21(2)(d)",
        question: "Do you assess your own critical sub-suppliers and maintain an up-to-date subprocessor register?",
        required: true,
      },
      {
        id: "NIS2-06",
        domain: "Vulnerability & SBOM Management",
        framework: "NIS2 Art. 21(2)(e)",
        question: "Do you scan systems and dependencies for CVEs and maintain vulnerability remediation SLAs?",
        required: true,
      },
      {
        id: "NIS2-07",
        domain: "Cryptography & Encryption",
        framework: "NIS2 Art. 21(2)(h)",
        question: "Is customer data encrypted in transit (TLS 1.2+) and at rest (AES-256 or equivalent)?",
        required: true,
      },
      {
        id: "NIS2-08",
        domain: "Access Control & MFA",
        framework: "NIS2 Art. 21(2)(i)-(j)",
        question: "Are Multi-Factor Authentication (MFA) and Role-Based Access Control (RBAC) enforced for all privileged accounts?",
        required: true,
      },
      {
        id: "NIS2-09",
        domain: "Cyber Hygiene & Staff Training",
        framework: "NIS2 Art. 21(2)(g)",
        question: "Do all employees complete regular security awareness and phishing resilience training?",
        required: true,
      },
      {
        id: "NIS2-10",
        domain: "GDPR & EU Data Sovereignty",
        framework: "GDPR Art. 28",
        question: "Where is customer data hosted, and do you maintain GDPR Records of Processing Activities (ROPA)?",
        required: true,
      },
    ],
  },
  dora_ict: {
    id: "dora_ict",
    label: "EU DORA ICT Third-Party Pack",
    description: "6 resilience, exit-plan, and audit-right questions for DORA financial sector suppliers.",
    paidOnly: true,
    questions: [
      {
        id: "DORA-01",
        domain: "ICT Risk Governance",
        framework: "DORA Art. 28",
        question: "Do you maintain a formal ICT Risk Management Framework aligned with EU DORA requirements?",
        required: true,
      },
      {
        id: "DORA-02",
        domain: "Exit Strategy & Portability",
        framework: "DORA Art. 28(8)",
        question: "Do you support documented exit plans and full data portability within agreed transition windows?",
        required: true,
      },
      {
        id: "DORA-03",
        domain: "Resilience Testing",
        framework: "DORA Art. 24",
        question: "Do you conduct annual penetration testing or Threat-Led Penetration Testing (TLPT) and share executive summaries?",
        required: true,
      },
      {
        id: "DORA-04",
        domain: "Subcontracting Chain",
        framework: "DORA Art. 30",
        question: "Do you notify customers prior to adding or replacing fourth-party ICT subcontractors supporting critical functions?",
        required: true,
      },
      {
        id: "DORA-05",
        domain: "Major ICT Incident Reporting",
        framework: "DORA Art. 19",
        question: "Do you classify and report major ICT incidents to financial-entity clients within strict contractual SLAs?",
        required: true,
      },
      {
        id: "DORA-06",
        domain: "Audit & Inspection Rights",
        framework: "DORA Art. 30(3)",
        question: "Do your contracts grant unrestricted inspection and audit rights to clients and EU financial supervisory authorities?",
        required: true,
      },
    ],
  },
};

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

export function extractExchangeJwsKid(jws: string): string | null {
  try {
    const parts = jws.trim().split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(base64UrlDecode(parts[0]).toString("utf8"));
    return typeof header?.kid === "string" ? header.kid : null;
  } catch {
    return null;
  }
}

function verifyEd25519JwsRaw(
  jws: string,
  publicJwk: Ed25519PublicJwk
): { ok: true; payload: Record<string, unknown>; kid: string } | { ok: false; reason: string } {
  try {
    const parts = jws.trim().split(".");
    if (parts.length !== 3) return { ok: false, reason: "malformed_jws" };
    const [h, p, s] = parts;
    const header = JSON.parse(base64UrlDecode(h).toString("utf8"));
    if (header?.alg !== "EdDSA") return { ok: false, reason: "unsupported_alg" };
    if (header?.kid !== publicJwk.kid) return { ok: false, reason: "kid_mismatch" };

    const keyObj = crypto.createPublicKey({ key: publicJwk as any, format: "jwk" });
    const sigBuf = base64UrlDecode(s);
    const valid = crypto.verify(null, Buffer.from(`${h}.${p}`, "utf8"), keyObj, sigBuf);
    if (!valid) return { ok: false, reason: "invalid_signature" };

    const rawPayload = JSON.parse(base64UrlDecode(p).toString("utf8"));
    const { iat: _iat, iss: _iss, exp: _exp, ...cleanPayload } = rawPayload;
    return { ok: true, payload: cleanPayload, kid: String(header.kid) };
  } catch {
    return { ok: false, reason: "signature_verification_error" };
  }
}

export function createSignedExchangeRequest(input: {
  buyerOrgName: string;
  buyerDomain: string;
  buyerCountry: string;
  buyerTier: "core_free" | "enterprise";
  supplierName: string;
  supplierEmail: string;
  packId: string;
  questions: ExchangeQuestion[];
  reviewCycleDays?: number;
  expiresInDays?: number;
  exchangeId?: string;
}): {
  envelope: ExchangeRequestEnvelope;
  jws: string;
  kid: string;
  publicJwk: Ed25519PublicJwk;
} {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (input.expiresInDays ?? 30) * 86_400_000);
  const kid = getInstanceKeyId();
  const envelope = ExchangeRequestEnvelopeSchema.parse({
    v: 1,
    type: "grc_questionnaire_request",
    exchangeId: input.exchangeId ?? crypto.randomUUID(),
    nonce: crypto.randomBytes(16).toString("hex"),
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    reviewCycleDays: input.reviewCycleDays ?? 365,
    packId: input.packId,
    buyer: {
      publisherId: kid,
      organizationName: input.buyerOrgName,
      domain: input.buyerDomain,
      country: input.buyerCountry || "EU",
      certifiedTier: input.buyerTier,
    },
    supplier: {
      name: input.supplierName,
      email: input.supplierEmail,
    },
    questions: input.questions,
  });

  const jws = signPayloadJws(envelope as unknown as Record<string, unknown>);
  return { envelope, jws, kid, publicJwk: getPublicJwk() };
}

export async function verifyCertifiedExchangeRequest(
  jws: string,
  resolveCertifiedKey: (kid: string) => Promise<CertifiedPublisherRecord | null>,
  now: Date = new Date()
): Promise<
  | { ok: true; envelope: ExchangeRequestEnvelope; cert: CertifiedPublisherRecord }
  | { ok: false; reason: string; detail: string }
> {
  const kid = extractExchangeJwsKid(jws);
  if (!kid) {
    return { ok: false, reason: "malformed_exchange_token", detail: "Missing or invalid Ed25519 key identifier." };
  }

  const cert = await resolveCertifiedKey(kid);
  if (!cert || !cert.certified || cert.status !== "active") {
    return {
      ok: false,
      reason: "uncertified_sender",
      detail:
        "Sender is NOT a verified, registered GRCompliance publisher. Ingestion blocked for security. Only registered Ed25519 senders can deliver questionnaires into GRCompliance.",
    };
  }

  const sigCheck = verifyEd25519JwsRaw(jws, cert.publicJwk);
  if (!sigCheck.ok) {
    return {
      ok: false,
      reason: sigCheck.reason,
      detail: "Cryptographic Ed25519 signature check failed — payload may have been forged or tampered with.",
    };
  }

  const parsed = ExchangeRequestEnvelopeSchema.safeParse(sigCheck.payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const isUnsafe = issue?.message?.includes("disallowed HTML");
    return {
      ok: false,
      reason: isUnsafe ? "unsafe_content_detected" : "invalid_envelope_schema",
      detail: issue?.message || "Exchange payload failed strict allow-list validation.",
    };
  }

  if (parsed.data.buyer.publisherId !== cert.publisherId) {
    return {
      ok: false,
      reason: "sender_identity_mismatch",
      detail: "Signed buyer publisherId does not match the certified registry identity.",
    };
  }

  if (new Date(parsed.data.expiresAt).getTime() < now.getTime()) {
    return {
      ok: false,
      reason: "exchange_expired",
      detail: "This questionnaire exchange link has expired. Ask the buyer to issue a fresh signed request.",
    };
  }

  return { ok: true, envelope: parsed.data, cert };
}

export function createSignedExchangeResponse(input: {
  exchangeId: string;
  nonce: string;
  mode: "grc_live_backed" | "manual_portal";
  supplierOrgName: string;
  supplierDomain: string;
  answers: ExchangeAnswerItem[];
}): {
  envelope: ExchangeResponseEnvelope;
  jws: string;
  kid: string;
  publicJwk: Ed25519PublicJwk;
} {
  const kid = getInstanceKeyId();
  const envelope = ExchangeResponseEnvelopeSchema.parse({
    v: 1,
    type: "grc_questionnaire_response",
    exchangeId: input.exchangeId,
    nonce: input.nonce,
    submittedAt: new Date().toISOString(),
    mode: input.mode,
    supplier: {
      publisherId: kid,
      organizationName: input.supplierOrgName,
      domain: input.supplierDomain,
    },
    answers: input.answers,
  });

  const jws = signPayloadJws(envelope as unknown as Record<string, unknown>);
  return { envelope, jws, kid, publicJwk: getPublicJwk() };
}

export async function verifyCertifiedExchangeResponse(
  jws: string,
  expected: { exchangeId: string; nonce: string },
  resolveCertifiedKey: (kid: string) => Promise<CertifiedPublisherRecord | null>
): Promise<
  | { ok: true; envelope: ExchangeResponseEnvelope; cert: CertifiedPublisherRecord }
  | { ok: false; reason: string; detail: string }
> {
  const kid = extractExchangeJwsKid(jws);
  if (!kid) {
    return { ok: false, reason: "malformed_response_token", detail: "Missing or invalid supplier key ID." };
  }

  const cert = await resolveCertifiedKey(kid);
  if (!cert || !cert.certified || cert.status !== "active") {
    return {
      ok: false,
      reason: "uncertified_supplier",
      detail: "Supplier key is not certified or has been revoked.",
    };
  }

  const sigCheck = verifyEd25519JwsRaw(jws, cert.publicJwk);
  if (!sigCheck.ok) {
    return { ok: false, reason: sigCheck.reason, detail: "Supplier Ed25519 signature verification failed." };
  }

  const parsed = ExchangeResponseEnvelopeSchema.safeParse(sigCheck.payload);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "invalid_response_schema",
      detail: parsed.error.issues[0]?.message || "Response failed strict schema validation.",
    };
  }

  if (parsed.data.exchangeId !== expected.exchangeId || parsed.data.nonce !== expected.nonce) {
    return {
      ok: false,
      reason: "replay_binding_mismatch",
      detail: "Response exchangeId or nonce does not match the original buyer request.",
    };
  }

  return { ok: true, envelope: parsed.data, cert };
}

export interface WorkspacePostureSignals {
  companyName: string;
  country: string;
  totalControls: number;
  implementedControls: number;
  policyCount: number;
  riskCount: number;
  frameworks: Array<{ label: string; readinessPct: number }>;
  vaultByDomain: Record<string, { answer: "Yes" | "Partial" | "No" | "N/A"; substantiation: string }>;
}

/**
 * Auto-drafts substantiated answers from the supplier's Verified Answer Vault
 * first (Answer Once, Reuse Forever), falling back to live GRCompliance
 * controls, policies, and risk register telemetry.
 */
export function autoFillExchangeAnswers(
  questions: ExchangeQuestion[],
  signals: WorkspacePostureSignals
): ExchangeAnswerItem[] {
  const pct =
    signals.totalControls > 0
      ? Math.round((signals.implementedControls / signals.totalControls) * 100)
      : 0;
  const fwText =
    signals.frameworks.length > 0
      ? signals.frameworks.map((f) => `${f.label} (${f.readinessPct}%)`).join(", ")
      : "NIS2 Art. 21 & ISO/IEC 27001 baseline";

  return questions.map((q) => {
    const domainKey = q.domain.toLowerCase();
    const vaultHit = signals.vaultByDomain[domainKey];
    if (vaultHit) {
      return {
        questionId: q.id,
        answer: vaultHit.answer,
        substantiation: vaultHit.substantiation,
        evidenceSource: `Verified Answer Vault · Live ISMS (${pct}% controls)`,
        liveBacked: true,
        vaultMatched: true,
      };
    }

    const text = `${q.domain} ${q.question}`.toLowerCase();
    if (text.includes("policy") || text.includes("governance")) {
      return {
        questionId: q.id,
        answer: signals.policyCount > 0 ? "Yes" : "Partial",
        substantiation:
          signals.policyCount > 0
            ? `${signals.companyName} maintains ${signals.policyCount} governed security policies inside GRCompliance across ${fwText}.`
            : `${signals.companyName} is actively formalizing its ISMS policy suite in GRCompliance.`,
        evidenceSource: `Live Policy Register (${signals.policyCount} policies)`,
        liveBacked: signals.policyCount > 0,
        vaultMatched: false,
      };
    }
    if (text.includes("risk")) {
      return {
        questionId: q.id,
        answer: signals.riskCount > 0 ? "Yes" : "Partial",
        substantiation:
          signals.riskCount > 0
            ? `${signals.riskCount} cybersecurity risk scenarios are tracked in our central Risk Register with assigned owners and treatment controls.`
            : "Initial cybersecurity risk assessment is underway in our Risk Register.",
        evidenceSource: `Live Risk Register (${signals.riskCount} risks)`,
        liveBacked: signals.riskCount > 0,
        vaultMatched: false,
      };
    }
    if (text.includes("gdpr") || text.includes("hosted") || text.includes("sovereignty")) {
      return {
        questionId: q.id,
        answer: "Yes",
        substantiation: `Primary jurisdiction is ${signals.country || "EU"}. Compliance evidence and sensitive records are self-hosted inside our private infrastructure boundary.`,
        evidenceSource: `Workspace Sovereignty Profile (${signals.country || "EU"})`,
        liveBacked: true,
        vaultMatched: false,
      };
    }

    return {
      questionId: q.id,
      answer: pct >= 70 ? "Yes" : pct > 0 ? "Partial" : "No",
      substantiation: `Tracked under ${fwText} with ${signals.implementedControls}/${signals.totalControls} controls implemented (${pct}%) and ${signals.policyCount} active policies.`,
      evidenceSource: `Live Control Coverage (${signals.implementedControls}/${signals.totalControls} · ${pct}%)`,
      liveBacked: signals.implementedControls > 0,
      vaultMatched: false,
    };
  });
}

export function computeExchangeDelta(
  previous: ExchangeAnswerItem[],
  current: ExchangeAnswerItem[]
): {
  unchangedCount: number;
  changedIds: string[];
  changes: Array<{ questionId: string; previousAnswer: string; currentAnswer: string }>;
} {
  const prevMap = new Map(previous.map((a) => [a.questionId, a]));
  const changes: Array<{ questionId: string; previousAnswer: string; currentAnswer: string }> = [];
  let unchangedCount = 0;

  for (const item of current) {
    const old = prevMap.get(item.questionId);
    if (old && old.answer === item.answer && old.substantiation === item.substantiation) {
      unchangedCount++;
    } else {
      changes.push({
        questionId: item.questionId,
        previousAnswer: old?.answer ?? "New",
        currentAnswer: item.answer,
      });
    }
  }

  return {
    unchangedCount,
    changedIds: changes.map((c) => c.questionId),
    changes,
  };
}

export interface ExchangeScoreSummary {
  scorePct: number;
  riskBand: "Low Risk" | "Medium Risk" | "High Risk";
  yesCount: number;
  partialCount: number;
  noCount: number;
  naCount: number;
  gapCount: number;
}

/**
 * Deterministic TPRM supplier scoring:
 * Yes = 1.0, Partial = 0.5, No = 0, N/A excluded from denominator.
 */
export function scoreExchangeAnswers(answers: ExchangeAnswerItem[]): ExchangeScoreSummary {
  let yesCount = 0;
  let partialCount = 0;
  let noCount = 0;
  let naCount = 0;

  for (const a of answers) {
    if (a.answer === "Yes") yesCount++;
    else if (a.answer === "Partial") partialCount++;
    else if (a.answer === "No") noCount++;
    else naCount++;
  }

  const scoredTotal = yesCount + partialCount + noCount;
  const scorePct =
    scoredTotal > 0 ? Math.round(((yesCount + partialCount * 0.5) / scoredTotal) * 100) : 0;
  const riskBand: ExchangeScoreSummary["riskBand"] =
    scorePct >= 80 ? "Low Risk" : scorePct >= 50 ? "Medium Risk" : "High Risk";

  return {
    scorePct,
    riskBand,
    yesCount,
    partialCount,
    noCount,
    naCount,
    gapCount: noCount + partialCount,
  };
}
