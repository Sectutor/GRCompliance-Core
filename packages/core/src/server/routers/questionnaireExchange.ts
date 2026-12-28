/**
 * Zero-Trust GRCompliance Questionnaire Exchange Router (`trpc.questionnaireExchange`).
 *
 * Powers the 2-way EU MOAT loop:
 * - Buyers send certified, Ed25519-signed questionnaires (Free Forever: up to 3
 *   active suppliers on standard pack; Paid Enterprise: unlimited suppliers,
 *   custom question packs, per-question follow-up loops & annual delta reviews).
 * - Suppliers receive & auto-answer UNLIMITED questionnaires for free from
 *   their live GRCompliance DB + Verified Answer Vault.
 * - Security #1: Incoming questionnaires are strictly verified against
 *   certified Ed25519 publisher keys and quarantined for preview before any
 *   workspace ingestion. Uncertified or forged links are blocked fail-closed.
 */

import * as crypto from "crypto";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import * as XLSX from "xlsx";
import { getDb } from "../../db";
import { publicAppUrl } from "../../lib/publicAppUrl";
import {
  buildThreadHeaders,
  buildTokenizedReplyTo,
  routeReplyToFindings,
  stripQuotedEmailReply,
} from "../../lib/email/inboundEmailThreading";
import { safeDispatchWebhookEvent } from "../../lib/webhooks/webhookEvents";
import {
  aiSystems,
  clientControls,
  clientPolicies,
  clients,
  controls,
  evidence,
  riskAssessments,
  vendorAssessmentTemplates,
  vendorContacts,
  vendors,
} from "../../schema";
import {
  autoFillExchangeAnswers,
  computeExchangeDelta,
  createSignedExchangeRequest,
  createSignedExchangeResponse,
  ExchangeAnswerItemSchema,
  ExchangeQuestionSchema,
  sanitizeExchangePlainText,
  scoreExchangeAnswers,
  verifyCertifiedExchangeRequest,
  verifyCertifiedExchangeResponse,
  type CertifiedPublisherRecord,
  type ExchangeAnswerItem,
  type ExchangeQuestion,
} from "../../lib/trustCenterPublisher/questionnaireExchangeProtocol";
import { OPEN_STANDARD_SEED_PACKS } from "../../lib/trustCenterPublisher/openStandardQuestionSeeds";
import { safeReadWorkbook } from "../../lib/safeXlsx";
import { parseTextQuestions } from "../../lib/questionnaire/excelPopulator";
import { getInstanceKeyId, getPublicJwk, signPayloadJws } from "../../lib/trust/ed25519Signer";
import { sendEmail } from "../../lib/email/transporter";
import { listCallerWorkspaceIds, requireWorkspaceEditor } from "../workspaceAccess";

const FREE_BUYER_ACTIVE_SUPPLIER_CAP = 3;

/**
 * Automatically syncs an outbound Questionnaire Exchange into the workspace's
 * main `vendors` register (`All Vendors` & `Vendor Dashboard`) so vendor
 * compliance scores, risk tiers, and review statuses stay unified everywhere.
 */
async function syncExchangeToVendorRegister(
  db: any,
  clientId: number,
  params: {
    supplierName: string;
    supplierDomain?: string;
    answers?: ExchangeAnswerItem[];
    exchangeStatus: string;
    submissionMode?: string;
  }
) {
  try {
    const cleanName = String(params.supplierName || "").trim();
    if (!cleanName) return;

    const answers = Array.isArray(params.answers) ? params.answers : [];
    const scored = answers.length > 0 ? scoreExchangeAnswers(answers) : null;
    const trustScore = scored ? scored.scorePct : undefined;
    const criticality = scored
      ? scored.riskBand === "High Risk"
        ? "High"
        : scored.riskBand === "Medium Risk"
          ? "Medium"
          : "Low"
      : undefined;
    const isApproved = params.exchangeStatus === "accepted" || params.exchangeStatus === "conditionally_approved";
    const isRejected = params.exchangeStatus === "rejected";
    const status = isRejected ? "Offboarded" : isApproved ? "Active" : "Onboarding";
    const reviewStatus = isRejected ? "rejected" : params.exchangeStatus === "accepted" ? "active" : "needs_review";
    const website = params.supplierDomain ? `https://${params.supplierDomain}` : undefined;

    const existingRes = await db.execute(sql`
      SELECT id FROM vendors
      WHERE client_id = ${clientId} AND LOWER(TRIM(name)) = LOWER(${cleanName})
      LIMIT 1
    `);
    const existingRow = ((existingRes as any).rows ?? existingRes)?.[0];

    if (existingRow?.id) {
      await db
        .update(vendors)
        .set({
          ...(trustScore !== undefined ? { trustScore } : {}),
          ...(criticality ? { criticality } : {}),
          ...(website ? { website } : {}),
          status,
          reviewStatus,
          lastTrustCenterChange: new Date(),
        })
        .where(and(eq(vendors.id, Number(existingRow.id)), eq(vendors.clientId, clientId)));
    } else {
      await db.insert(vendors).values({
        clientId,
        name: cleanName.slice(0, 250),
        website: website || null,
        criticality: criticality || "Medium",
        trustScore: trustScore ?? null,
        status,
        reviewStatus,
        source: "Questionnaire Exchange",
        category: "ICT / Supply Chain",
        lastTrustCenterChange: new Date(),
      });
    }
  } catch (err) {
    console.warn("[questionnaireExchange] syncExchangeToVendorRegister skipped:", err);
  }
}

let exchangeTablesEnsured = false;

async function ensureExchangeTables(db: any) {
  if (exchangeTablesEnsured) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS questionnaire_exchanges (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL,
      exchange_id VARCHAR(64) NOT NULL,
      nonce VARCHAR(64) NOT NULL,
      direction VARCHAR(16) NOT NULL,
      counterparty_name VARCHAR(200) NOT NULL,
      counterparty_email VARCHAR(255) NOT NULL,
      counterparty_domain VARCHAR(160) NOT NULL DEFAULT '',
      counterparty_kid VARCHAR(128) NOT NULL DEFAULT '',
      pack_id VARCHAR(64) NOT NULL DEFAULT 'nis2_art21',
      questions_json TEXT NOT NULL DEFAULT '[]',
      answers_json TEXT NOT NULL DEFAULT '[]',
      previous_answers_json TEXT NOT NULL DEFAULT '[]',
      followups_json TEXT NOT NULL DEFAULT '[]',
      request_jws TEXT NOT NULL DEFAULT '',
      response_jws TEXT NOT NULL DEFAULT '',
      submission_mode VARCHAR(32) NOT NULL DEFAULT 'pending',
      status VARCHAR(32) NOT NULL DEFAULT 'sent',
      review_cycle_days INTEGER NOT NULL DEFAULT 365,
      next_review_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (client_id, exchange_id, direction)
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS supplier_answer_vault (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL,
      domain_key VARCHAR(160) NOT NULL,
      answer VARCHAR(16) NOT NULL,
      substantiation TEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (client_id, domain_key)
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS certified_exchange_senders (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL,
      publisher_id VARCHAR(128) NOT NULL,
      kid VARCHAR(128) NOT NULL,
      organization_name VARCHAR(200) NOT NULL,
      public_jwk_json TEXT NOT NULL,
      certified BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (client_id, kid)
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS mitigation_reply_tokens (
      token VARCHAR(128) PRIMARY KEY,
      client_id INTEGER NOT NULL,
      exchange_id VARCHAR(64) NOT NULL,
      finding_id VARCHAR(64) NOT NULL,
      vendor_email VARCHAR(255) NOT NULL DEFAULT '',
      buyer_email VARCHAR(255) NOT NULL DEFAULT '',
      expires_at TIMESTAMP NOT NULL,
      revoked BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS triage_json TEXT NOT NULL DEFAULT '{}'`);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS evidence_proof_json TEXT NOT NULL DEFAULT '{}'`);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS approval_decision VARCHAR(32) DEFAULT NULL`);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS approval_notes TEXT DEFAULT NULL`);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS approved_by VARCHAR(255) DEFAULT NULL`);
  await db.execute(sql`ALTER TABLE questionnaire_exchanges ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP DEFAULT NULL`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS exchange_question_packs (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NULL,
      pack_key VARCHAR(96) NOT NULL UNIQUE,
      label VARCHAR(200) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      standard_source VARCHAR(120) NOT NULL DEFAULT 'Open Standard',
      license_name VARCHAR(120) NOT NULL DEFAULT 'Public Domain',
      attribution VARCHAR(255) NOT NULL DEFAULT '',
      origin_type VARCHAR(32) NOT NULL DEFAULT 'open_standard',
      paid_only BOOLEAN NOT NULL DEFAULT FALSE,
      questions_json TEXT NOT NULL DEFAULT '[]',
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS exchange_question_bank (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NULL,
      question_code VARCHAR(48) NOT NULL,
      domain VARCHAR(120) NOT NULL,
      framework VARCHAR(64) NOT NULL,
      standard_source VARCHAR(120) NOT NULL DEFAULT 'Open Standard',
      license_name VARCHAR(120) NOT NULL DEFAULT 'Public Domain',
      question_text TEXT NOT NULL,
      required BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (question_code, standard_source)
    )
  `);

  // Idempotent seed of commercially-safe open-standard packs & question bank
  for (const seed of OPEN_STANDARD_SEED_PACKS) {
    await db.execute(sql`
      INSERT INTO exchange_question_packs (
        client_id, pack_key, label, description, standard_source,
        license_name, attribution, origin_type, paid_only, questions_json
      ) VALUES (
        NULL, ${seed.packKey}, ${seed.label}, ${seed.description}, ${seed.standardSource},
        ${seed.licenseName}, ${seed.attribution}, 'open_standard', ${seed.paidOnly}, ${JSON.stringify(seed.questions)}
      )
      ON CONFLICT (pack_key) DO UPDATE SET
        label = EXCLUDED.label,
        description = EXCLUDED.description,
        questions_json = EXCLUDED.questions_json
      WHERE exchange_question_packs.client_id IS NULL
        AND exchange_question_packs.origin_type = 'open_standard'
    `);
    for (const q of seed.questions) {
      await db.execute(sql`
        INSERT INTO exchange_question_bank (
          client_id, question_code, domain, framework, standard_source,
          license_name, question_text, required
        ) VALUES (
          NULL, ${q.id}, ${q.domain}, ${q.framework}, ${seed.standardSource},
          ${seed.licenseName}, ${q.question}, ${q.required}
        )
        ON CONFLICT (question_code, standard_source) DO NOTHING
      `);
    }
  }

  // Remove any legacy non-official system packs/bank rows so ONLY verbatim official
  // open-standard packs (+ user-imported CAIQ/SIG/custom packs) remain in the DB.
  const officialKeys = OPEN_STANDARD_SEED_PACKS.map((p) => p.packKey);
  await db.execute(sql`
    DELETE FROM exchange_question_packs
    WHERE client_id IS NULL
      AND origin_type IN ('open_standard', 'national_baseline')
      AND pack_key NOT IN (${sql.join(officialKeys.map((k) => sql`${k}`), sql`, `)})
  `);
  const officialCodes = OPEN_STANDARD_SEED_PACKS.flatMap((p) => p.questions.map((q) => q.id));
  await db.execute(sql`
    DELETE FROM exchange_question_bank
    WHERE client_id IS NULL
      AND question_code NOT IN (${sql.join(officialCodes.map((c) => sql`${c}`), sql`, `)})
  `);
  exchangeTablesEnsured = true;
}

/**
 * Parses a user-uploaded questionnaire (XLSX, XLS, CSV, TXT, or JSON) —
 * including CSA CAIQ v4 workbooks, SIG exports, or custom spreadsheets —
 * into strictly sanitized ExchangeQuestion items.
 */
export function parseImportedQuestionnaireFile(
  fileBuffer: Buffer,
  filename: string,
  defaults: { framework?: string; domain?: string }
): {
  questions: ExchangeQuestion[];
  detectedSheet: string;
  detectedSource: string;
  sanitizedCount: number;
} {
  const cleanId = (raw: string, idx: number): string => {
    const stripped = String(raw || "")
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    return stripped.length > 0 ? stripped : `IMP-${String(idx + 1).padStart(3, "0")}`;
  };

  let sanitizedCount = 0;
  const toSafeQuestion = (
    rawId: string,
    rawDomain: string,
    rawFramework: string,
    rawQuestion: string,
    idx: number
  ): ExchangeQuestion | null => {
    const qSafe = sanitizeExchangePlainText(String(rawQuestion ?? "").replace(/\s+/g, " "), 500);
    if (qSafe.length < 6) return null;
    if (qSafe !== String(rawQuestion ?? "").replace(/\s+/g, " ").trim()) sanitizedCount++;
    const domainSafe =
      sanitizeExchangePlainText(String(rawDomain || defaults.domain || "General Security").replace(/\s+/g, " "), 120) ||
      "General Security";
    const frameworkSafe =
      sanitizeExchangePlainText(String(rawFramework || defaults.framework || "Imported Standard").replace(/\s+/g, " "), 64) ||
      "Imported Standard";
    const idSafe = cleanId(rawId, idx);
    const parsed = ExchangeQuestionSchema.safeParse({
      id: idSafe,
      domain: domainSafe,
      framework: frameworkSafe,
      question: qSafe,
      required: true,
    });
    return parsed.success ? parsed.data : null;
  };

  // 1. JSON upload
  if (/\.json$/i.test(filename)) {
    const rawJson = JSON.parse(fileBuffer.toString("utf8"));
    const items: any[] = Array.isArray(rawJson)
      ? rawJson
      : Array.isArray(rawJson?.questions)
        ? rawJson.questions
        : [];
    const seen = new Set<string>();
    const questions: ExchangeQuestion[] = [];
    for (let i = 0; i < items.length && questions.length < 500; i++) {
      const it = items[i] || {};
      const q = toSafeQuestion(
        it.id || it.questionId || it.controlId || `IMP-${i + 1}`,
        it.domain || it.category || it.focusArea || defaults.domain || "General Security",
        it.framework || it.standard || defaults.framework || "Imported JSON",
        it.question || it.text || it.prompt || "",
        questions.length
      );
      if (q && !seen.has(q.id)) {
        seen.add(q.id);
        questions.push(q);
      }
    }
    return {
      questions,
      detectedSheet: "JSON",
      detectedSource: defaults.framework || "Imported JSON",
      sanitizedCount,
    };
  }

  // 2. Plain TXT upload (CSV falls through to the header-aware SheetJS workbook parser below)
  if (/\.txt$/i.test(filename)) {
    const text = fileBuffer.toString("utf8");
    const parsed = parseTextQuestions(text);
    const seen = new Set<string>();
    const questions: ExchangeQuestion[] = [];
    for (let i = 0; i < parsed.length && questions.length < 500; i++) {
      const it = parsed[i];
      const q = toSafeQuestion(
        it.questionId,
        it.focusArea || defaults.domain || "General Security",
        defaults.framework || "Imported TXT",
        it.question,
        questions.length
      );
      if (q && !seen.has(q.id)) {
        seen.add(q.id);
        questions.push(q);
      }
    }
    return {
      questions,
      detectedSheet: "TXT",
      detectedSource: defaults.framework || "Imported File",
      sanitizedCount,
    };
  }

  // 3. Excel / CSV workbook (.xlsx / .xls / .csv) — with CSA CAIQ v4 / CCM v4.1 / SIG / VSAQ header detection
  const workbook = /\.csv$/i.test(filename)
    ? XLSX.read(fileBuffer.toString("utf8").replace(/^\uFEFF/, ""), { type: "string" })
    : safeReadWorkbook(fileBuffer);
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    return { questions: [], detectedSheet: "None", detectedSource: "Empty Workbook", sanitizedCount: 0 };
  }

  let selectedSheet = sheetNames[0];
  let detectedSource = defaults.framework || (/\.csv$/i.test(filename) ? "Imported CSV" : "Imported Excel");
  for (const name of sheetNames) {
    if (/caiq/i.test(name)) {
      selectedSheet = name;
      detectedSource = defaults.framework || "CSA CAIQ (User-Imported)";
      break;
    }
    if (/question|assessment|vsa|sig|controls|checklist/i.test(name)) {
      selectedSheet = name;
      break;
    }
  }
  if (!defaults.framework && /caiq|ccm/i.test(filename)) {
    detectedSource = "CSA CAIQ / CCM (User-Imported)";
  }

  const sheet = workbook.Sheets[selectedSheet];
  const rows: any[][] = sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }) : [];

  let headerRowIdx = 0;
  let questionCol = -1;
  let questionColPriority = 0;
  let domainCol = -1;
  let idCol = -1;
  let frameworkCol = -1;

  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] || "").replace(/\s+/g, " ").toLowerCase().trim();
      if (
        /^(question|question text|consensus assessments? questions?|caiq question|inquiry)$/i.test(cell) ||
        /consensus assessments? question/.test(cell)
      ) {
        questionCol = c;
        questionColPriority = 2;
        headerRowIdx = r;
        if (!defaults.framework && /consensus assessments? question/.test(cell)) {
          detectedSource = "CSA CAIQ (User-Imported)";
        }
      } else if (
        questionColPriority < 2 &&
        /^(requirement|control specification|control description|item description)$/i.test(cell)
      ) {
        questionCol = c;
        questionColPriority = 1;
        headerRowIdx = r;
      } else if (
        /^(control domain|ccm domain( title)?|domain( title| name)?|category|focus area|section)$/i.test(cell)
      ) {
        domainCol = c;
      } else if (
        /^(question id|caiq id|caiq question id|control id|ccm control id|id|ref|item #|item no)$/i.test(cell)
      ) {
        if (idCol === -1 || cell.includes("question")) {
          // If replacing an earlier CCM Control ID with Question ID, keep CCM Control ID as framework reference
          if (idCol !== -1 && frameworkCol === -1) frameworkCol = idCol;
          idCol = c;
        } else if (frameworkCol === -1 && /ccm|control id/i.test(cell)) {
          frameworkCol = c;
        }
      } else if (/^(framework|standard|control reference|ccm|regulation|article)$/i.test(cell)) {
        frameworkCol = c;
      }
    }
    if (questionCol !== -1) break;
  }

  // Fallback: pick column with longest average text
  if (questionCol === -1 && rows.length > 0) {
    let bestCol = -1;
    let bestAvg = 0;
    const maxCols = Math.max(...rows.slice(0, 20).map((r) => (r ? r.length : 0)), 0);
    for (let c = 0; c < maxCols; c++) {
      let sum = 0;
      let cnt = 0;
      for (let r = 0; r < Math.min(rows.length, 25); r++) {
        const s = String(rows[r]?.[c] || "").trim();
        if (s.length > 0) {
          sum += s.length;
          cnt++;
        }
      }
      const avg = cnt > 0 ? sum / cnt : 0;
      if (avg > bestAvg && avg > 20) {
        bestAvg = avg;
        bestCol = c;
      }
    }
    questionCol = bestCol;
  }

  if (questionCol === -1) {
    return { questions: [], detectedSheet: selectedSheet, detectedSource, sanitizedCount: 0 };
  }

  const seen = new Set<string>();
  const questions: ExchangeQuestion[] = [];
  let lastDomain = defaults.domain || "General Security";
  let lastFramework = detectedSource;

  for (let r = headerRowIdx + 1; r < rows.length && questions.length < 500; r++) {
    const row = rows[r] || [];
    const rawQ = String(row[questionCol] || "").trim();
    if (!rawQ || rawQ.length < 8 || /^(n\/a|none|header|question)$/i.test(rawQ)) continue;

    const rawId = idCol !== -1 ? String(row[idCol] || "").trim() : "";
    if (/^end of standard$/i.test(rawId) || rawId.startsWith("©")) continue;

    const cellDomain = domainCol !== -1 ? String(row[domainCol] || "").trim() : "";
    if (cellDomain) lastDomain = cellDomain;
    const cellFramework = frameworkCol !== -1 ? String(row[frameworkCol] || "").trim() : "";
    if (cellFramework) lastFramework = cellFramework;

    const q = toSafeQuestion(
      rawId || `IMP-${questions.length + 1}`,
      lastDomain,
      lastFramework || detectedSource,
      rawQ,
      questions.length
    );
    if (q) {
      let uniqueId = q.id;
      let suffix = 2;
      while (seen.has(uniqueId)) {
        uniqueId = `${q.id.slice(0, 27)}-${suffix++}`;
      }
      seen.add(uniqueId);
      questions.push({ ...q, id: uniqueId });
    }
  }

  return { questions, detectedSheet: selectedSheet, detectedSource, sanitizedCount };
}

async function fileExchangeAuditPacketToEvidence(
  db: any,
  params: { clientId: number; row: any; approver: string }
): Promise<{ evidenceId: string; linkedControlCode: string | null; id: number }> {
  const { clientId, row, approver } = params;
  const shortEx = String(row.exchange_id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
  const evidenceCode = `EV-TPRM-${shortEx}`;

  const answers = (() => {
    try {
      return JSON.parse(row.answers_json || "[]");
    } catch {
      return [];
    }
  })();
  const followups = (() => {
    try {
      return JSON.parse(row.followups_json || "[]");
    } catch {
      return [];
    }
  })();
  const triage = (() => {
    try {
      return JSON.parse(row.triage_json || "{}");
    } catch {
      return {};
    }
  })();
  const proof = (() => {
    try {
      return JSON.parse(row.evidence_proof_json || "{}");
    } catch {
      return {};
    }
  })();

  const yesCnt = answers.filter((a: any) => a.answer === "Yes").length;
  const partialCnt = answers.filter((a: any) => a.answer === "Partial").length;
  const noCnt = answers.filter((a: any) => a.answer === "No").length;
  const scored = yesCnt + partialCnt + noCnt;
  const scorePct = scored > 0 ? Math.round(((yesCnt + partialCnt * 0.5) / scored) * 100) : 0;

  const certs: string[] = [];
  if (proof?.iso27001Verified) certs.push("ISO 27001+SoA");
  if (proof?.soc2Verified) certs.push("SOC 2 Type II");
  if (proof?.penTestVerified) certs.push("Pen-Test");

  const openCaps = followups.filter(
    (f: any) => !(f.resolved || f.status === "verified_closed" || f.status === "risk_accepted")
  ).length;
  const decision = String(row.approval_decision || row.status || "Reviewed");
  const nextReview = row.next_review_at
    ? new Date(row.next_review_at)
    : new Date(Date.now() + Number(row.review_cycle_days || 365) * 86_400_000);

  // Match workspace supplier-security control (ISO 27001 A.5.19–A.5.22, NIS2 Supply Chain, DORA ICT Third-Party)
  let matchedClientControlId: number | null = null;
  let linkedControlCode: string | null = null;
  try {
    const ccRows = await db
      .select({
        id: clientControls.id,
        clientControlId: clientControls.clientControlId,
        code: controls.controlId,
        name: controls.name,
      })
      .from(clientControls)
      .leftJoin(controls, eq(clientControls.controlId, controls.id))
      .where(eq(clientControls.clientId, clientId));

    const match = ccRows.find((c: any) => {
      const hay = `${c.clientControlId || ""} ${c.code || ""} ${c.name || ""}`.toLowerCase();
      return (
        hay.includes("a.5.19") ||
        hay.includes("5.19") ||
        hay.includes("a.5.20") ||
        hay.includes("supplier") ||
        hay.includes("supply chain") ||
        hay.includes("third-party") ||
        hay.includes("vendor")
      );
    });
    if (match) {
      matchedClientControlId = Number(match.id);
      linkedControlCode = String(match.code || match.clientControlId || `CTRL-${match.id}`);
    }
  } catch {
    // Non-blocking control lookup
  }

  const description = `Vendor Security Audit Packet — ${row.counterparty_name} (${decision}, Score ${scorePct}%)`.slice(0, 500);
  const linkDetail = [
    `Supplier: ${row.counterparty_name} (${row.counterparty_email})`,
    `Decision: ${decision} by ${approver}`,
    `Score: ${scorePct}% (Yes ${yesCnt} / Partial ${partialCnt} / No ${noCnt})`,
    triage?.tier ? `Triage: ${triage.tier} (${triage.score}/14)` : null,
    certs.length ? `Verified Certs: ${certs.join(", ")}` : null,
    `Open CAPAs: ${openCaps}`,
    row.approval_notes ? `Rationale: ${row.approval_notes}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const frameworkMappings = [
    "ISO 27001 A.5.19",
    "ISO 27001 A.5.20",
    "ISO 27001 A.5.21",
    "NIS2 Art. 21(2)(d)",
    "DORA Art. 28",
  ];

  const existing = await db
    .select({ id: evidence.id })
    .from(evidence)
    .where(and(eq(evidence.clientId, clientId), eq(evidence.evidenceId, evidenceCode)))
    .limit(1);

  const values = {
    clientControlId: matchedClientControlId,
    description,
    framework: "ISO 27001 / NIS2 / DORA",
    type: "Vendor Audit Packet",
    status: "verified" as const,
    owner: approver,
    location: `/clients/${clientId}/questionnaire-exchange`,
    lastVerified: new Date(),
    expirationDate: nextReview,
    intervalDays: Number(row.review_cycle_days || 365),
    linkStatus: matchedClientControlId ? "linked" : "unlinked",
    frameworkMappings,
    linkDetail,
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    await db.update(evidence).set(values).where(eq(evidence.id, existing[0].id));
    return { evidenceId: evidenceCode, linkedControlCode, id: Number(existing[0].id) };
  }

  const [inserted] = await db
    .insert(evidence)
    .values({
      clientId,
      evidenceId: evidenceCode,
      ...values,
    })
    .returning({ id: evidence.id });

  return { evidenceId: evidenceCode, linkedControlCode, id: Number(inserted?.id || 0) };
}

async function isPaidEnterpriseBuyer(db: any): Promise<boolean> {
  const envTier = (process.env.INSTANCE_LICENSE_TIER || "").trim().toLowerCase();
  if (envTier === "enterprise" || envTier === "pro" || envTier === "professional" || envTier === "lifetime") {
    return true;
  }
  try {
    const res = await db.execute(sql`
      SELECT license_type FROM license_activations
      WHERE license_status = 'active'
        AND deleted_at IS NULL
        AND (expires_at IS NULL OR expires_at > NOW())
        AND LOWER(license_type) IN ('enterprise', 'pro', 'professional', 'lifetime')
      LIMIT 1
    `);
    const rows = (res as any).rows ?? res ?? [];
    return rows.length > 0;
  } catch {
    return false;
  }
}

async function loadWorkspaceSignals(db: any, clientId: number) {
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!client) throw new TRPCError({ code: "NOT_FOUND", message: "Workspace not found" });

  const ccRows = await db
    .select({ status: clientControls.status, framework: controls.framework })
    .from(clientControls)
    .leftJoin(controls, eq(clientControls.controlId, controls.id))
    .where(eq(clientControls.clientId, clientId));

  const policyRows = await db
    .select({ id: clientPolicies.id })
    .from(clientPolicies)
    .where(eq(clientPolicies.clientId, clientId));

  const riskRows = await db
    .select({ id: riskAssessments.id })
    .from(riskAssessments)
    .where(eq(riskAssessments.clientId, clientId));

  const vaultRes = await db.execute(sql`
    SELECT domain_key, answer, substantiation
    FROM supplier_answer_vault
    WHERE client_id = ${clientId}
  `);
  const vaultRows = (vaultRes as any).rows ?? vaultRes ?? [];
  const vaultByDomain: Record<string, { answer: "Yes" | "Partial" | "No" | "N/A"; substantiation: string }> = {};
  for (const r of vaultRows) {
    vaultByDomain[String(r.domain_key).toLowerCase()] = {
      answer: r.answer,
      substantiation: r.substantiation,
    };
  }

  const fwMap = new Map<string, { total: number; done: number }>();
  let implemented = 0;
  for (const r of ccRows) {
    const fw = r.framework || "General";
    const entry = fwMap.get(fw) || { total: 0, done: 0 };
    entry.total++;
    if (r.status === "implemented") {
      entry.done++;
      implemented++;
    }
    fwMap.set(fw, entry);
  }

  const frameworks = Array.from(fwMap.entries())
    .slice(0, 6)
    .map(([label, counts]) => ({
      label,
      readinessPct: counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0,
    }));

  const cleanSlug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
  return {
    client,
    domain: `${cleanSlug}.eu`,
    signals: {
      companyName: client.name,
      country: (client as any).country || "EU",
      totalControls: ccRows.length,
      implementedControls: implemented,
      policyCount: policyRows.length,
      riskCount: riskRows.length,
      frameworks,
      vaultByDomain,
    },
  };
}

/**
 * Resolves a certified sender's Ed25519 key fail-closed:
 * 1. Checks EU Trust Center Hub certified registry (`GET /api/v1/publishers/:kid/cert`)
 * 2. Checks explicitly pinned local certified senders (`certified_exchange_senders`)
 * 3. Recognizes this instance's own certified key (for same-instance / demo exchanges)
 * Returns null if the sender is NOT certified or has been revoked.
 */
async function resolveCertifiedPublisherKey(
  db: any,
  clientId: number,
  kid: string
): Promise<CertifiedPublisherRecord | null> {
  // 1. Check EU Trust Center Hub if configured
  const hubUrl = process.env.TRUST_CENTER_HUB_URL?.trim();
  if (hubUrl) {
    try {
      const res = await fetch(`${hubUrl.replace(/\/+$/, "")}/api/v1/publishers/${encodeURIComponent(kid)}/cert`);
      if (res.ok) {
        const data = (await res.json()) as any;
        if (data?.certified === true && data?.status === "active" && data?.publicJwk) {
          return {
            publisherId: String(data.publisherId),
            kid: String(data.publicJwk.kid),
            certified: true,
            status: "active",
            publicJwk: data.publicJwk,
            organizationName: data.organizationName,
          };
        }
        return null; // Explicitly revoked or uncertified
      }
    } catch {
      // Hub unreachable — fall through only to explicitly pinned certified keys
    }
  }

  // 2. Check explicitly pinned certified senders in local DB
  const pinnedRes = await db.execute(sql`
    SELECT publisher_id, kid, organization_name, public_jwk_json, certified
    FROM certified_exchange_senders
    WHERE client_id = ${clientId} AND kid = ${kid}
    LIMIT 1
  `);
  const pinnedRows = (pinnedRes as any).rows ?? pinnedRes ?? [];
  if (pinnedRows.length > 0 && pinnedRows[0].certified) {
    return {
      publisherId: pinnedRows[0].publisher_id,
      kid: pinnedRows[0].kid,
      certified: true,
      status: "active",
      publicJwk: JSON.parse(pinnedRows[0].public_jwk_json),
      organizationName: pinnedRows[0].organization_name,
    };
  }

  // 3. Same-instance certified key (e.g. testing/MSSP cross-workspace exchange on same certified host)
  if (kid === getInstanceKeyId()) {
    return {
      publisherId: getInstanceKeyId(),
      kid: getInstanceKeyId(),
      certified: true,
      status: "active",
      publicJwk: getPublicJwk(),
      organizationName: "Local Certified GRCompliance Instance",
    };
  }

  return null;
}

export function createQuestionnaireExchangeRouter(t: any, clientProcedure: any, publicProcedure?: any) {
  const pubProc = publicProcedure ?? t.procedure;
  return t.router({
    getOverview: clientProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }: { input: { clientId: number } }) => {
        const db = await getDb();
        await ensureExchangeTables(db);
        const paidBuyer = await isPaidEnterpriseBuyer(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId}
          ORDER BY updated_at DESC
        `);
        const rows = (exRes as any).rows ?? exRes ?? [];

        const vaultRes = await db.execute(sql`
          SELECT COUNT(*)::int AS cnt FROM supplier_answer_vault WHERE client_id = ${input.clientId}
        `);
        const vaultCount = Number(((vaultRes as any).rows ?? vaultRes)?.[0]?.cnt ?? 0);

        const vendorRows = await db
          .select({
            id: vendors.id,
            name: vendors.name,
            website: vendors.website,
            criticality: vendors.criticality,
            category: vendors.category,
          })
          .from(vendors)
          .where(eq(vendors.clientId, input.clientId));
        const vendorIdByName = new Map(
          vendorRows.map((v: any) => [String(v.name || "").trim().toLowerCase(), Number(v.id)])
        );

        const contactRows = await db
          .select({
            id: vendorContacts.id,
            vendorId: vendorContacts.vendorId,
            name: vendorContacts.name,
            email: vendorContacts.email,
            role: vendorContacts.role,
          })
          .from(vendorContacts)
          .where(eq(vendorContacts.clientId, input.clientId));
        const contactsByVendorId = new Map<
          number,
          Array<{ id: number; name: string; email: string; role: string }>
        >();
        for (const c of contactRows) {
          if (!c.email) continue;
          const list = contactsByVendorId.get(Number(c.vendorId)) || [];
          list.push({
            id: Number(c.id),
            name: String(c.name || ""),
            email: String(c.email),
            role: String(c.role || "Vendor Contact"),
          });
          contactsByVendorId.set(Number(c.vendorId), list);
        }

        // Load already-filed Evidence Repository records for TPRM Audit Packets
        const filedEvidenceByCode = new Map<string, { id: number; evidenceId: string; status: string }>();
        try {
          const evRows = await db
            .select({ id: evidence.id, evidenceId: evidence.evidenceId, status: evidence.status })
            .from(evidence)
            .where(eq(evidence.clientId, input.clientId));
          for (const ev of evRows) {
            if (String(ev.evidenceId || "").startsWith("EV-TPRM-")) {
              filedEvidenceByCode.set(String(ev.evidenceId), {
                id: Number(ev.id),
                evidenceId: String(ev.evidenceId),
                status: String(ev.status || "verified"),
              });
            }
          }
        } catch {
          // Non-blocking
        }

        const parsed = rows.map((r: any) => {
          const matchedVendorId =
            vendorIdByName.get(String(r.counterparty_name || "").trim().toLowerCase()) ?? null;
          const shortEx = String(r.exchange_id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
          const filedEvidence = filedEvidenceByCode.get(`EV-TPRM-${shortEx}`) ?? null;
          return {
          id: r.id,
          exchangeId: r.exchange_id,
          matchedVendorId,
          filedEvidence,
          vendorContacts: matchedVendorId ? contactsByVendorId.get(matchedVendorId) ?? [] : [],
          direction: r.direction as "outbound" | "inbound",
          counterpartyName: r.counterparty_name,
          counterpartyEmail: r.counterparty_email,
          counterpartyDomain: r.counterparty_domain,
          counterpartyKid: r.counterparty_kid,
          packId: r.pack_id,
          questions: JSON.parse(r.questions_json || "[]") as ExchangeQuestion[],
          answers: JSON.parse(r.answers_json || "[]") as ExchangeAnswerItem[],
          previousAnswers: JSON.parse(r.previous_answers_json || "[]") as ExchangeAnswerItem[],
          followups: JSON.parse(r.followups_json || "[]") as Array<{
            questionId: string;
            note: string;
            dueDate: string;
            resolved: boolean;
          }>,
          requestJws: r.request_jws,
          submissionMode: r.submission_mode,
          status: r.status,
          triage: (() => { try { return JSON.parse(r.triage_json || "{}"); } catch { return {}; } })(),
          evidenceProof: (() => { try { return JSON.parse(r.evidence_proof_json || "{}"); } catch { return {}; } })(),
          approvalDecision: r.approval_decision || null,
          approvalNotes: r.approval_notes || null,
          approvedBy: r.approved_by || null,
          approvedAt: r.approved_at || null,
          reviewCycleDays: Number(r.review_cycle_days || 365),
          nextReviewAt: r.next_review_at,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
        });

        const outbound = parsed.filter((x: any) => x.direction === "outbound");
        const inbound = parsed.filter((x: any) => x.direction === "inbound");

        // 1. Load DB-backed question packs (workspace custom/imported + global open-standard packs)
        const packRes = await db.execute(sql`
          SELECT * FROM exchange_question_packs
          WHERE client_id IS NULL OR client_id = ${input.clientId}
          ORDER BY (client_id IS NOT NULL) DESC, updated_at DESC, id ASC
        `);
        const packRows = (packRes as any).rows ?? packRes ?? [];
        const dbPacks = packRows.map((p: any) => {
          const qs = JSON.parse(p.questions_json || "[]") as ExchangeQuestion[];
          return {
            id: String(p.pack_key),
            label: String(p.label),
            description: String(p.description || ""),
            standardSource: String(p.standard_source || "Open Standard"),
            licenseName: String(p.license_name || "Public Domain"),
            attribution: String(p.attribution || ""),
            originType: String(p.origin_type || "open_standard") as
              | "open_standard"
              | "imported"
              | "custom"
              | "assessment_template",
            isWorkspaceOwned: p.client_id !== null && Number(p.client_id) === input.clientId,
            paidOnly: Boolean(p.paid_only),
            questionCount: qs.length,
            questions: qs,
          };
        });

        // 2. Also link existing workspace Assessment Templates (`vendor_assessment_templates`)
        let templatePacks: typeof dbPacks = [];
        try {
          const vatRows = await db
            .select()
            .from(vendorAssessmentTemplates)
            .where(eq(vendorAssessmentTemplates.clientId, input.clientId));
          templatePacks = vatRows
            .map((t: any) => {
              const content = (t.content ?? {}) as any;
              const rawQs: ExchangeQuestion[] = [];
              const seen = new Set<string>();
              const pushQ = (idRaw: string, domainRaw: string, textRaw: string, required = true) => {
                const qText = sanitizeExchangePlainText(textRaw, 500);
                if (qText.length < 5) return;
                const baseId =
                  String(idRaw || `TPL-${rawQs.length + 1}`)
                    .replace(/[^A-Za-z0-9_-]+/g, "-")
                    .slice(0, 30) || `TPL-${rawQs.length + 1}`;
                let uid = baseId;
                let n = 2;
                while (seen.has(uid)) uid = `${baseId.slice(0, 26)}-${n++}`;
                seen.add(uid);
                rawQs.push({
                  id: uid,
                  domain: sanitizeExchangePlainText(domainRaw || "Assessment Template", 120) || "General",
                  framework: sanitizeExchangePlainText(t.name || "Workspace Template", 64) || "Workspace Template",
                  question: qText,
                  required: required !== false,
                });
              };
              if (Array.isArray(content?.sections)) {
                for (const sec of content.sections) {
                  for (const q of Array.isArray(sec?.questions) ? sec.questions : []) {
                    if (q && q.enabled !== false) {
                      pushQ(q.controlId || q.id, sec.title || "General", q.text || q.question || "", q.required);
                    }
                  }
                }
              } else if (Array.isArray(content?.questions)) {
                for (const q of content.questions) {
                  pushQ(q.questionId || q.id, q.focusArea || q.category || "General", q.question || q.text || "", q.required);
                }
              }
              return {
                id: `vat_${t.id}`,
                label: `${t.name} (Assessment Template)`,
                description: t.description || "Workspace Assessment Template linked from Vendor Management.",
                standardSource: "Assessment Template",
                licenseName: "Workspace Template",
                attribution: "Your GRCompliance Assessment Templates",
                originType: "assessment_template" as const,
                isWorkspaceOwned: false,
                paidOnly: false,
                questionCount: rawQs.length,
                questions: rawQs,
              };
            })
            // Exclude tiny legacy <20-question stub templates so only real, substantive questionnaires appear
            .filter((p) => p.questionCount >= 20);
        } catch {
          templatePacks = [];
        }

        // 3. Load searchable DB Question Bank (global open-standard + workspace questions)
        const bankRes = await db.execute(sql`
          SELECT id, question_code, domain, framework, standard_source, license_name, question_text, required
          FROM exchange_question_bank
          WHERE client_id IS NULL OR client_id = ${input.clientId}
          ORDER BY standard_source ASC, question_code ASC
          LIMIT 500
        `);
        const bankRows = (bankRes as any).rows ?? bankRes ?? [];
        const questionBank = bankRows.map((b: any) => ({
          id: String(b.question_code),
          domain: String(b.domain),
          framework: String(b.framework),
          standardSource: String(b.standard_source),
          licenseName: String(b.license_name),
          question: String(b.question_text),
          required: Boolean(b.required),
        }));

        const registeredVendors = [...vendorRows]
          .sort((a: any, b: any) => String(a.name || "").localeCompare(String(b.name || "")))
          .map((v: any) => {
            const contacts = contactsByVendorId.get(Number(v.id)) ?? [];
            return {
              id: Number(v.id),
              name: String(v.name || ""),
              website: v.website ? String(v.website) : null,
              criticality: v.criticality ? String(v.criticality) : null,
              category: v.category ? String(v.category) : null,
              primaryEmail: contacts[0]?.email ?? "",
              contacts,
            };
          });

        return {
          paidBuyer,
          freeSupplierCap: FREE_BUYER_ACTIVE_SUPPLIER_CAP,
          activeOutboundCount: outbound.length,
          vaultCount,
          instanceKid: getInstanceKeyId(),
          vendors: registeredVendors,
          packs: [...dbPacks, ...templatePacks],
          questionBank,
          outbound,
          inbound,
        };
      }),

    /**
     * Imports a user's own questionnaire file (.xlsx, .xls, .csv, .txt, .json) —
     * e.g., a licensed CSA CAIQ v4 workbook, SIG, HECVAT, or internal spreadsheet —
     * and returns strictly sanitized ExchangeQuestion items for review & editing.
     */
    importQuestionnaireFile: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          filename: z.string().trim().min(1).max(200),
          fileBase64: z.string().min(4).max(14_000_000),
          defaultFramework: z.string().trim().max(64).optional(),
          defaultDomain: z.string().trim().max(120).optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const buf = Buffer.from(input.fileBase64, "base64");
        if (buf.length > 10 * 1024 * 1024) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "File exceeds 10MB limit." });
        }
        try {
          const result = parseImportedQuestionnaireFile(buf, input.filename, {
            framework: input.defaultFramework,
            domain: input.defaultDomain,
          });
          if (result.questions.length === 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "No valid questions could be detected in this file. Ensure it has a 'Question' or 'Consensus Assessment Questions' column.",
            });
          }
          return {
            ok: true,
            questions: result.questions,
            totalParsed: result.questions.length,
            detectedSheet: result.detectedSheet,
            detectedSource: result.detectedSource,
            sanitizedCount: result.sanitizedCount,
          };
        } catch (err: any) {
          if (err instanceof TRPCError) throw err;
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err?.message || "Failed to parse uploaded questionnaire file.",
          });
        }
      }),

    /**
     * Saves a tailored or user-imported questionnaire as a reusable Pack in PostgreSQL
     * and indexes its questions into the workspace Question Bank.
     */
    saveCustomPack: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          packKey: z.string().trim().max(96).optional(),
          label: z.string().trim().min(2).max(200),
          description: z.string().trim().max(500).optional(),
          standardSource: z.string().trim().max(120).optional(),
          originType: z.enum(["custom", "imported"]).default("custom"),
          questions: z.array(ExchangeQuestionSchema).min(1).max(500),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const slug =
          input.label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_|_$/g, "")
            .slice(0, 32) || "custom_pack";
        const packKey =
          input.packKey && input.packKey.startsWith(`ws_${input.clientId}_`) && input.packKey.length <= 64
            ? input.packKey
            : `ws_${input.clientId}_${slug}_${Date.now().toString(36)}`.slice(0, 64);
        const source = input.standardSource || (input.originType === "imported" ? "User-Imported" : "Custom Pack");
        const license =
          input.originType === "imported" ? "User-Owned / Licensed Import" : "Workspace Custom";

        await db.execute(sql`
          INSERT INTO exchange_question_packs (
            client_id, pack_key, label, description, standard_source,
            license_name, attribution, origin_type, paid_only, questions_json, updated_at
          ) VALUES (
            ${input.clientId}, ${packKey}, ${input.label},
            ${input.description || `${input.questions.length} tailored security questions.`},
            ${source}, ${license}, ${"Saved in your workspace Question Bank"},
            ${input.originType}, FALSE, ${JSON.stringify(input.questions)}, NOW()
          )
          ON CONFLICT (pack_key) DO UPDATE SET
            label = EXCLUDED.label,
            description = EXCLUDED.description,
            standard_source = EXCLUDED.standard_source,
            questions_json = EXCLUDED.questions_json,
            updated_at = NOW()
        `);

        // Also index questions into workspace question bank (up to first 100 to keep fast)
        for (const q of (input.questions as ExchangeQuestion[]).slice(0, 100)) {
          await db.execute(sql`
            INSERT INTO exchange_question_bank (
              client_id, question_code, domain, framework, standard_source,
              license_name, question_text, required
            ) VALUES (
              ${input.clientId}, ${q.id}, ${q.domain}, ${q.framework}, ${source},
              ${license}, ${q.question}, ${q.required}
            )
            ON CONFLICT (question_code, standard_source) DO NOTHING
          `);
        }

        return { ok: true, packKey, questionCount: input.questions.length };
      }),

    /**
     * Deletes a workspace-owned custom or imported question pack.
     */
    deleteCustomPack: clientProcedure
      .input(z.object({ clientId: z.number(), packKey: z.string().trim().min(1).max(96) }))
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);
        await db.execute(sql`
          DELETE FROM exchange_question_packs
          WHERE client_id = ${input.clientId} AND pack_key = ${input.packKey}
        `);
        return { ok: true };
      }),

    sendToSupplier: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          supplierName: z.string().trim().min(2).max(160),
          supplierEmail: z.string().trim().email().max(254),
          packId: z.string().trim().min(1).max(96).default("nis2_art21"),
          packLabel: z.string().trim().max(200).optional(),
          customQuestions: z.array(ExchangeQuestionSchema).min(1).max(500).optional(),
          reviewCycleDays: z.number().int().min(30).max(730).default(365),
          sendEmailInvite: z.boolean().default(true),
          triage: z
            .object({
              score: z.number().int().min(0).max(20),
              tier: z.string().max(32),
              summary: z.string().max(300).optional(),
              aiProcessing: z.number().int().min(0).max(2).optional(),
              regulatoryScope: z.number().int().min(0).max(3).optional(),
            })
            .optional(),
          evidenceProof: z
            .object({
              iso27001Verified: z.boolean().optional(),
              soc2Verified: z.boolean().optional(),
              penTestVerified: z.boolean().optional(),
              deltaApplied: z.boolean().optional(),
            })
            .optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);
        const paidBuyer = await isPaidEnterpriseBuyer(db);

        // Paywall enforcement: Free Forever buyers get 3 active suppliers
        const countRes = await db.execute(sql`
          SELECT COUNT(*)::int AS cnt FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND direction = 'outbound'
        `);
        const currentOutbound = Number(((countRes as any).rows ?? countRes)?.[0]?.cnt ?? 0);
        if (!paidBuyer && currentOutbound >= FREE_BUYER_ACTIVE_SUPPLIER_CAP) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `Free Forever accounts can track up to ${FREE_BUYER_ACTIVE_SUPPLIER_CAP} active suppliers. Upgrade to Enterprise (MSSP) for unlimited suppliers and automated annual re-reviews.`,
          });
        }

        // Resolve pack from PostgreSQL DB (never hardcoded)
        let resolvedPackLabel = input.packLabel || input.packId;
        let resolvedPackPaidOnly = false;
        let dbPackQuestions: ExchangeQuestion[] = [];

        const packRes = await db.execute(sql`
          SELECT label, paid_only, questions_json
          FROM exchange_question_packs
          WHERE pack_key = ${input.packId} AND (client_id IS NULL OR client_id = ${input.clientId})
          LIMIT 1
        `);
        const packRow = ((packRes as any).rows ?? packRes)?.[0];
        if (packRow) {
          resolvedPackLabel = input.packLabel || String(packRow.label);
          resolvedPackPaidOnly = Boolean(packRow.paid_only);
          dbPackQuestions = JSON.parse(packRow.questions_json || "[]") as ExchangeQuestion[];
        }

        if (!paidBuyer && resolvedPackPaidOnly) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "This enterprise compliance pack (e.g. EU DORA ICT) requires an Enterprise Buyer license.",
          });
        }

        const questions =
          input.customQuestions && input.customQuestions.length > 0
            ? input.customQuestions
            : dbPackQuestions;

        if (!questions || questions.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Please select or add at least one question before sending.",
          });
        }

        const pack = { label: resolvedPackLabel };

        const { client, domain } = await loadWorkspaceSignals(db, input.clientId);

        const signed = createSignedExchangeRequest({
          buyerOrgName: client.name,
          buyerDomain: domain,
          buyerCountry: (client as any).country || "EU",
          buyerTier: paidBuyer ? "enterprise" : "core_free",
          supplierName: input.supplierName,
          supplierEmail: input.supplierEmail,
          packId: input.packId,
          questions,
          reviewCycleDays: input.reviewCycleDays,
        });

        await db.execute(sql`
          INSERT INTO questionnaire_exchanges (
            client_id, exchange_id, nonce, direction,
            counterparty_name, counterparty_email, counterparty_domain, counterparty_kid,
            pack_id, questions_json, request_jws, submission_mode, status, review_cycle_days,
            triage_json, evidence_proof_json
          ) VALUES (
            ${input.clientId}, ${signed.envelope.exchangeId}, ${signed.envelope.nonce}, 'outbound',
            ${input.supplierName}, ${input.supplierEmail}, '', '',
            ${input.packId}, ${JSON.stringify(questions)}, ${signed.jws}, 'pending', 'sent', ${input.reviewCycleDays},
            ${JSON.stringify(input.triage || {})}, ${JSON.stringify(input.evidenceProof || {})}
          )
        `);

        // Optional certified relay to EU Trust Center Hub
        const hubUrl = process.env.TRUST_CENTER_HUB_URL?.trim();
        if (hubUrl) {
          try {
            const authJws = signPayloadJws({ action: "create_exchange", publisherId: signed.kid });
            await fetch(`${hubUrl.replace(/\/+$/, "")}/api/v1/exchanges`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authJws}`,
              },
              body: JSON.stringify({
                exchangeId: signed.envelope.exchangeId,
                requestJws: signed.jws,
                kid: signed.kid,
              }),
            });
          } catch {
            // Standalone mode continues cleanly via signed Exchange Code
          }
        }

        let emailSent = false;
        if (input.sendEmailInvite) {
          try {
            await sendEmail({
              to: input.supplierEmail,
              viralContext: "supplier",
              subject: `${client.name} sent you a Signed Security Questionnaire (GRCompliance)`,
              html: `
                <p>Hello ${input.supplierName},</p>
                <p><strong>${client.name}</strong> has sent you a cryptographically signed <strong>${pack.label}</strong> (${questions.length} questions).</p>
                <p><strong>Fastest way (3 minutes · €0 Free Forever):</strong> Paste the Signed Exchange Code below into your GRCompliance app under <em>Questionnaire Exchange → Incoming Requests</em> to auto-fill from your controls and reuse your answers for every future customer.</p>
                <pre style="background:#0f172a;color:#e2e8f0;padding:12px;border-radius:8px;font-size:11px;overflow:auto;">${signed.jws}</pre>
                <p style="font-size:12px;color:#64748b;">Verified Sender Key ID: ${signed.kid}</p>
              `,
            });
            emailSent = true;
          } catch {
            emailSent = false;
          }
        }

        await syncExchangeToVendorRegister(db, input.clientId, {
          supplierName: input.supplierName,
          exchangeStatus: "sent",
        });

        return {
          ok: true,
          exchangeId: signed.envelope.exchangeId,
          requestJws: signed.jws,
          senderKid: signed.kid,
          emailSent,
        };
      }),

    /**
     * Security Quarantine Preview Gate:
     * Strictly verifies the Ed25519 signature against a certified sender key
     * and validates strict allow-list schemas WITHOUT writing anything to the DB.
     */
    verifyIncomingCode: clientProcedure
      .input(z.object({ clientId: z.number(), requestJws: z.string().trim().min(20) }))
      .mutation(async ({ input }: { input: { clientId: number; requestJws: string } }) => {
        const db = await getDb();
        await ensureExchangeTables(db);

        const result = await verifyCertifiedExchangeRequest(input.requestJws, (kid) =>
          resolveCertifiedPublisherKey(db, input.clientId, kid)
        );

        if (!result.ok) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `[SECURITY BLOCKED: ${result.reason}] ${result.detail}`,
          });
        }

        return {
          verified: true,
          certifiedSender: {
            publisherId: result.cert.publisherId,
            kid: result.cert.kid,
            organizationName: result.envelope.buyer.organizationName,
            domain: result.envelope.buyer.domain,
            country: result.envelope.buyer.country,
            certifiedTier: result.envelope.buyer.certifiedTier,
          },
          exchangeId: result.envelope.exchangeId,
          packId: result.envelope.packId,
          expiresAt: result.envelope.expiresAt,
          questionCount: result.envelope.questions.length,
          questions: result.envelope.questions,
        };
      }),

    /**
     * Explicit Supplier Import (only after sender certification passes) +
     * 1-Click Auto-Fill from Verified Answer Vault & Live GRCompliance DB.
     */
    importVerifiedExchange: clientProcedure
      .input(z.object({ clientId: z.number(), requestJws: z.string().trim().min(20) }))
      .mutation(async ({ input, ctx }: { input: { clientId: number; requestJws: string }; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const verified = await verifyCertifiedExchangeRequest(input.requestJws, (kid) =>
          resolveCertifiedPublisherKey(db, input.clientId, kid)
        );
        if (!verified.ok) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `[SECURITY BLOCKED: ${verified.reason}] ${verified.detail}`,
          });
        }

        const { signals } = await loadWorkspaceSignals(db, input.clientId);
        const draftedAnswers = autoFillExchangeAnswers(verified.envelope.questions, signals);
        const vaultMatches = draftedAnswers.filter((a) => a.vaultMatched).length;

        await db.execute(sql`
          INSERT INTO questionnaire_exchanges (
            client_id, exchange_id, nonce, direction,
            counterparty_name, counterparty_email, counterparty_domain, counterparty_kid,
            pack_id, questions_json, answers_json, request_jws, submission_mode, status, review_cycle_days
          ) VALUES (
            ${input.clientId}, ${verified.envelope.exchangeId}, ${verified.envelope.nonce}, 'inbound',
            ${verified.envelope.buyer.organizationName}, ${verified.envelope.supplier.email},
            ${verified.envelope.buyer.domain}, ${verified.cert.kid},
            ${verified.envelope.packId}, ${JSON.stringify(verified.envelope.questions)},
            ${JSON.stringify(draftedAnswers)}, ${input.requestJws}, 'grc_live_backed', 'imported',
            ${verified.envelope.reviewCycleDays}
          )
          ON CONFLICT (client_id, exchange_id, direction) DO UPDATE SET
            answers_json = EXCLUDED.answers_json,
            updated_at = NOW()
        `);

        return {
          ok: true,
          exchangeId: verified.envelope.exchangeId,
          autoFilledCount: draftedAnswers.length,
          vaultMatches,
          answers: draftedAnswers,
        };
      }),

    /**
     * External (Non-GRCompliance) Customer Spreadsheet Import:
     * Lets a supplier upload ANY customer-sent Excel/CSV/CAIQ/SIG/JSON questionnaire,
     * sanitizes it fail-closed, and auto-fills every question from their live ISMS & Answer Vault.
     */
    importCustomerSpreadsheet: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          customerName: z.string().trim().max(160).optional().default(""),
          customerEmail: z.string().trim().email().optional().or(z.literal("")),
          filename: z.string().trim().min(1).max(200),
          fileBase64: z.string().min(4).max(14_000_000),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const buf = Buffer.from(input.fileBase64, "base64");
        if (buf.length > 10 * 1024 * 1024) {
          throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Spreadsheet exceeds 10MB limit." });
        }

        const parsed = parseImportedQuestionnaireFile(buf, input.filename, {});
        if (parsed.questions.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "No valid security questions could be detected in that file. Ensure the sheet contains a Question column.",
          });
        }

        const { signals } = await loadWorkspaceSignals(db, input.clientId);
        const draftedAnswers = autoFillExchangeAnswers(parsed.questions, signals);
        const vaultMatches = draftedAnswers.filter((a) => a.vaultMatched).length;

        const exchangeId = crypto.randomUUID();
        const nonce = crypto.randomBytes(16).toString("hex");
        const fallbackName = input.filename
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim() || "External Customer";
        const cleanCustomer = sanitizeExchangePlainText(
          (input.customerName || "").trim() || fallbackName,
          160
        );
        const customerEmail = (input.customerEmail || "").trim().toLowerCase();
        const emailDomain = customerEmail.includes("@") ? customerEmail.split("@")[1] : "";
        const sourceTag = `External Excel (${parsed.detectedSheet})`;

        await db.execute(sql`
          INSERT INTO questionnaire_exchanges (
            client_id, exchange_id, nonce, direction,
            counterparty_name, counterparty_email, counterparty_domain, counterparty_kid,
            pack_id, questions_json, answers_json, request_jws, submission_mode, status, review_cycle_days
          ) VALUES (
            ${input.clientId}, ${exchangeId}, ${nonce}, 'inbound',
            ${cleanCustomer}, ${customerEmail}, ${emailDomain || sourceTag}, ${"external-spreadsheet"},
            ${parsed.detectedSource.slice(0, 64)}, ${JSON.stringify(parsed.questions)},
            ${JSON.stringify(draftedAnswers)}, ${""}, 'external_spreadsheet', 'imported', 365
          )
        `);

        return {
          ok: true,
          exchangeId,
          customerName: cleanCustomer,
          detectedSheet: parsed.detectedSheet,
          detectedSource: parsed.detectedSource,
          questionCount: parsed.questions.length,
          autoFilledCount: draftedAnswers.length,
          vaultMatches,
          sanitizedCount: parsed.sanitizedCount,
          answers: draftedAnswers,
        };
      }),

    /**
     * Saves in-progress edits on an Incoming Customer Questionnaire and updates
     * the Verified Answer Vault without exporting or marking it submitted yet,
     * so teams can review and collaborate with management before exporting.
     */
    saveInboundAnswers: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          answers: z.array(
            z.object({
              questionId: z.string().trim().min(1).max(64),
              answer: z.enum(["Yes", "Partial", "No", "N/A"]),
              substantiation: z.string().max(2000).optional().default(""),
              evidenceSource: z.string().max(300).optional().default("GRCompliance ISMS"),
              liveBacked: z.boolean().optional().default(false),
              vaultMatched: z.boolean().optional(),
            })
          ),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT questions_json FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Incoming questionnaire not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const cleanAnswers: ExchangeAnswerItem[] = input.answers.map((a: any) => ({
          questionId: String(a.questionId || ""),
          answer: a.answer || "Partial",
          substantiation: sanitizeExchangePlainText(String(a.substantiation || ""), 1500),
          evidenceSource:
            sanitizeExchangePlainText(String(a.evidenceSource || "GRCompliance ISMS"), 240) ||
            "GRCompliance ISMS",
          liveBacked: Boolean(a.liveBacked),
          vaultMatched: a.vaultMatched ? true : undefined,
        }));

        const qDomainById = new Map(questions.map((q) => [q.id, q.domain]));
        const savedDomains = new Set<string>();
        for (const ans of cleanAnswers) {
          const domain = qDomainById.get(ans.questionId);
          if (domain && ans.substantiation && ans.substantiation.trim().length >= 5) {
            const domainKey = domain.toLowerCase();
            savedDomains.add(domainKey);
            await db.execute(sql`
              INSERT INTO supplier_answer_vault (client_id, domain_key, answer, substantiation, updated_at)
              VALUES (${input.clientId}, ${domainKey}, ${ans.answer}, ${ans.substantiation}, NOW())
              ON CONFLICT (client_id, domain_key) DO UPDATE SET
                answer = EXCLUDED.answer,
                substantiation = EXCLUDED.substantiation,
                updated_at = NOW()
            `);
          }
        }

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(cleanAnswers)},
              updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
        `);

        return {
          ok: true,
          savedCount: cleanAnswers.length,
          vaultSavedCount: savedDomains.size,
        };
      }),

    /**
     * Exports a completed Incoming Customer Questionnaire (including external Excel/CAIQ/SIG uploads)
     * as a clean, audit-ready .xlsx workbook to email straight back to the customer.
     */
    exportCompletedSpreadsheet: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          answers: z
            .array(
              z.object({
                questionId: z.string().trim().min(1).max(64),
                answer: z.enum(["Yes", "Partial", "No", "N/A"]),
                substantiation: z.string().max(2000).optional().default(""),
                evidenceSource: z.string().max(300).optional().default("GRCompliance ISMS"),
                liveBacked: z.boolean().optional().default(false),
                vaultMatched: z.boolean().optional(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Incoming questionnaire not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const rawAnswers =
          input.answers && input.answers.length > 0
            ? input.answers
            : (JSON.parse(row.answers_json || "[]") as ExchangeAnswerItem[]);
        const finalAnswers: ExchangeAnswerItem[] = rawAnswers.map((a: any) => ({
          questionId: String(a.questionId || ""),
          answer: a.answer || "Partial",
          substantiation: sanitizeExchangePlainText(String(a.substantiation || ""), 1500),
          evidenceSource: sanitizeExchangePlainText(String(a.evidenceSource || "GRCompliance ISMS"), 240) || "GRCompliance ISMS",
          liveBacked: Boolean(a.liveBacked),
          vaultMatched: a.vaultMatched ? true : undefined,
        }));

        const qDomainById = new Map(questions.map((q) => [q.id, q.domain]));
        for (const ans of finalAnswers) {
          const domain = qDomainById.get(ans.questionId);
          if (domain && ans.substantiation && ans.substantiation.trim().length >= 5) {
            await db.execute(sql`
              INSERT INTO supplier_answer_vault (client_id, domain_key, answer, substantiation, updated_at)
              VALUES (${input.clientId}, ${domain.toLowerCase()}, ${ans.answer}, ${ans.substantiation}, NOW())
              ON CONFLICT (client_id, domain_key) DO UPDATE SET
                answer = EXCLUDED.answer,
                substantiation = EXCLUDED.substantiation,
                updated_at = NOW()
            `);
          }
        }

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(finalAnswers)},
              status = CASE WHEN status = 'imported' THEN 'submitted' ELSE status END,
              updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
        `);

        const { client } = await loadWorkspaceSignals(db, input.clientId);
        const answerById = new Map(finalAnswers.map((a) => [a.questionId, a]));
        const safeExcelCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

        const sheetRows = questions.map((q) => {
          const a = answerById.get(q.id);
          return {
            "Question ID": safeExcelCell(q.id),
            Domain: safeExcelCell(q.domain),
            "Framework / Control": safeExcelCell(q.framework),
            Question: safeExcelCell(q.question),
            Answer: a?.answer || "Partial",
            "Substantiation & Evidence": safeExcelCell(a?.substantiation || ""),
            "Evidence Source": safeExcelCell(a?.evidenceSource || "GRCompliance ISMS"),
            "Live ISMS Backed": a?.liveBacked ? "Yes" : "No",
          };
        });

        const liveBackedCount = finalAnswers.filter((a) => a.liveBacked).length;
        const summaryRows = [
          { Field: "Responding Organization", Value: client.name },
          { Field: "Customer", Value: String(row.counterparty_name || "") },
          { Field: "Questionnaire Source", Value: String(row.pack_id || "Customer Questionnaire") },
          { Field: "Exported At (UTC)", Value: new Date().toISOString() },
          { Field: "Total Questions Answered", Value: questions.length },
          { Field: "Live ISMS-Backed Answers", Value: liveBackedCount },
          { Field: "Publisher Ed25519 Key ID", Value: getInstanceKeyId() },
        ];

        const wb = XLSX.utils.book_new();
        const wsAnswers = XLSX.utils.json_to_sheet(sheetRows);
        wsAnswers["!cols"] = [
          { wch: 16 },
          { wch: 30 },
          { wch: 22 },
          { wch: 65 },
          { wch: 12 },
          { wch: 65 },
          { wch: 28 },
          { wch: 16 },
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        wsSummary["!cols"] = [{ wch: 28 }, { wch: 52 }];

        XLSX.utils.book_append_sheet(wb, wsAnswers, "Completed Answers");
        XLSX.utils.book_append_sheet(wb, wsSummary, "Verification Summary");

        const fileBase64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
        const safeCustomer = String(row.counterparty_name || "customer")
          .replace(/[^a-z0-9_-]+/gi, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40);
        const filename = `GRCompliance-Completed-${safeCustomer || "Questionnaire"}.xlsx`;

        return {
          ok: true,
          filename,
          fileBase64,
          answeredCount: questions.length,
          liveBackedCount,
        };
      }),

    /**
     * Delivers a completed Incoming Customer Questionnaire back to the customer via email
     * with the 2-sheet Completed Excel (.xlsx) workbook attached + Executive Summary Cover Email.
     * Falls back cleanly with downloadable .xlsx + mailto text when SMTP is not configured.
     */
    deliverInboundToCustomer: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          recipientEmail: z.string().trim().email().max(254),
          ccEmails: z.string().trim().max(500).optional().default(""),
          subject: z.string().trim().min(3).max(240),
          coverMessage: z.string().trim().min(10).max(8000),
          answers: z
            .array(
              z.object({
                questionId: z.string().trim().min(1).max(64),
                answer: z.enum(["Yes", "Partial", "No", "N/A"]),
                substantiation: z.string().max(2000).optional().default(""),
                evidenceSource: z.string().max(300).optional().default("GRCompliance ISMS"),
                liveBacked: z.boolean().optional().default(false),
                vaultMatched: z.boolean().optional(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Incoming questionnaire not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const rawAnswers =
          input.answers && input.answers.length > 0
            ? input.answers
            : (JSON.parse(row.answers_json || "[]") as ExchangeAnswerItem[]);
        const finalAnswers: ExchangeAnswerItem[] = rawAnswers.map((a: any) => ({
          questionId: String(a.questionId || ""),
          answer: a.answer || "Partial",
          substantiation: sanitizeExchangePlainText(String(a.substantiation || ""), 1500),
          evidenceSource:
            sanitizeExchangePlainText(String(a.evidenceSource || "GRCompliance ISMS"), 240) ||
            "GRCompliance ISMS",
          liveBacked: Boolean(a.liveBacked),
          vaultMatched: a.vaultMatched ? true : undefined,
        }));

        const { client } = await loadWorkspaceSignals(db, input.clientId);
        const answerById = new Map(finalAnswers.map((a) => [a.questionId, a]));
        const safeExcelCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

        const sheetRows = questions.map((q) => {
          const a = answerById.get(q.id);
          return {
            "Question ID": safeExcelCell(q.id),
            Domain: safeExcelCell(q.domain),
            "Framework / Control": safeExcelCell(q.framework),
            Question: safeExcelCell(q.question),
            Answer: a?.answer || "Partial",
            "Substantiation & Evidence": safeExcelCell(a?.substantiation || ""),
            "Evidence Source": safeExcelCell(a?.evidenceSource || "GRCompliance ISMS"),
            "Live ISMS Backed": a?.liveBacked ? "Yes" : "No",
          };
        });

        const yesCnt = finalAnswers.filter((a) => a.answer === "Yes").length;
        const partialCnt = finalAnswers.filter((a) => a.answer === "Partial").length;
        const noCnt = finalAnswers.filter((a) => a.answer === "No").length;
        const liveBackedCount = finalAnswers.filter((a) => a.liveBacked).length;

        const summaryRows = [
          { Field: "Responding Organization", Value: client.name },
          { Field: "Customer", Value: String(row.counterparty_name || "") },
          { Field: "Recipient Email", Value: input.recipientEmail },
          { Field: "Questionnaire Source", Value: String(row.pack_id || "Customer Questionnaire") },
          { Field: "Delivered At (UTC)", Value: new Date().toISOString() },
          { Field: "Total Questions Answered", Value: questions.length },
          { Field: "Summary Breakdown", Value: `Yes: ${yesCnt} | Partial: ${partialCnt} | No: ${noCnt}` },
          { Field: "Live ISMS-Backed Answers", Value: liveBackedCount },
          { Field: "Management Approval", Value: String(row.approval_decision || "Pending / Self-Reviewed") },
          { Field: "Publisher Ed25519 Key ID", Value: getInstanceKeyId() },
        ];

        const wb = XLSX.utils.book_new();
        const wsAnswers = XLSX.utils.json_to_sheet(sheetRows);
        wsAnswers["!cols"] = [
          { wch: 16 },
          { wch: 30 },
          { wch: 22 },
          { wch: 65 },
          { wch: 12 },
          { wch: 65 },
          { wch: 28 },
          { wch: 16 },
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        wsSummary["!cols"] = [{ wch: 28 }, { wch: 52 }];
        XLSX.utils.book_append_sheet(wb, wsAnswers, "Completed Answers");
        XLSX.utils.book_append_sheet(wb, wsSummary, "Verification Summary");

        const xlsxBuffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
        const fileBase64 = xlsxBuffer.toString("base64");
        const safeCustomer = String(row.counterparty_name || "customer")
          .replace(/[^a-z0-9_-]+/gi, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40);
        const filename = `GRCompliance-Completed-${safeCustomer || "Questionnaire"}.xlsx`;

        const escHtml = (s: string) =>
          s
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        const coverHtml = escHtml(input.coverMessage).replace(/\r?\n/g, "<br/>");
        const html = `
          <div style="font-family:Inter,Arial,sans-serif;max-width:640px;color:#0f172a;line-height:1.55;">
            <div style="background:#001A33;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#34d399;font-weight:700;">Security Questionnaire Response</div>
              <div style="font-size:18px;font-weight:700;margin-top:4px;">${escHtml(client.name)}</div>
            </div>
            <div style="border:1px solid #e2e8f0;border-top:none;padding:20px 22px;border-radius:0 0 10px 10px;background:#ffffff;">
              <p style="font-size:13px;margin:0 0 16px 0;">${coverHtml}</p>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;font-size:12px;margin-bottom:14px;">
                <strong>Executive Summary (${questions.length} Questions):</strong><br/>
                Yes: <strong>${yesCnt}</strong> &middot; Partial: <strong>${partialCnt}</strong> &middot; No: <strong>${noCnt}</strong> &middot; Live ISMS-Backed: <strong>${liveBackedCount}</strong><br/>
                Attached Workbook: <code>${escHtml(filename)}</code>
              </div>
            </div>
          </div>
        `;

        const ccList = String(input.ccEmails || "")
          .split(/[,;]+/)
          .map((e) => e.trim())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

        let emailSent = false;
        let emailSimulated = false;
        try {
          const mailRes = await sendEmail({
            to: input.recipientEmail,
            ...(ccList.length > 0 ? { cc: ccList } : {}),
            subject: input.subject,
            html,
            text: input.coverMessage,
            replyTo: String(ctx.user?.email || "") || undefined,
            attachments: [
              {
                filename,
                content: xlsxBuffer,
                contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              },
            ],
            clientId: input.clientId,
            viralContext: "supplier",
          });
          emailSimulated = Boolean(mailRes?.messageId && String(mailRes.messageId).startsWith("simulated-"));
          emailSent = Boolean(mailRes?.success && !emailSimulated);
        } catch {
          emailSent = false;
        }

        const deliveryNote = `Delivered completed workbook (${filename}) to ${input.recipientEmail} on ${new Date().toISOString().slice(0, 10)}${emailSent ? " via email" : " (exported for manual email)"}.`;
        const mergedNotes = [String(row.approval_notes || "").trim(), deliveryNote]
          .filter(Boolean)
          .join("\n")
          .slice(0, 4000);

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(finalAnswers)},
              counterparty_email = ${input.recipientEmail},
              status = 'submitted',
              approval_notes = ${mergedNotes},
              updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
        `);

        return {
          ok: true,
          emailSent,
          emailSimulated,
          filename,
          fileBase64,
          recipientEmail: input.recipientEmail,
          subject: input.subject,
          coverMessage: input.coverMessage,
          answeredCount: questions.length,
        };
      }),

    /**
     * Supplier submits signed Live-Backed answers back to the Buyer and saves
     * every answer into the Verified Answer Vault ("Answer Once, Reuse Forever").
     */
    submitSupplierAnswers: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          answers: z.array(ExchangeAnswerItemSchema).min(1),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Inbound exchange not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const qDomainById = new Map(questions.map((q) => [q.id, q.domain]));

        // Save every answer into Verified Answer Vault for future customer reuse
        for (const ans of input.answers as ExchangeAnswerItem[]) {
          const domain = qDomainById.get(ans.questionId);
          if (domain) {
            await db.execute(sql`
              INSERT INTO supplier_answer_vault (client_id, domain_key, answer, substantiation, updated_at)
              VALUES (${input.clientId}, ${domain.toLowerCase()}, ${ans.answer}, ${ans.substantiation}, NOW())
              ON CONFLICT (client_id, domain_key) DO UPDATE SET
                answer = EXCLUDED.answer,
                substantiation = EXCLUDED.substantiation,
                updated_at = NOW()
            `);
          }
        }

        const { client, domain } = await loadWorkspaceSignals(db, input.clientId);
        const signedResp = createSignedExchangeResponse({
          exchangeId: row.exchange_id,
          nonce: row.nonce,
          mode: "grc_live_backed",
          supplierOrgName: client.name,
          supplierDomain: domain,
          answers: input.answers,
        });

        // Mark any open follow-ups as resolved
        const followups = JSON.parse(row.followups_json || "[]").map((f: any) => ({
          ...f,
          resolved: true,
        }));

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(input.answers)},
              followups_json = ${JSON.stringify(followups)},
              response_jws = ${signedResp.jws},
              submission_mode = 'grc_live_backed',
              status = 'submitted',
              updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
        `);

        // If the Buyer is on the same instance, deliver the verified signed response immediately
        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(input.answers)},
              followups_json = ${JSON.stringify(followups)},
              response_jws = ${signedResp.jws},
              counterparty_kid = ${signedResp.kid},
              counterparty_domain = ${domain},
              submission_mode = 'grc_live_backed',
              status = 'submitted',
              updated_at = NOW()
          WHERE exchange_id = ${input.exchangeId} AND direction = 'outbound'
        `);

        // Relay signed response via EU Trust Center Hub if configured
        const hubUrl = process.env.TRUST_CENTER_HUB_URL?.trim();
        if (hubUrl) {
          try {
            const authJws = signPayloadJws({ action: "submit_exchange_response", publisherId: signedResp.kid });
            await fetch(
              `${hubUrl.replace(/\/+$/, "")}/api/v1/exchanges/${encodeURIComponent(input.exchangeId)}/response`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${authJws}` },
                body: JSON.stringify({ responseJws: signedResp.jws, kid: signedResp.kid }),
              }
            );
          } catch {
            // Standalone fallback uses signed responseJws
          }
        }

        return {
          ok: true,
          exchangeId: input.exchangeId,
          responseJws: signedResp.jws,
          vaultSavedCount: input.answers.length,
        };
      }),

    /**
     * Buyer ingests a signed Supplier Response JWS (offline/cross-instance)
     * with strict Ed25519 + exchangeId + nonce replay verification.
     */
    ingestSupplierResponse: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          responseJws: z.string().trim().min(20),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId}
          ORDER BY (direction = 'outbound') DESC
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Questionnaire exchange not found" });

        const verified = await verifyCertifiedExchangeResponse(
          input.responseJws,
          { exchangeId: row.exchange_id, nonce: row.nonce },
          (kid) => resolveCertifiedPublisherKey(db, input.clientId, kid)
        );
        if (!verified.ok) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `[SECURITY BLOCKED: ${verified.reason}] ${verified.detail}`,
          });
        }

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(verified.envelope.answers)},
              response_jws = ${input.responseJws},
              counterparty_kid = ${verified.cert.kid},
              counterparty_domain = ${verified.envelope.supplier.domain},
              submission_mode = ${verified.envelope.mode},
              status = 'submitted',
              updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'outbound'
        `);

        await syncExchangeToVendorRegister(db, input.clientId, {
          supplierName: row.counterparty_name,
          supplierDomain: verified.envelope.supplier.domain,
          answers: verified.envelope.answers,
          exchangeStatus: "submitted",
          submissionMode: verified.envelope.mode,
        });

        return { ok: true, mode: verified.envelope.mode, answerCount: verified.envelope.answers.length };
      }),

    /**
     * Buyer Review Actions: Accept, Flag Per-Question Follow-Up, or Trigger
     * Delta-Only Annual Re-Review.
     */
    reviewSubmission: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          action: z.enum([
            "accept",
            "conditionally_approve",
            "reject",
            "request_followup",
            "trigger_rereview",
          ]),
          approvalNotes: z.string().trim().max(4000).optional(),
          flaggedItems: z
            .array(
              z.object({
                questionId: z.string().trim().min(1).max(64),
                reason: z.string().trim().min(1).max(1500),
                severity: z.enum(["High", "Medium", "Low"]).optional(),
                dueDate: z.string().trim().max(32).optional(),
                vendorAnswer: z.string().trim().max(32).optional(),
                vendorSubstantiation: z.string().trim().max(1500).optional(),
              })
            )
            .max(100)
            .optional(),
          followupQuestionId: z.string().optional(),
          followupNote: z.string().max(4000).optional(),
          followupDueDate: z.string().optional(),
          followupSeverity: z.enum(["High", "Medium", "Low"]).optional(),
          recipientEmail: z.string().trim().email().max(254).optional(),
          ccEmails: z.string().trim().max(500).optional(),
          emailSubject: z.string().trim().max(240).optional(),
          emailBodyHtml: z.string().max(30000).optional(),
          sendEmailAlert: z.boolean().default(true),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId}
          ORDER BY (direction = 'outbound') DESC
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Questionnaire exchange not found" });

        if (
          input.action === "accept" ||
          input.action === "conditionally_approve" ||
          input.action === "reject"
        ) {
          const nextReview =
            input.action === "reject"
              ? null
              : new Date(Date.now() + Number(row.review_cycle_days || 365) * 86_400_000);
          const newStatus =
            input.action === "accept"
              ? "accepted"
              : input.action === "conditionally_approve"
                ? "conditionally_approved"
                : "rejected";
          const decisionLabel =
            input.action === "accept"
              ? "Approved"
              : input.action === "conditionally_approve"
                ? "Conditionally Approved"
                : "Rejected";
          const approver = String(ctx.user?.email || "Compliance Admin");
          const flaggedList = Array.isArray(input.flaggedItems) ? input.flaggedItems : [];
          const itemizedSummary =
            flaggedList.length > 0
              ? flaggedList
                  .map(
                    (it: any, i: number) =>
                      `${i + 1}. [${it.questionId}${it.vendorAnswer ? ` · Vendor: ${it.vendorAnswer}` : ""}] ${it.reason}${it.dueDate ? ` (Due ${it.dueDate})` : ""}`
                  )
                  .join("\n")
              : "";
          const notes =
            [input.approvalNotes?.trim(), itemizedSummary].filter(Boolean).join("\n\n").slice(0, 4000) ||
            (input.action === "accept"
              ? "Assessment reviewed and approved."
              : input.action === "conditionally_approve"
                ? "Conditionally approved pending closure of open CAPA remediation items."
                : "Supplier rejected due to unacceptable residual security risk.");

          const targetEmail = String(input.recipientEmail || row.counterparty_email || "").trim();
          const ccList = String(input.ccEmails || "")
            .split(/[,;]+/)
            .map((e) => e.trim())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

          // For Conditional Approval with itemized conditions, also open tracked PoAM findings
          let updatedFollowups = JSON.parse(row.followups_json || "[]");
          let replyUrl: string | undefined;
          let conditionalReplyToken: string | undefined;
          if (input.action === "conditionally_approve" && flaggedList.length > 0) {
            const nowIso = new Date().toISOString();
            const replyToken = crypto.randomBytes(24).toString("hex");
            conditionalReplyToken = replyToken;
            const replyExpiresAt = new Date(Date.now() + 60 * 86_400_000);
            replyUrl = publicAppUrl(`/portal/mitigation/${replyToken}`, ctx?.req);
            const firstFindingId = `CAPA-${Date.now().toString(36).toUpperCase()}-1`;

            await db.execute(sql`
              INSERT INTO mitigation_reply_tokens (
                token, client_id, exchange_id, finding_id, vendor_email, buyer_email, expires_at
              ) VALUES (
                ${replyToken}, ${input.clientId}, ${input.exchangeId}, ${firstFindingId},
                ${targetEmail}, ${approver}, ${replyExpiresAt}
              )
            `);

            flaggedList.forEach((it: any, idx: number) => {
              const fId = idx === 0 ? firstFindingId : `CAPA-${Date.now().toString(36).toUpperCase()}-${idx + 1}`;
              const itemDue =
                it.dueDate ||
                input.followupDueDate ||
                new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
              const itemSev = it.severity || input.followupSeverity || "High";
              updatedFollowups.push({
                id: fId,
                questionId: it.questionId,
                severity: itemSev,
                note: `[Conditional Approval Condition] ${it.reason}`,
                dueDate: itemDue,
                recipientEmail: targetEmail,
                ccEmails: ccList,
                emailSubject: input.emailSubject || `Conditional Approval — Action Required (${flaggedList.length} Conditions)`,
                replyToken,
                replyUrl,
                status: "open",
                resolved: false,
                mitigationPlan: "",
                messages: [
                  {
                    id: `MSG-${Date.now().toString(36)}-${idx}`,
                    senderRole: "buyer",
                    senderName: approver,
                    body: `[Conditional Approval · ${it.questionId}] ${it.reason}`,
                    createdAt: nowIso,
                  },
                ],
                updatedAt: nowIso,
              });
            });
          }

          await db.execute(sql`
            UPDATE questionnaire_exchanges
            SET status = ${newStatus},
                approval_decision = ${decisionLabel},
                approval_notes = ${notes},
                approved_by = ${approver},
                approved_at = NOW(),
                followups_json = ${JSON.stringify(updatedFollowups)},
                next_review_at = ${nextReview},
                updated_at = NOW()
            WHERE exchange_id = ${input.exchangeId}
          `);
          if (row.direction === "outbound") {
            await syncExchangeToVendorRegister(db, input.clientId, {
              supplierName: row.counterparty_name,
              supplierDomain: row.counterparty_domain,
              answers: JSON.parse(row.answers_json || "[]"),
              exchangeStatus: newStatus,
            });
          }

          // Interop #1: Record formal Risk Register exception on Conditional Approval or Rejection
          if (input.action === "conditionally_approve" || input.action === "reject") {
            const shortEx = String(row.exchange_id).replace(/-/g, "").slice(0, 8).toUpperCase();
            const decisionAssessmentId = `VEX-${shortEx}-DECISION`.slice(0, 48);
            const existingDec = await db
              .select({ id: riskAssessments.id })
              .from(riskAssessments)
              .where(
                and(
                  eq(riskAssessments.clientId, input.clientId),
                  eq(riskAssessments.assessmentId, decisionAssessmentId)
                )
              )
              .limit(1);
            const isReject = input.action === "reject";
            const payload = {
              title: `[Vendor ${decisionLabel}] ${row.counterparty_name}`.slice(0, 250),
              category: "Supply Chain / TPRM",
              assessmentDate: new Date(),
              assessor: approver,
              method: "Qualitative",
              threatDescription: `Formal TPRM decision (${decisionLabel}) for ${row.counterparty_name} (${row.counterparty_email}).`,
              vulnerabilityDescription: notes,
              likelihood: isReject ? "High" : "Medium",
              impact: isReject ? "High" : "Medium",
              inherentRisk: isReject ? "High" : "Medium",
              inherentScore: isReject ? 16 : 9,
              residualRisk: isReject ? "High" : "Medium",
              residualScore: isReject ? 16 : 6,
              treatmentOption: isReject ? "Avoid" : "Accept",
              status: (isReject ? "reviewed" : "accepted") as "reviewed" | "accepted",
              notes: `${decisionLabel} by ${approver} on ${new Date().toISOString().slice(0, 10)}: ${notes}`,
              reviewDueDate: nextReview ?? new Date(Date.now() + 180 * 86_400_000),
              nextReviewDate: nextReview ?? new Date(Date.now() + 180 * 86_400_000),
            };
            if (existingDec.length > 0) {
              await db
                .update(riskAssessments)
                .set(payload)
                .where(eq(riskAssessments.id, existingDec[0].id));
            } else {
              await db.insert(riskAssessments).values({
                clientId: input.clientId,
                assessmentId: decisionAssessmentId,
                ...payload,
              });
            }
          }

          // Interop #3: Auto-file Approved / Conditionally Approved Audit Packet to Evidence Repository & Supplier Controls
          let filedEvidenceId: string | null = null;
          if (input.action === "accept" || input.action === "conditionally_approve") {
            try {
              const filed = await fileExchangeAuditPacketToEvidence(db, {
                clientId: input.clientId,
                row: {
                  ...row,
                  approval_decision: decisionLabel,
                  approval_notes: notes,
                  approved_by: approver,
                  next_review_at: nextReview,
                },
                approver,
              });
              filedEvidenceId = filed.evidenceId;
            } catch {
              // Non-blocking evidence filing
            }
          }

          // Send point-by-point Conditional Approval or Rejection email if composed
          let emailSent = false;
          let emailSimulated = false;
          let emailBodyText = "";
          const emailSubject =
            input.emailSubject?.trim() ||
            (input.action === "conditionally_approve"
              ? `Conditionally Approved: Security Questionnaire Review (${flaggedList.length || 1} Condition(s))`
              : `Security Assessment Decision: Not Approved (${flaggedList.length || 1} Critical Finding(s))`);

          if (
            (input.action === "conditionally_approve" || input.action === "reject") &&
            input.emailBodyHtml &&
            targetEmail
          ) {
            const rawBodyHtml = String(input.emailBodyHtml)
              .replace(/<script[\s\S]*?<\/script>/gi, "")
              .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
              .replace(/javascript:/gi, "");
            const replyButtonHtml = replyUrl
              ? `
                <div style="margin:20px 0;padding:14px 16px;background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;">
                  <p style="margin:0 0 10px 0;font-size:13px;color:#78350f;"><strong>Submit Evidence &amp; Close Your Conditional Approval Items (No Account Required):</strong></p>
                  <a href="${replyUrl}" style="display:inline-block;background:#d97706;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">Submit Conditional Remediation Plan &rarr;</a>
                  <p style="margin:8px 0 0 0;font-size:11px;color:#475569;">Direct link: ${replyUrl}</p>
                </div>
              `
              : "";
            const safeBodyHtml = `${rawBodyHtml}\n${replyButtonHtml}`;
            emailBodyText = `${rawBodyHtml
              .replace(/<br\s*\/?>/gi, "\n")
              .replace(/<\/p>/gi, "\n\n")
              .replace(/<li[^>]*>/gi, "- ")
              .replace(/<\/li>/gi, "\n")
              .replace(/<[^>]+>/g, "")
              .replace(/&nbsp;/g, " ")
              .replace(/&amp;/g, "&")
              .replace(/\n{3,}/g, "\n\n")
              .trim()}${replyUrl ? `\n\nSubmit Conditional Remediation Plan:\n${replyUrl}` : ""}`;

            if (input.sendEmailAlert !== false) {
              try {
                const sendRes = await sendEmail({
                  clientId: input.clientId,
                  to: targetEmail,
                  ...(ccList.length > 0 ? { cc: ccList } : {}),
                  ...(conditionalReplyToken ? { replyTo: buildTokenizedReplyTo(conditionalReplyToken) } : {}),
                  headers: buildThreadHeaders({ exchangeId: input.exchangeId, replyToken: conditionalReplyToken }),
                  viralContext: "supplier",
                  subject: emailSubject,
                  text: emailBodyText,
                  html: safeBodyHtml,
                });
                emailSimulated = String(sendRes?.messageId || "").startsWith("simulated-");
                emailSent = Boolean(sendRes?.success && !emailSimulated);
              } catch {
                emailSent = false;
              }
            }
          }

          safeDispatchWebhookEvent(input.clientId, "vendor.decision.recorded", {
            vendorName: String(row.counterparty_name || "Supplier"),
            decision: decisionLabel,
            approver,
            flaggedCount: flaggedList.length,
            summary: notes.slice(0, 260),
            actionUrl: publicAppUrl(`/clients/${input.clientId}/questionnaire-exchange`, ctx?.req),
          });

          return {
            ok: true,
            status: newStatus,
            approvalDecision: decisionLabel,
            approvedBy: approver,
            filedEvidenceId,
            nextReviewAt: nextReview ? nextReview.toISOString() : null,
            emailSent,
            emailSimulated,
            recipientEmail: targetEmail,
            emailSubject,
            emailBodyText,
            replyUrl,
          };
        }

        if (input.action === "request_followup") {
          const followups = JSON.parse(row.followups_json || "[]");
          const nowIso = new Date().toISOString();
          const defaultDueDate =
            input.followupDueDate || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
          const defaultNoteText =
            input.followupNote || "Please provide additional evidence or a remediation plan.";
          const defaultSeverity = input.followupSeverity || "High";
          const targetEmail = String(input.recipientEmail || row.counterparty_email || "").trim();
          const ccList = String(input.ccEmails || "")
            .split(/[,;]+/)
            .map((e) => e.trim())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

          const itemsToOpen =
            Array.isArray(input.flaggedItems) && input.flaggedItems.length > 0
              ? input.flaggedItems.map((it: any) => ({
                  questionId: it.questionId,
                  severity: it.severity || defaultSeverity,
                  dueDate: it.dueDate || defaultDueDate,
                  note: it.reason,
                }))
              : [
                  {
                    questionId: input.followupQuestionId || "NIS2-01",
                    severity: defaultSeverity,
                    dueDate: defaultDueDate,
                    note: defaultNoteText,
                  },
                ];

          const replyToken = crypto.randomBytes(24).toString("hex");
          const replyExpiresAt = new Date(Date.now() + 30 * 86_400_000);
          const replyUrl = publicAppUrl(`/portal/mitigation/${replyToken}`, ctx?.req);
          const baseFindingTag = `FND-${Date.now().toString(36).toUpperCase()}`;
          const firstFindingId = itemsToOpen.length === 1 ? baseFindingTag : `${baseFindingTag}-1`;

          await db.execute(sql`
            INSERT INTO mitigation_reply_tokens (
              token, client_id, exchange_id, finding_id, vendor_email, buyer_email, expires_at
            ) VALUES (
              ${replyToken}, ${input.clientId}, ${input.exchangeId}, ${firstFindingId},
              ${targetEmail}, ${String(ctx.user?.email || "")}, ${replyExpiresAt}
            )
          `);

          const emailSubject =
            input.emailSubject?.trim() ||
            (itemsToOpen.length > 1
              ? `Action Required (${defaultSeverity}): Clarification Needed on ${itemsToOpen.length} Questionnaire Answers (Due ${defaultDueDate})`
              : `Action Required (${defaultSeverity}): Risk Follow-Up on ${itemsToOpen[0].questionId} (Due ${defaultDueDate})`);
          const replyButtonHtml = `
            <div style="margin:20px 0;padding:14px 16px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;">
              <p style="margin:0 0 10px 0;font-size:13px;color:#1e1b4b;"><strong>Submit your Point-by-Point Mitigation Plan &amp; Reply Directly (No Account Required):</strong></p>
              <a href="${replyUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">Reply &amp; Submit Mitigation Plan &rarr;</a>
              <p style="margin:8px 0 0 0;font-size:11px;color:#475569;">Direct link: ${replyUrl}</p>
            </div>
          `;
          const rawBodyHtml = input.emailBodyHtml
            ? String(input.emailBodyHtml)
                .replace(/<script[\s\S]*?<\/script>/gi, "")
                .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
                .replace(/javascript:/gi, "")
            : `
                <p>Hello ${row.counterparty_name},</p>
                <p>Your customer has requested clarification on <strong>${itemsToOpen.length}</strong> questionnaire item(s):</p>
                <ol>${itemsToOpen
                  .map(
                    (it: any) =>
                      `<li><strong>${it.questionId}</strong> (${it.severity} · Due ${it.dueDate}): ${it.note}</li>`
                  )
                  .join("")}</ol>
              `;
          const safeBodyHtml = `${rawBodyHtml}\n${replyButtonHtml}`;
          const emailBodyText = `${rawBodyHtml
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/p>/gi, "\n\n")
            .replace(/<li[^>]*>/gi, "- ")
            .replace(/<\/li>/gi, "\n")
            .replace(/<[^>]+>/g, "")
            .replace(/&nbsp;/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/\n{3,}/g, "\n\n")
            .trim()}\n\nReply & Submit Your Mitigation Plan Directly (No Login Required):\n${replyUrl}`;

          itemsToOpen.forEach((it: any, idx: number) => {
            const fId = itemsToOpen.length === 1 ? baseFindingTag : `${baseFindingTag}-${idx + 1}`;
            followups.push({
              id: fId,
              questionId: it.questionId,
              severity: it.severity,
              note: it.note,
              dueDate: it.dueDate,
              recipientEmail: targetEmail,
              ccEmails: ccList,
              emailSubject,
              replyToken,
              replyUrl,
              status: "open",
              resolved: false,
              mitigationPlan: "",
              messages: [
                {
                  id: `MSG-${Date.now().toString(36)}-${idx}`,
                  senderRole: "buyer",
                  senderName: ctx.user?.email || "Buyer Security Team",
                  body: it.note,
                  createdAt: nowIso,
                },
              ],
              updatedAt: nowIso,
            });
          });
          await db.execute(sql`
            UPDATE questionnaire_exchanges
            SET followups_json = ${JSON.stringify(followups)}, status = 'followup_requested', updated_at = NOW()
            WHERE exchange_id = ${input.exchangeId}
          `);

          let emailSent = false;
          let emailSimulated = false;
          if (input.sendEmailAlert !== false && targetEmail) {
            try {
              const sendRes = await sendEmail({
                clientId: input.clientId,
                to: targetEmail,
                ...(ccList.length > 0 ? { cc: ccList } : {}),
                replyTo: buildTokenizedReplyTo(replyToken),
                headers: buildThreadHeaders({ exchangeId: input.exchangeId, replyToken }),
                viralContext: "supplier",
                subject: emailSubject,
                text: emailBodyText,
                html: safeBodyHtml,
              });
              emailSimulated = String(sendRes?.messageId || "").startsWith("simulated-");
              emailSent = Boolean(sendRes?.success && !emailSimulated);
            } catch {
              emailSent = false;
            }
          }
          return {
            ok: true,
            status: "followup_requested",
            followups,
            emailSent,
            emailSimulated,
            recipientEmail: targetEmail,
            ccEmails: ccList,
            emailSubject,
            emailBodyText,
            replyUrl,
          };
        }

        // trigger_rereview: snapshot current answers as previous_answers_json for delta diffing
        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET previous_answers_json = answers_json, status = 'rereview_due', updated_at = NOW()
          WHERE exchange_id = ${input.exchangeId}
        `);
        return { ok: true, status: "rereview_due" };
      }),

    /**
     * Supplier 1-Click Delta Refresh for Annual / Periodic Re-Review:
     * Computes exactly which answers changed since the last accepted review.
     */
    refreshDeltaForReReview: clientProcedure
      .input(z.object({ clientId: z.number(), exchangeId: z.string().uuid() }))
      .mutation(async ({ input }: { input: { clientId: number; exchangeId: string } }) => {
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Inbound exchange not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const previous = JSON.parse(row.previous_answers_json || row.answers_json || "[]") as ExchangeAnswerItem[];
        const { signals } = await loadWorkspaceSignals(db, input.clientId);
        const fresh = autoFillExchangeAnswers(questions, signals);
        const delta = computeExchangeDelta(previous, fresh);

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET answers_json = ${JSON.stringify(fresh)}, updated_at = NOW()
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'inbound'
        `);

        return { ok: true, answers: fresh, delta };
      }),

    /**
     * Enterprise MSSP Superpower — List other workspaces the caller can edit
     * so a verified supplier assessment can be reused across multiple clients.
     */
    listMsspReusableClients: clientProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input, ctx }: { input: { clientId: number }; ctx: any }) => {
        const db = await getDb();
        const paidBuyer = await isPaidEnterpriseBuyer(db);
        if (!paidBuyer) return { enabled: false, clients: [] };

        const workspaceIds = await listCallerWorkspaceIds(ctx);
        let rows: Array<{ id: number; name: string }> = [];
        if (workspaceIds === "all") {
          const allRows = await db
            .select({ id: clients.id, name: clients.name })
            .from(clients);
          rows = allRows.filter((r) => r.id !== input.clientId);
          return { enabled: true, clients: rows };
        }

        const otherIds = workspaceIds.filter((id) => id !== input.clientId);
        if (otherIds.length === 0) return { enabled: true, clients: [] };

        rows = await db
          .select({ id: clients.id, name: clients.name })
          .from(clients)
          .where(inArray(clients.id, otherIds));

        const editable: Array<{ id: number; name: string }> = [];
        for (const r of rows) {
          try {
            await requireWorkspaceEditor(ctx, r.id);
            editable.push({ id: r.id, name: r.name });
          } catch {
            // Skip read-only workspaces
          }
        }
        return { enabled: true, clients: editable };
      }),

    /**
     * Enterprise MSSP Superpower — Assess Once, Apply to Selected Clients:
     * Clones a verified supplier assessment (with its Ed25519 signature & live-backed
     * answers) into other client workspaces the MSSP manages.
     */
    applyAssessmentToClients: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          targetClientIds: z.array(z.number().int().positive()).min(1).max(50),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const paidBuyer = await isPaidEnterpriseBuyer(db);
        if (!paidBuyer) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Cross-client supplier reuse is exclusive to Enterprise (MSSP) licenses.",
          });
        }

        const srcRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId} AND direction = 'outbound'
          LIMIT 1
        `);
        const src = ((srcRes as any).rows ?? srcRes)?.[0];
        if (!src) throw new TRPCError({ code: "NOT_FOUND", message: "Source supplier exchange not found" });
        const answers = JSON.parse(src.answers_json || "[]");
        if (!Array.isArray(answers) || answers.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only submitted or accepted supplier assessments can be reused across clients.",
          });
        }

        const appliedClientIds: number[] = [];
        const nextReview =
          src.next_review_at || new Date(Date.now() + Number(src.review_cycle_days || 365) * 86_400_000);

        for (const targetId of input.targetClientIds as number[]) {
          if (targetId === input.clientId) continue;
          await requireWorkspaceEditor(ctx, targetId);

          const inheritedAnswers = answers.map((a: any) => ({
            ...a,
            evidenceSource: `${a.evidenceSource} · MSSP Shared Reuse`,
          }));

          await db.execute(sql`
            INSERT INTO questionnaire_exchanges (
              client_id, exchange_id, nonce, direction,
              counterparty_name, counterparty_email, counterparty_domain, counterparty_kid,
              pack_id, questions_json, answers_json, request_jws, response_jws,
              submission_mode, status, review_cycle_days, next_review_at
            ) VALUES (
              ${targetId}, ${src.exchange_id}, ${src.nonce}, 'outbound',
              ${src.counterparty_name}, ${src.counterparty_email}, ${src.counterparty_domain}, ${src.counterparty_kid},
              ${src.pack_id}, ${src.questions_json}, ${JSON.stringify(inheritedAnswers)}, ${src.request_jws}, ${src.response_jws},
              ${src.submission_mode}, 'accepted', ${Number(src.review_cycle_days || 365)}, ${nextReview}
            )
            ON CONFLICT (client_id, exchange_id, direction) DO UPDATE SET
              answers_json = EXCLUDED.answers_json,
              response_jws = EXCLUDED.response_jws,
              status = 'accepted',
              next_review_at = EXCLUDED.next_review_at,
              updated_at = NOW()
          `);
          appliedClientIds.push(targetId);
        }

        return { ok: true, appliedCount: appliedClientIds.length, appliedClientIds };
      }),

    /**
     * Lists frameworks available in the workspace's control catalog so buyers
     * can generate a clean-room supplier questionnaire mapped to any framework.
     */
    listWorkspaceFrameworks: clientProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }: { input: { clientId: number } }) => {
        const db = await getDb();
        const res = await db.execute(sql`
          SELECT COALESCE(c.framework, 'General') AS framework, COUNT(DISTINCT c.id)::int AS control_count
          FROM controls c
          LEFT JOIN client_controls cc ON cc.control_id = c.id AND cc.client_id = ${input.clientId}
          WHERE c.framework IS NOT NULL AND TRIM(c.framework) <> ''
          GROUP BY c.framework
          HAVING COUNT(DISTINCT c.id) >= 5
          ORDER BY COUNT(DISTINCT c.id) DESC, c.framework ASC
          LIMIT 30
        `);
        const rows = (res as any).rows ?? res ?? [];
        return {
          frameworks: rows.map((r: any) => ({
            framework: String(r.framework),
            controlCount: Number(r.control_count || 0),
          })),
        };
      }),

    /**
     * Clean-Room Framework-to-Questionnaire Generator:
     * Reads ONLY control codes, categories, and short topic titles from the
     * workspace's control catalog — NEVER copies copyrighted standard text
     * (e.g. ISO 27001 clause prose) verbatim — and synthesizes original
     * supplier-facing assessment questions mapped to each control.
     */
    generateFromFrameworkControls: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          framework: z.string().trim().min(2).max(120),
          maxQuestions: z.number().int().min(5).max(300).default(100),
        })
      )
      .mutation(async ({ input, ctx }: { input: { clientId: number; framework: string; maxQuestions: number }; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();

        const paidBuyer = await isPaidEnterpriseBuyer(db);
        if (!paidBuyer) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Generating full framework-mapped questionnaires requires an Enterprise Buyer license.",
          });
        }

        const res = await db.execute(sql`
          SELECT c.control_id, c.name, c.category, c.framework
          FROM controls c
          WHERE c.framework = ${input.framework}
          ORDER BY c.control_id ASC
          LIMIT ${input.maxQuestions}
        `);
        const rows = (res as any).rows ?? res ?? [];
        if (rows.length === 0) {
          throw new TRPCError({ code: "NOT_FOUND", message: `No controls found for framework "${input.framework}".` });
        }

        const cleanPlain = (val: string, maxLen: number) =>
          String(val || "")
            .replace(/<[^>]*>/g, " ")
            .replace(/https?:\/\/\S+/gi, "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, maxLen);

        const synthesizeCleanRoomQuestion = (topic: string, domain: string, fw: string, code: string): string => {
          const lower = `${topic} ${domain}`.toLowerCase();
          if (lower.includes("policy") || lower.includes("governance") || lower.includes("role")) {
            return `Do you maintain a documented, management-approved policy and assigned ownership covering ${topic}, and how often is it reviewed?`;
          }
          if (lower.includes("access") || lower.includes("mfa") || lower.includes("auth") || lower.includes("identity")) {
            return `How do you enforce least-privilege access, authentication, and periodic access reviews for ${topic} in production environments?`;
          }
          if (lower.includes("crypt") || lower.includes("encrypt") || lower.includes("key")) {
            return `What encryption standards and key lifecycle controls are implemented for ${topic} across data in transit and at rest?`;
          }
          if (lower.includes("incident") || lower.includes("breach") || lower.includes("response")) {
            return `What detection, escalation, and customer notification procedures are in place for ${topic}, and when were they last tested?`;
          }
          if (lower.includes("backup") || lower.includes("continuity") || lower.includes("recovery") || lower.includes("resilien")) {
            return `How do you implement, protect, and periodically test recovery procedures for ${topic} against defined RTO/RPO targets?`;
          }
          if (lower.includes("log") || lower.includes("monitor") || lower.includes("audit") || lower.includes("siem")) {
            return `How are security events related to ${topic} centrally logged, protected from tampering, retained, and monitored?`;
          }
          if (lower.includes("supplier") || lower.includes("vendor") || lower.includes("third") || lower.includes("supply")) {
            return `How do you assess, contractually govern, and continuously monitor third parties regarding ${topic}?`;
          }
          if (lower.includes("vuln") || lower.includes("patch") || lower.includes("test") || lower.includes("develop") || lower.includes("change")) {
            return `What automated testing, change approval, and remediation SLA controls do you apply to ${topic}?`;
          }
          return `How does your organization implement, document, and periodically verify operational controls for ${topic} (aligned to ${fw} ${code})?`;
        };

        const seenIds = new Set<string>();
        const generated: ExchangeQuestion[] = [];
        let idx = 1;
        for (const r of rows) {
          const rawCode = String(r.control_id || `CTRL-${idx}`).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 28);
          let id = rawCode || `CTRL-${idx}`;
          while (seenIds.has(id)) {
            id = `${rawCode.slice(0, 24)}-${idx}`;
          }
          seenIds.add(id);

          const topic = cleanPlain(r.name || `Control ${id}`, 140);
          const domain = cleanPlain(r.category || input.framework, 100) || "General Security";
          const fwRef = cleanPlain(`${input.framework} ${id}`, 60);
          const question = cleanPlain(synthesizeCleanRoomQuestion(topic, domain, input.framework, id), 480);

          generated.push({
            id,
            domain,
            framework: fwRef,
            question,
            required: true,
          });
          idx++;
        }

        return {
          ok: true,
          framework: input.framework,
          count: generated.length,
          questions: generated,
        };
      }),

    /**
     * Stage 4/5 Professional TPRM — Log Supplier Questionnaire Gaps ("No" / "Partial")
     * directly into the workspace's central Risk Register (`risk_assessments`).
     */
    logGapsToRiskRegister: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
        })
      )
      .mutation(async ({ input, ctx }: { input: { clientId: number; exchangeId: string }; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId}
          ORDER BY (direction = 'outbound') DESC
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Questionnaire exchange not found" });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const answers = JSON.parse(row.answers_json || "[]") as ExchangeAnswerItem[];
        const qById = new Map(questions.map((q) => [q.id, q]));

        const gaps = answers.filter((a) => a.answer === "No" || a.answer === "Partial");
        if (gaps.length === 0) {
          return { ok: true, loggedCount: 0, skippedCount: 0, message: "No No/Partial gaps to log." };
        }

        const shortEx = String(row.exchange_id).replace(/-/g, "").slice(0, 8).toUpperCase();
        let loggedCount = 0;
        let skippedCount = 0;

        for (let i = 0; i < gaps.length; i++) {
          const gap = gaps[i];
          const qObj = qById.get(gap.questionId);
          const assessmentId = `VEX-${shortEx}-${gap.questionId}`.slice(0, 48);

          // Avoid duplicate Risk Register rows if clicked twice
          const existing = await db
            .select({ id: riskAssessments.id })
            .from(riskAssessments)
            .where(
              and(
                eq(riskAssessments.clientId, input.clientId),
                eq(riskAssessments.assessmentId, assessmentId)
              )
            )
            .limit(1);
          if (existing.length > 0) {
            skippedCount++;
            continue;
          }

          const isNo = gap.answer === "No";
          const severity = isNo ? "High" : "Medium";
          const score = isNo ? 16 : 9;

          await db.insert(riskAssessments).values({
            clientId: input.clientId,
            assessmentId,
            title: `[Vendor Gap] ${row.counterparty_name} — ${gap.questionId}: ${qObj?.domain || "Security Control"}`.slice(0, 250),
            category: "Supply Chain / TPRM",
            assessmentDate: new Date(),
            assessor: ctx.user?.email || "GRCompliance TPRM",
            method: "Qualitative",
            threatDescription: `Supplier (${row.counterparty_name}) answered "${gap.answer}" on ${gap.questionId} (${qObj?.framework || "Exchange"}): ${qObj?.question || ""}`.slice(0, 2000),
            vulnerabilityDescription: `Supplier substantiation: ${gap.substantiation} (Source: ${gap.evidenceSource})`.slice(0, 2000),
            likelihood: severity,
            impact: severity,
            inherentRisk: severity,
            inherentScore: score,
            residualRisk: severity,
            residualScore: score,
          });
          loggedCount++;
        }

        return { ok: true, loggedCount, skippedCount };
      }),

    /**
     * 2-Way Supplier Risk & Mitigation Thread (CAPA / POAM Loop):
     * Allows both Buyer and Supplier to reply on a finding, propose/update a
     * Mitigation Plan, transition status (in_progress -> ready_for_review ->
     * verified_closed / risk_accepted / open), notify the counterparty by email,
     * and automatically update linked Risk Register entries on Buyer closure.
     */
    postMitigationUpdate: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          direction: z.enum(["outbound", "inbound"]),
          findingIndex: z.number().int().min(0),
          message: z.string().trim().max(1500).optional(),
          mitigationPlan: z.string().trim().max(1500).optional(),
          status: z
            .enum(["open", "in_progress", "ready_for_review", "verified_closed", "risk_accepted"])
            .optional(),
          closureReason: z.string().trim().max(500).optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId}
            AND exchange_id = ${input.exchangeId}
            AND direction = ${input.direction}
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Exchange not found" });

        const followups = JSON.parse(row.followups_json || "[]");
        const finding = followups[input.findingIndex];
        if (!finding) throw new TRPCError({ code: "NOT_FOUND", message: "Finding not found" });

        const senderRole = input.direction === "outbound" ? "buyer" : "supplier";
        const nowIso = new Date().toISOString();

        // Enforce role transitions: only Buyer can close/accept risk
        if (
          senderRole === "supplier" &&
          (input.status === "verified_closed" || input.status === "risk_accepted")
        ) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only the Buyer can verify closure or formally accept residual risk.",
          });
        }

        if (!Array.isArray(finding.messages)) {
          finding.messages = finding.note
            ? [
                {
                  id: `MSG-INIT`,
                  senderRole: "buyer",
                  senderName: "Buyer Security Team",
                  body: finding.note,
                  createdAt: finding.updatedAt || nowIso,
                },
              ]
            : [];
        }

        if (input.message) {
          finding.messages.push({
            id: `MSG-${Date.now().toString(36)}`,
            senderRole,
            senderName: ctx.user?.email || (senderRole === "buyer" ? "Buyer" : "Supplier"),
            body: input.message,
            createdAt: nowIso,
          });
        }

        if (typeof input.mitigationPlan === "string") {
          finding.mitigationPlan = input.mitigationPlan;
        }
        if (input.closureReason) {
          finding.closureReason = input.closureReason;
        }
        if (input.status) {
          finding.status = input.status;
          finding.resolved = input.status === "verified_closed" || input.status === "risk_accepted";
        }
        finding.updatedAt = nowIso;
        followups[input.findingIndex] = finding;

        const allClosed = followups.every(
          (f: any) => f.resolved || f.status === "verified_closed" || f.status === "risk_accepted"
        );

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET followups_json = ${JSON.stringify(followups)},
              status = ${allClosed && row.status === "followup_requested" ? "accepted" : row.status},
              updated_at = NOW()
          WHERE exchange_id = ${input.exchangeId}
        `);

        // Interop #1: When Buyer verifies mitigation or accepts risk, upsert/sync linked Risk Register entry & Exception
        if (senderRole === "buyer" && (input.status === "verified_closed" || input.status === "risk_accepted")) {
          const shortEx = String(row.exchange_id).replace(/-/g, "").slice(0, 8).toUpperCase();
          const assessmentId = `VEX-${shortEx}-${finding.questionId}`.slice(0, 48);
          const approver = String(ctx.user?.email || "Compliance Admin");
          const reviewIn180d = new Date(Date.now() + 180 * 86_400_000);
          const isMitigated = input.status === "verified_closed";
          const syncFields = {
            status: (isMitigated ? "treated" : "accepted") as "treated" | "accepted",
            treatmentOption: isMitigated ? "Mitigate" : "Accept",
            controlEffectiveness: isMitigated ? "Effective" : "Partially",
            residualRisk: isMitigated ? "Low" : "Medium",
            residualScore: isMitigated ? 4 : 6,
            existingControls: isMitigated
              ? `Verified mitigated by ${approver}: ${finding.mitigationPlan || input.message || "Remediation confirmed"}`
              : `Formal risk acceptance by ${approver}: ${input.closureReason || input.message || "Compensating control accepted"}`,
            notes: isMitigated
              ? `CAPA verified closed on ${nowIso.slice(0, 10)} by ${approver}.`
              : `Time-bound Risk Exception accepted on ${nowIso.slice(0, 10)} by ${approver} (review due ${reviewIn180d.toISOString().slice(0, 10)}).`,
            reviewDueDate: reviewIn180d,
            nextReviewDate: reviewIn180d,
          };

          const existingRisk = await db
            .select({ id: riskAssessments.id })
            .from(riskAssessments)
            .where(
              and(
                eq(riskAssessments.clientId, input.clientId),
                eq(riskAssessments.assessmentId, assessmentId)
              )
            )
            .limit(1);

          if (existingRisk.length > 0) {
            await db
              .update(riskAssessments)
              .set(syncFields)
              .where(eq(riskAssessments.id, existingRisk[0].id));
          } else {
            await db.insert(riskAssessments).values({
              clientId: input.clientId,
              assessmentId,
              title: `[Vendor CAPA] ${row.counterparty_name} — ${finding.questionId}`.slice(0, 250),
              category: "Supply Chain / TPRM",
              assessmentDate: new Date(),
              assessor: approver,
              method: "Qualitative",
              threatDescription: `Supplier risk finding on ${finding.questionId} (${row.counterparty_name}).`,
              vulnerabilityDescription: String(finding.note || finding.mitigationPlan || "Vendor assessment finding").slice(0, 2000),
              likelihood: finding.severity === "Critical" || finding.severity === "High" ? "High" : "Medium",
              impact: finding.severity === "Critical" || finding.severity === "High" ? "High" : "Medium",
              inherentRisk: finding.severity || "High",
              inherentScore: finding.severity === "Critical" ? 20 : finding.severity === "High" ? 16 : 9,
              ...syncFields,
            });
          }
        }

        // Notify counterparty by email (non-blocking)
        try {
          await sendEmail({
            to: row.counterparty_email,
            viralContext: senderRole === "buyer" ? "supplier" : "buyer",
            subject: `Mitigation Update on ${finding.questionId} (${String(finding.status || "open").replace(/_/g, " ").toUpperCase()})`,
            html: `
              <p>Hello ${row.counterparty_name},</p>
              <p>A new update was posted on risk finding <strong>${finding.questionId}</strong> (Status: <strong>${String(finding.status || "open").replace(/_/g, " ")}</strong>):</p>
              ${finding.mitigationPlan ? `<p><strong>Mitigation Plan:</strong> ${finding.mitigationPlan}</p>` : ""}
              ${input.message ? `<blockquote style="border-left:3px solid #6366f1;padding-left:12px;color:#334155;">${input.message}</blockquote>` : ""}
              <p>Open <strong>Questionnaire Exchange</strong> in GRCompliance to view the full audit thread.</p>
            `,
          });
        } catch {
          // Non-blocking email
        }

        return { ok: true, finding, allClosed };
      }),

    /**
     * Syncs all outbound Questionnaire Exchanges in this workspace into the
     * main `vendors` register (`All Vendors` & `Vendor Dashboard`).
     */
    syncAllToVendors: clientProcedure
      .input(z.object({ clientId: z.number() }))
      .mutation(async ({ input, ctx }: { input: { clientId: number }; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT counterparty_name, counterparty_domain, answers_json, status, submission_mode
          FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND direction = 'outbound'
        `);
        const rows = (exRes as any).rows ?? exRes ?? [];
        for (const r of rows) {
          await syncExchangeToVendorRegister(db, input.clientId, {
            supplierName: r.counterparty_name,
            supplierDomain: r.counterparty_domain,
            answers: JSON.parse(r.answers_json || "[]"),
            exchangeStatus: r.status,
            submissionMode: r.submission_mode,
          });
        }
        return { ok: true, syncedCount: rows.length };
      }),

    /**
     * Interop #3: 1-Click File Vendor Audit Packet directly into the workspace's
     * Evidence Repository and link it to ISO 27001 A.5.19–A.5.22 / NIS2 Art. 21(2)(d) / DORA Art. 28 controls.
     */
    fileAuditPacketToEvidence: clientProcedure
      .input(z.object({ clientId: z.number(), exchangeId: z.string().uuid() }))
      .mutation(async ({ input, ctx }: { input: { clientId: number; exchangeId: string }; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId} AND exchange_id = ${input.exchangeId}
          ORDER BY (direction = 'outbound') DESC
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Questionnaire exchange not found" });

        const approver = String(ctx.user?.email || "Compliance Admin");
        const filed = await fileExchangeAuditPacketToEvidence(db, {
          clientId: input.clientId,
          row,
          approver,
        });
        return { ok: true, ...filed };
      }),

    /**
     * Moat 2 (Continuous Supply Chain Early-Warning Radar):
     * Triggered directly from Live Vendor Threat Intel when a breach, ransomware hit,
     * or critical posture gap is detected. Either opens an urgent 7-day Incident CAPA
     * on the vendor's active exchange OR creates a signed Incident & Breach Assurance
     * Questionnaire immediately.
     */
    triggerIncidentReReview: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          vendorId: z.number(),
          incidentReason: z.string().trim().min(5).max(1000),
          severity: z.enum(["Critical", "High", "Medium"]).default("Critical"),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const [vendor] = await db
          .select()
          .from(vendors)
          .where(and(eq(vendors.clientId, input.clientId), eq(vendors.id, input.vendorId)))
          .limit(1);
        if (!vendor) throw new TRPCError({ code: "NOT_FOUND", message: "Vendor not found" });

        const contacts = await db
          .select({ email: vendorContacts.email })
          .from(vendorContacts)
          .where(and(eq(vendorContacts.clientId, input.clientId), eq(vendorContacts.vendorId, input.vendorId)))
          .limit(1);
        const domain = String(vendor.website || "")
          .replace(/^https?:\/\//i, "")
          .replace(/^www\./i, "")
          .split("/")[0];
        const targetEmail = contacts[0]?.email || (domain ? `security@${domain}` : "security@vendor.eu");

        // Check if an outbound exchange already exists for this vendor
        const existingRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId}
            AND direction = 'outbound'
            AND LOWER(counterparty_name) = LOWER(${vendor.name})
          ORDER BY updated_at DESC
          LIMIT 1
        `);
        const existing = ((existingRes as any).rows ?? existingRes)?.[0];
        const nowIso = new Date().toISOString();
        const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

        if (existing) {
          const followups = JSON.parse(existing.followups_json || "[]");
          const findingId = `INC-${Date.now().toString(36).toUpperCase()}`;
          followups.push({
            id: findingId,
            questionId: "INC-THREAT-01",
            note: `Threat Intel Early-Warning Trigger (${input.severity}): ${input.incidentReason}`,
            severity: input.severity,
            dueDate,
            status: "open",
            resolved: false,
            mitigationPlan: "",
            messages: [
              {
                id: `MSG-${Date.now().toString(36)}`,
                senderRole: "buyer",
                senderName: String(ctx.user?.email || "Security Team"),
                body: `Urgent Incident Re-Review triggered by Live Threat Intel: ${input.incidentReason}. Please confirm whether our organization's data or services are impacted and share your containment timeline.`,
                createdAt: nowIso,
              },
            ],
            updatedAt: nowIso,
          });
          await db.execute(sql`
            UPDATE questionnaire_exchanges
            SET followups_json = ${JSON.stringify(followups)},
                status = 'followup_requested',
                updated_at = NOW()
            WHERE exchange_id = ${existing.exchange_id}
          `);
          await db
            .update(vendors)
            .set({ reviewStatus: "Needs Review", updatedAt: new Date() })
            .where(eq(vendors.id, vendor.id));
          return {
            ok: true,
            mode: "urgent_finding" as const,
            exchangeId: String(existing.exchange_id),
            findingId,
            vendorName: vendor.name,
          };
        }

        // Otherwise create a fresh signed Incident & Breach Assurance Questionnaire
        const incidentQuestions: ExchangeQuestion[] = [
          {
            id: "INC-01",
            domain: "Incident Scope & Customer Impact",
            framework: "NIS2 Art. 23 / DORA Art. 19",
            question: "Was any data, credential, or service belonging to our organization exposed or impacted by the reported security incident or posture finding?",
            required: true,
          },
          {
            id: "INC-02",
            domain: "Containment & Eradication",
            framework: "NIS2 Art. 21(2)(b)",
            question: "Has the root cause been fully contained and eradicated, and what forensic verification was performed?",
            required: true,
          },
          {
            id: "INC-03",
            domain: "Credential & Key Rotation",
            framework: "ISO 27001 A.5.24",
            question: "Have all potentially affected API keys, tokens, certificates, and administrative credentials been rotated?",
            required: true,
          },
          {
            id: "INC-04",
            domain: "Regulatory Notification",
            framework: "GDPR Art. 33 / NIS2 Art. 23",
            question: "Have relevant supervisory authorities (CSIRT / DPA) been notified within statutory timelines, and can you share the incident reference?",
            required: true,
          },
          {
            id: "INC-05",
            domain: "Email & Domain Hardening",
            framework: "NIS2 Art. 21(2)(h)",
            question: "Are HTTPS/HSTS, SPF, and DMARC enforcement policies verified and active on all customer-facing domains?",
            required: true,
          },
          {
            id: "INC-06",
            domain: "Preventive Controls & CAPA",
            framework: "ISO 27001 Clause 10.2",
            question: "What permanent preventive controls and target completion dates have been established to prevent recurrence?",
            required: true,
          },
        ];

        const { client, domain: buyerDomain } = await loadWorkspaceSignals(db, input.clientId);
        const signed = createSignedExchangeRequest({
          buyerOrgName: client.name,
          buyerDomain,
          buyerCountry: (client as any).country || "EU",
          buyerTier: "enterprise",
          supplierName: vendor.name,
          supplierEmail: targetEmail,
          packId: "incident_breach_response",
          questions: incidentQuestions,
          reviewCycleDays: 90,
        });

        await db.execute(sql`
          INSERT INTO questionnaire_exchanges (
            client_id, exchange_id, nonce, direction,
            counterparty_name, counterparty_email, counterparty_domain, counterparty_kid,
            pack_id, questions_json, request_jws, submission_mode, status, review_cycle_days,
            triage_json, evidence_proof_json
          ) VALUES (
            ${input.clientId}, ${signed.envelope.exchangeId}, ${signed.envelope.nonce}, 'outbound',
            ${vendor.name}, ${targetEmail}, ${domain}, '',
            'incident_breach_response', ${JSON.stringify(incidentQuestions)}, ${signed.jws},
            'pending', 'sent', 90,
            ${JSON.stringify({ score: 12, tier: "tier1_critical", summary: `Threat-Triggered Incident Re-Review: ${input.incidentReason}` })},
            '{}'
          )
        `);
        await db
          .update(vendors)
          .set({ reviewStatus: "Needs Review", updatedAt: new Date() })
          .where(eq(vendors.id, vendor.id));

        return {
          ok: true,
          mode: "new_exchange" as const,
          exchangeId: signed.envelope.exchangeId,
          vendorName: vendor.name,
        };
      }),

    /**
     * Moat 3 (Multi-Framework Mesh — EU AI Act / FRIA Interop):
     * Registers an AI-enabled vendor directly in `ai_systems` inventory so the team
     * can run an EU AI Act classification & FRIA without re-entering vendor details.
     */
    registerVendorAiSystem: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          vendorName: z.string().trim().min(2).max(200),
          vendorId: z.number().optional(),
          aiProcessingLevel: z.number().int().min(1).max(2).default(2),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();

        const systemName = `${input.vendorName} (Third-Party AI)`.slice(0, 240);
        const existing = await db
          .select({ id: aiSystems.id, name: aiSystems.name })
          .from(aiSystems)
          .where(and(eq(aiSystems.clientId, input.clientId), eq(aiSystems.name, systemName)))
          .limit(1);

        if (existing.length > 0) {
          return { ok: true, aiSystemId: existing[0].id, alreadyExisted: true, name: existing[0].name };
        }

        const isHigh = input.aiProcessingLevel >= 2;
        const [created] = await db
          .insert(aiSystems)
          .values({
            clientId: input.clientId,
            name: systemName,
            description: `Third-party AI capability flagged during Vendor Questionnaire TPRM Triage for ${input.vendorName}.`,
            purpose: isHigh
              ? "Third-party vendor processing customer/personal data using AI models."
              : "Third-party vendor providing internal AI-assisted features.",
            type: "3rd-party",
            riskLevel: isHigh ? "high" : "medium",
            status: "evaluation",
            owner: String(ctx.user?.email || "Compliance Admin"),
            vendorId: input.vendorId ?? null,
            dataSensitivity: isHigh ? "Customer / Personal Data" : "Internal",
            euAiActClass: isHigh ? "high_risk" : "limited_risk",
            euAiActDeployer: true,
          })
          .returning({ id: aiSystems.id, name: aiSystems.name });

        return { ok: true, aiSystemId: created.id, alreadyExisted: false, name: created.name };
      }),

    /**
     * Public 1-Click Signed Vendor Mitigation Reply Portal — Read Single Finding.
     * Strictly scoped to the single finding referenced by `token` (zero workspace leakage).
     */
    getPublicMitigationFinding: pubProc
      .input(z.object({ token: z.string().trim().min(16).max(128) }))
      .query(async ({ input }: { input: { token: string } }) => {
        const db = await getDb();
        await ensureExchangeTables(db);

        const tokRes = await db.execute(sql`
          SELECT * FROM mitigation_reply_tokens
          WHERE token = ${input.token}
          LIMIT 1
        `);
        const tok = ((tokRes as any).rows ?? tokRes)?.[0];
        if (!tok || tok.revoked || new Date(tok.expires_at).getTime() < Date.now()) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "This mitigation reply link is invalid, revoked, or has expired.",
          });
        }

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${Number(tok.client_id)}
            AND exchange_id = ${String(tok.exchange_id)}
            AND direction = 'outbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Assessment not found." });

        const [buyerClient] = await db
          .select({ name: clients.name })
          .from(clients)
          .where(eq(clients.id, Number(tok.client_id)))
          .limit(1);

        const followups = JSON.parse(row.followups_json || "[]");
        const finding = followups.find((f: any) => f.id === tok.finding_id);
        if (!finding) throw new TRPCError({ code: "NOT_FOUND", message: "Finding not found." });

        const questions = JSON.parse(row.questions_json || "[]") as ExchangeQuestion[];
        const answers = JSON.parse(row.answers_json || "[]") as ExchangeAnswerItem[];
        const qById = new Map(questions.map((q) => [q.id, q]));
        const aById = new Map(answers.map((a) => [a.questionId, a]));

        const mapFinding = (f: any) => {
          const qItem = qById.get(f.questionId);
          const aItem = aById.get(f.questionId);
          return {
            id: f.id,
            questionId: f.questionId,
            severity: f.severity || "High",
            dueDate: f.dueDate || "",
            status: f.status || (f.resolved ? "verified_closed" : "open"),
            resolved: Boolean(f.resolved),
            mitigationPlan: f.mitigationPlan || "",
            messages: Array.isArray(f.messages) ? f.messages : [],
            question: qItem ?? {
              id: f.questionId,
              domain: "Security Control",
              framework: "Questionnaire Follow-Up",
              question: f.note || "",
            },
            submittedAnswer: aItem
              ? { answer: aItem.answer, substantiation: aItem.substantiation }
              : null,
          };
        };

        const batchFindings = followups
          .filter((f: any) => f.replyToken === input.token || f.id === tok.finding_id)
          .map(mapFinding);
        const primaryMapped = mapFinding(finding);

        return {
          buyerName: buyerClient?.name || "Customer Security Team",
          vendorName: String(row.counterparty_name || "Supplier"),
          vendorEmail: String(tok.vendor_email || row.counterparty_email || ""),
          expiresAt: tok.expires_at,
          question: primaryMapped.question,
          finding: primaryMapped,
          findings: batchFindings.length > 0 ? batchFindings : [primaryMapped],
        };
      }),

    /**
     * Public 1-Click Signed Vendor Mitigation Reply Portal — Submit Vendor Reply
     * (Supports both single-finding reply AND Layer 2 multi-question point-by-point batch reply).
     */
    submitPublicMitigationReply: pubProc
      .input(
        z.object({
          token: z.string().trim().min(16).max(128),
          senderName: z.string().trim().min(2).max(120),
          findingId: z.string().trim().max(64).optional(),
          mitigationPlan: z.string().trim().max(1500).optional(),
          message: z.string().trim().min(5).max(1500).optional(),
          batchReplies: z
            .array(
              z.object({
                findingId: z.string().trim().min(1).max(64),
                mitigationPlan: z.string().trim().max(1500).optional(),
                message: z.string().trim().min(5).max(1500),
              })
            )
            .max(100)
            .optional(),
          markReadyForReview: z.boolean().default(true),
        })
      )
      .mutation(async ({ input }: { input: any }) => {
        const db = await getDb();
        await ensureExchangeTables(db);

        const tokRes = await db.execute(sql`
          SELECT * FROM mitigation_reply_tokens
          WHERE token = ${input.token}
          LIMIT 1
        `);
        const tok = ((tokRes as any).rows ?? tokRes)?.[0];
        if (!tok || tok.revoked || new Date(tok.expires_at).getTime() < Date.now()) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "This mitigation reply link is invalid, revoked, or has expired.",
          });
        }

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${Number(tok.client_id)}
            AND exchange_id = ${String(tok.exchange_id)}
            AND direction = 'outbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Assessment not found." });

        const followups = JSON.parse(row.followups_json || "[]");
        const cleanSender = sanitizeExchangePlainText(input.senderName, 120);
        const nowIso = new Date().toISOString();

        const repliesToApply =
          Array.isArray(input.batchReplies) && input.batchReplies.length > 0
            ? input.batchReplies
            : input.message
              ? [
                  {
                    findingId: input.findingId || String(tok.finding_id),
                    mitigationPlan: input.mitigationPlan,
                    message: input.message,
                  },
                ]
              : [];

        if (repliesToApply.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Please enter at least one reply message." });
        }

        const updatedItems: any[] = [];
        for (let rIdx = 0; rIdx < repliesToApply.length; rIdx++) {
          const rep = repliesToApply[rIdx];
          const idx = followups.findIndex(
            (f: any) => f.id === rep.findingId && (f.replyToken === input.token || f.id === tok.finding_id)
          );
          if (idx === -1) continue;
          const finding = followups[idx];
          const isClosed =
            finding.resolved ||
            finding.status === "verified_closed" ||
            finding.status === "risk_accepted";
          if (isClosed) continue;

          const cleanMsg = sanitizeExchangePlainText(rep.message, 1500);
          const cleanPlan = rep.mitigationPlan
            ? sanitizeExchangePlainText(rep.mitigationPlan, 1500)
            : finding.mitigationPlan || "";

          if (!Array.isArray(finding.messages)) finding.messages = [];
          finding.messages.push({
            id: `MSG-${Date.now().toString(36)}-${rIdx}`,
            senderRole: "supplier",
            senderName: `${cleanSender} (External Vendor · Verified Link)`,
            body: cleanMsg,
            createdAt: nowIso,
          });
          finding.mitigationPlan = cleanPlan;
          finding.status = input.markReadyForReview ? "ready_for_review" : "in_progress";
          finding.updatedAt = nowIso;
          followups[idx] = finding;
          updatedItems.push(finding);
        }

        if (updatedItems.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No open findings were updated (they may already be closed).",
          });
        }

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET followups_json = ${JSON.stringify(followups)}, updated_at = NOW()
          WHERE exchange_id = ${String(tok.exchange_id)}
        `);

        // Notify the Buyer by email (non-blocking)
        if (tok.buyer_email) {
          try {
            await sendEmail({
              clientId: Number(tok.client_id),
              to: String(tok.buyer_email),
              viralContext: "buyer",
              subject: `Vendor Point-by-Point Reply from ${row.counterparty_name} (${updatedItems.length} item${updatedItems.length === 1 ? "" : "s"})`,
              html: `
                <p><strong>${row.counterparty_name}</strong> (${cleanSender}) submitted point-by-point mitigation updates on <strong>${updatedItems.length}</strong> finding(s):</p>
                <ul>${updatedItems
                  .map(
                    (f) =>
                      `<li><strong>${f.questionId}</strong> (${String(f.status).replace(/_/g, " ")}): ${f.messages[f.messages.length - 1]?.body || ""}</li>`
                  )
                  .join("")}</ul>
                <p>Open <strong>Questionnaire Exchange</strong> in GRCompliance to verify and close these findings.</p>
              `,
            });
          } catch {
            // Non-blocking
          }
        }

        safeDispatchWebhookEvent(Number(tok.client_id), "vendor.followup.replied", {
          vendorName: String(row.counterparty_name || "Supplier"),
          senderName: cleanSender,
          updatedCount: updatedItems.length,
          questionIds: updatedItems.map((f) => f.questionId),
          channel: "Point-by-Point Reply Portal",
          actionUrl: publicAppUrl(`/clients/${Number(tok.client_id)}/questionnaire-exchange`),
        });

        return {
          ok: true,
          updatedCount: updatedItems.length,
          status: updatedItems[0].status,
          finding: updatedItems[0],
        };
      }),

    /**
     * Layer 3 (Self-Hosted / Air-Gapped Fallback):
     * Lets a Buyer paste a vendor's email reply (or drop an .eml/.txt file) directly
     * into the Mitigation Thread. Strips quoted history and auto-routes point-by-point
     * by Question ID into matching findings.
     */
    logManualVendorEmailReply: clientProcedure
      .input(
        z.object({
          clientId: z.number(),
          exchangeId: z.string().uuid(),
          senderEmail: z.string().trim().min(2).max(200),
          rawEmailText: z.string().trim().min(5).max(20000),
          targetFindingIndex: z.number().int().min(0).optional(),
        })
      )
      .mutation(async ({ input, ctx }: { input: any; ctx: any }) => {
        await requireWorkspaceEditor(ctx, input.clientId);
        const db = await getDb();
        await ensureExchangeTables(db);

        const exRes = await db.execute(sql`
          SELECT * FROM questionnaire_exchanges
          WHERE client_id = ${input.clientId}
            AND exchange_id = ${input.exchangeId}
            AND direction = 'outbound'
          LIMIT 1
        `);
        const row = ((exRes as any).rows ?? exRes)?.[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Outbound exchange not found" });

        const followups = JSON.parse(row.followups_json || "[]");
        if (!Array.isArray(followups) || followups.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No open findings in this exchange." });
        }

        const cleaned = sanitizeExchangePlainText(stripQuotedEmailReply(input.rawEmailText), 6000);
        if (cleaned.length < 3) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Email reply was empty after stripping quoted history." });
        }

        const routed =
          typeof input.targetFindingIndex === "number" && followups[input.targetFindingIndex]
            ? [
                {
                  findingId: followups[input.targetFindingIndex].id,
                  questionId: followups[input.targetFindingIndex].questionId,
                  body: cleaned.slice(0, 1500),
                  matchedExplicitly: true,
                },
              ]
            : routeReplyToFindings(cleaned, followups);

        const nowIso = new Date().toISOString();
        const senderLabel = `${sanitizeExchangePlainText(input.senderEmail, 120)} (Logged Email Reply)`;

        for (const r of routed) {
          const idx = followups.findIndex((f: any) => f.id === r.findingId);
          if (idx === -1) continue;
          const f = followups[idx];
          if (!Array.isArray(f.messages)) f.messages = [];
          f.messages.push({
            id: `MSG-LOG-${Date.now().toString(36)}-${idx}`,
            senderRole: "supplier",
            senderName: senderLabel,
            body: r.body,
            channel: "manual_email_log",
            createdAt: nowIso,
          });
          if (!f.resolved && f.status !== "verified_closed" && f.status !== "risk_accepted") {
            f.status = "ready_for_review";
          }
          f.updatedAt = nowIso;
          followups[idx] = f;
        }

        await db.execute(sql`
          UPDATE questionnaire_exchanges
          SET followups_json = ${JSON.stringify(followups)}, updated_at = NOW()
          WHERE exchange_id = ${input.exchangeId}
        `);

        safeDispatchWebhookEvent(input.clientId, "vendor.followup.replied", {
          vendorName: String(row.counterparty_name || "Supplier"),
          senderName: senderLabel,
          updatedCount: routed.length,
          questionIds: routed.map((r) => r.questionId),
          channel: "Logged Email Reply",
          actionUrl: publicAppUrl(`/clients/${input.clientId}/questionnaire-exchange`, ctx?.req),
        });

        return {
          ok: true,
          routedCount: routed.length,
          routedQuestionIds: routed.map((r) => r.questionId),
        };
      }),
  });
}
