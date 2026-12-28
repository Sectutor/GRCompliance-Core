/**
 * NIS2 Article 23 incident classification & severity scoring engine.
 *
 * Cycle 15 (NIS2 Implementation Plan Phase 2 Task 2.1, Must Have #1): turns raw
 * incident signals into a deterministic significance assessment, a 0-100
 * severity score, an ENISA threat-category match, and concrete NIS2 reporting
 * deadlines with live statuses.
 *
 * Design rules (house pattern — mirrors lib/vendor/vendorRisk.ts and
 * lib/ai/copilot.ts):
 * - Pure and deterministic: no I/O, no DB, no Math.random, no iteration-order
 *   dependent logic. Same input always yields the same output.
 * - NEVER throws: malformed input (missing/invalid dates, negative numbers,
 *   NaN, non-object input) is clamped to 0 / treated as false and yields a
 *   neutral safe shape.
 * - Injectable clock: `now` parameters default to `new Date()` but can be
 *   pinned in tests.
 *
 * Significance model — product heuristic, not a legal test:
 *   Pending legal review. These thresholds are not Article 23(3) and must
 *   not be shown as a legal significance test. An incident is flagged by
 *   this product rule when ANY of the following holds:
 *     - operational disruption > 120 minutes
 *     - more than 1000 users affected
 *     - financial loss > EUR 10,000 (1,000,000 euro-cents)
 *     - impact on public safety / public health
 *     - critical infrastructure or essential services affected
 *     - confidentiality, integrity or authenticity of data compromised
 *     - cross-border impact (multiple member states affected)
 *     - Art. 23(3)(b) damage to other persons, when a third-party impact
 *       description is set or the third_party_impact criterion is ticked
 *
 * Severity model (additive, weighted, clamped to 0-100):
 *     public safety            +40   critical infrastructure   +35
 *     data integrity           +30   cross-border impact       +20
 *     affectedUsers > 1000     +20   durationMinutes > 120     +15
 *     financialLoss > EUR 10k  +15
 *   score >= 80 => critical | >= 55 => high | >= 30 => medium | else low.
 *
 * The significance helper in lib/cyber/incident-logic.ts stays for
 * compatibility. That file re-exports getReportingDeadlines from here so
 * there is one deadline function.
 */

import { ENISA_THREAT_TAXONOMY } from "../threat-intel/enisa-taxonomy";
import { COMPETENT_AUTHORITIES } from "../nis2/competent-authorities";
import {
  EU_NIS2_BASELINE_CLOCKS,
  type Nis2ClockRules,
  type Offset,
} from "../nis2/jurisdictions/types";

/* ------------------------------------------------------------------ */
/* Public types                                                        */
/* ------------------------------------------------------------------ */

/** Incident severity band (higher score = more severe). */
export type IncidentSeverity = "low" | "medium" | "high" | "critical";

/** NIS2 reporting deadline labels. */
export type Nis2Deadline = "24h" | "72h" | "1mo";

/** Lifecycle status of a single reporting deadline. */
export type DeadlineStatus = "pending" | "due" | "overdue";

/**
 * Everything `classifyIncident` needs to assess one incident.
 *
 * @param detectedAt — when the incident was detected (required by contract;
 *   the engine defensively tolerates missing/invalid values at runtime).
 * @param cause — free-text description; matched against the ENISA taxonomy
 *   for the threat category.
 * @param affectedUsers — count of users affected.
 * @param durationMinutes — operational disruption duration in minutes.
 * @param financialLossCents — financial loss in euro-cents (1,000,000 = EUR
 *   10,000, the NIS2 significance threshold used here).
 * @param publicSafetyImpact — impact on public safety or public health.
 * @param criticalInfrastructureAffected — essential/critical services hit.
 * @param dataIntegrityCompromised — confidentiality/integrity/authenticity
 *   of data compromised.
 * @param crossBorderImpact — incident affects entities/users in more than
 *   one member state.
 */
export interface IncidentClassificationInput {
  cause?: string;
  affectedUsers?: number;
  durationMinutes?: number;
  financialLossCents?: number;
  publicSafetyImpact?: boolean;
  criticalInfrastructureAffected?: boolean;
  dataIntegrityCompromised?: boolean;
  crossBorderImpact?: boolean;
  /**
   * Free-text impact on other persons or organisations. A non-empty value
   * fires the Art. 23(3)(b) product criterion.
   */
  thirdPartyImpactDescription?: string;
  /** True when the third_party_impact criterion is ticked. */
  thirdPartyImpact?: boolean;
  /** Stored criterion tags. `third_party_impact` is the same tick as `thirdPartyImpact`. */
  significanceCriteria?: string[];
  detectedAt: Date;
}

/** Output of `classifyIncident` for a single incident. */
export interface IncidentClassificationResult {
  /** 0-100 severity score, higher = more severe. */
  score: number;
  severity: IncidentSeverity;
  /** True when any product-heuristic significance criterion is met. Not a legal test. */
  isSignificant: boolean;
  /** Human-readable reasons, one per triggered criterion (stable order). */
  reasons: string[];
  /** ENISA threat taxonomy category name (entry name; "Other" fallback). */
  category: string;
  /** ENISA threat taxonomy entry id ("TH-000" fallback). */
  categoryId: string;
  /** NIS2 early-warning label: "24h" when significant, else null. */
  nextDeadline: Nis2Deadline | null;
}

/**
 * Output of `getReportingDeadlines`.
 *
 * Exported from `packages/core/src/lib/cyber/incidentClassifier.ts` as
 * `getReportingDeadlines(detectedAt, nowOrOptions?)`. A Date second argument
 * is still `now`. `jurisdiction` and `trustServiceProvider` are applied
 * from ReportingDeadlineOptions. The EU baseline is EU_NIS2_BASELINE_CLOCKS.
 */
export interface ReportingDeadlines {
  earlyWarning: Date;
  incidentNotification: Date;
  /** Art. 23(4)(d), or Art. 23(4)(e) once the incident has been handled. */
  finalReport: Date;
  /**
   * Art. 23(4)(e) progress report, due at the Art. 23(4)(d) instant when the
   * incident is still ongoing then. Null when that branch does not apply.
   */
  progressReport: Date | null;
  earlyWarningStatus: DeadlineStatus;
  incidentNotificationStatus: DeadlineStatus;
  finalReportStatus: DeadlineStatus;
  progressReportStatus: DeadlineStatus | null;
  /**
   * True when `awareAt` was missing, so the 24h and 72h clocks used
   * detection time and are estimates.
   */
  awarenessEstimated: boolean;
  /**
   * True when the Art. 23(4)(b) notification has not been recorded, so the
   * Art. 23(4)(d) instant is awareness (or detection) + 72h + one calendar
   * month. Also true while an ongoing incident has no handling time.
   */
  finalReportEstimated: boolean;
  /** True when `progressReport` used the estimated Art. 23(4)(d) instant. */
  progressReportEstimated: boolean;
  /** Art. 23(4)(e) applies. */
  progressReportRequired: boolean;
  /**
   * The incident is still ongoing and `incidentHandledAt` is missing, so the
   * final report is one month after handling and has no concrete instant yet.
   * `finalReportStatus` stays `pending` in that case.
   */
  finalReportPendingHandling: boolean;
  /** Id and version of the `Nis2ClockRules` object used for this result. */
  appliedRules: { id: string; version: string };
}

/**
 * Optional clock and anchors for `getReportingDeadlines`.
 * A bare Date remains `now`.
 */
export interface ReportingDeadlineOptions {
  now?: Date;
  /**
   * When the entity became aware of the significant incident. Art. 23(4)(a)
   * and (b) count from this. Missing or invalid falls back to `detectedAt`
   * and sets `awarenessEstimated`.
   */
  awareAt?: Date | null;
  /** When the Art. 23(4)(b) incident notification was submitted. */
  notificationSubmittedAt?: Date | null;
  /**
   * When the incident was handled. A time after the Art. 23(4)(d) deadline
   * selects the Art. 23(4)(e) progress branch even if `ongoing` is omitted.
   */
  incidentHandledAt?: Date | null;
  /**
   * The incident is still ongoing. With no handling time at or before the
   * Art. 23(4)(d) deadline, a progress report is due then and the final
   * report waits until one month after handling.
   */
  ongoing?: boolean;
  /**
   * National transposition clocks. Omitted, or not a usable rules object,
   * means `EU_NIS2_BASELINE_CLOCKS`. A call with no options keeps today's
   * Directive Art. 23(4) dates.
   */
  jurisdiction?: Nis2ClockRules;
  /**
   * When true, the notification clock uses `notificationTrustService`
   * (24 hours on the EU baseline) instead of `notification`.
   */
  trustServiceProvider?: boolean;
  /**
   * When the incident was established. Read only when `jurisdiction.anchor`
   * is `establishment`. Missing or invalid falls back to detection and sets
   * `awarenessEstimated`. The EU baseline does not read this field.
   */
  establishedAt?: Date | null;
  /**
   * Resolved or closed incidents are not overdue. The deadline instants stay.
   * Status fields that would have been overdue become pending.
   */
  reportingClosed?: boolean;
}

/**
 * UI copy for month-based deadlines. Adding one calendar month to the exact
 * UTC timestamp is earlier than the period rules in Reg. (EEC, Euratom)
 * No 1182/71, which generally exclude the starting day and end at the end of
 * the last day. Pending legal review.
 */
export const NIS2_MONTH_COUNTING_NOTE =
  "Adding one calendar month to the exact timestamp is a conservative, earlier-than-legal deadline. Pending legal review.";

/** Input for `buildCsirtTemplate`. */
export interface CsirtTemplateInput {
  countryCode: string;
  incidentTitle: string;
  /** Narrative. `description` and `summary` are accepted when this is blank. */
  incidentSummary?: string;
  description?: string;
  summary?: string;
  severity: IncidentSeverity;
  detectedAt?: Date;
  /** Workspace zone for the detected-at line. Omitted stays UTC, still human-readable. */
  timeZone?: string;
  /** Demo workspace or demo client. The authority email becomes a placeholder. */
  demoSafe?: boolean;
  /** Operator-configured contact. Used when `demoSafe` is not set. */
  contactEmail?: string | null;
}

export const DEMO_CSIRT_CONTACT = "csirt@example.invalid";

/** Output of `buildCsirtTemplate` (plain text, no HTML). */
export interface CsirtTemplate {
  subject: string;
  body: string;
}

/* ------------------------------------------------------------------ */
/* Neutral "empty" shapes                                              */
/* ------------------------------------------------------------------ */

/** Neutral zeroed result returned on malformed/empty input. */
export const EMPTY_INCIDENT_CLASSIFICATION: IncidentClassificationResult = {
  score: 0,
  severity: "low",
  isSignificant: false,
  reasons: [],
  category: "Other",
  categoryId: "TH-000",
  nextDeadline: null,
};

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const HOUR_MS = 60 * 60 * 1000;

/** Product-heuristic thresholds. Not a legal significance test. Pending legal review. */
const SIGNIFICANT_DURATION_MINUTES = 120;
const SIGNIFICANT_AFFECTED_USERS = 1000;
const SIGNIFICANT_LOSS_CENTS = 1_000_000; // EUR 10,000

/** Severity score weights (documented in the header). */
const WEIGHT_PUBLIC_SAFETY = 40;
const WEIGHT_CRITICAL_INFRASTRUCTURE = 35;
const WEIGHT_DATA_INTEGRITY = 30;
const WEIGHT_CROSS_BORDER = 20;
const WEIGHT_AFFECTED_USERS = 20;
const WEIGHT_DURATION = 15;
const WEIGHT_FINANCIAL_LOSS = 15;

/** Severity bands (score thresholds). */
const SEVERITY_CRITICAL = 80;
const SEVERITY_HIGH = 55;
const SEVERITY_MEDIUM = 30;

const DUE_WINDOW_HOURS = 12;

/**
 * Ordered cause-keyword -> taxonomy entry mapping (case-insensitive includes
 * against the normalized cause text; first hit wins).
 *
 * "Data Breach" and "Social Engineering" are declared categories in the
 * ENISAThreat type but have no dedicated catalog entry in this build, so they
 * deterministically resolve to their closest sibling entries:
 *   - data breach        -> TH-002 Advanced Malware Delivery (malware is the
 *     leading breach vector in ENISA Threat Landscape 2024)
 *   - social engineering -> TH-005 Targeted Phishing & BEC (phishing/BEC is
 *     the taxonomy's social-engineering vector)
 * Ordering is deliberate: specific vectors (ransomware, phishing) are checked
 * before generic outcomes (breach), and DDoS keywords before "flooding" so a
 * "DDoS flood" classifies as TH-003, not TH-008.
 */
const CATEGORY_KEYWORD_MAP: ReadonlyArray<{ keyword: string; categoryId: string }> = [
  { keyword: "ransomware", categoryId: "TH-001" },
  { keyword: "ransom", categoryId: "TH-001" },
  { keyword: "extortion", categoryId: "TH-001" },
  { keyword: "malware", categoryId: "TH-002" },
  { keyword: "trojan", categoryId: "TH-002" },
  { keyword: "spyware", categoryId: "TH-002" },
  { keyword: "virus", categoryId: "TH-002" },
  { keyword: "keylogger", categoryId: "TH-002" },
  { keyword: "phishing", categoryId: "TH-005" },
  { keyword: "spear phishing", categoryId: "TH-005" },
  { keyword: "business email compromise", categoryId: "TH-005" },
  { keyword: "bec", categoryId: "TH-005" },
  { keyword: "social engineering", categoryId: "TH-005" },
  { keyword: "smishing", categoryId: "TH-005" },
  { keyword: "vishing", categoryId: "TH-005" },
  { keyword: "ddos", categoryId: "TH-003" },
  { keyword: "denial of service", categoryId: "TH-003" },
  { keyword: "dos attack", categoryId: "TH-003" },
  { keyword: "volumetric", categoryId: "TH-003" },
  { keyword: "botnet", categoryId: "TH-003" },
  { keyword: "supply chain", categoryId: "TH-004" },
  { keyword: "third-party", categoryId: "TH-004" },
  { keyword: "third party", categoryId: "TH-004" },
  { keyword: "supplier", categoryId: "TH-004" },
  { keyword: "vendor compromise", categoryId: "TH-004" },
  { keyword: "insider", categoryId: "TH-006" },
  { keyword: "employee sabotage", categoryId: "TH-006" },
  { keyword: "disgruntled", categoryId: "TH-006" },
  { keyword: "privilege abuse", categoryId: "TH-006" },
  { keyword: "zero-day", categoryId: "TH-007" },
  { keyword: "0-day", categoryId: "TH-007" },
  { keyword: "exploit", categoryId: "TH-007" },
  { keyword: "breach", categoryId: "TH-002" },
  { keyword: "exfiltration", categoryId: "TH-002" },
  { keyword: "data leak", categoryId: "TH-002" },
  { keyword: "unauthorized access", categoryId: "TH-002" },
  { keyword: "natural disaster", categoryId: "TH-008" },
  { keyword: "earthquake", categoryId: "TH-008" },
  { keyword: "hurricane", categoryId: "TH-008" },
  { keyword: "storm", categoryId: "TH-008" },
  { keyword: "flooding", categoryId: "TH-008" },
  { keyword: "fire", categoryId: "TH-008" },
  { keyword: "power outage", categoryId: "TH-008" },
  { keyword: "data center damage", categoryId: "TH-008" },
];

/** Fallback label per taxonomy id (defensive; entry lookup is primary). */
const CATEGORY_ID_LABELS: Record<string, string> = {
  "TH-001": "Ransomware Operations",
  "TH-002": "Advanced Malware Delivery",
  "TH-003": "Volumetric DDoS Attacks",
  "TH-004": "Supply Chain Compromise",
  "TH-005": "Targeted Phishing & BEC",
  "TH-006": "Malicious Insider Activity",
  "TH-007": "Zero-day exploitation",
  "TH-008": "Physical Infrastructure Damage",
};

/**
 * Shown next to every significance result. The numbers above are a product
 * rule. Draft — pending legal review.
 */
export const SIGNIFICANCE_HEURISTIC_LABEL =
  "Product heuristic, not a legal significance test. Draft — pending legal review.";

/**
 * Art. 23(3)(b): considerable material or non-material damage to other
 * natural or legal persons. Product wording. Draft — pending legal review.
 */
export const DAMAGE_TO_OTHER_PERSONS_REASON =
  "Art. 23(3)(b): has caused or is capable of causing considerable material or non-material damage to other natural or legal persons";

/** Significance-criteria option list stored as json string[]. No database enum. */
export const SIGNIFICANCE_CRITERIA_OPTIONS = [
  { id: "operational_disruption", label: "Operational disruption" },
  { id: "financial_loss", label: "Financial loss" },
  { id: "public_safety", label: "Public safety" },
  { id: "third_party_impact", label: "Third-party impact" },
  { id: "damage_to_other_persons", label: DAMAGE_TO_OTHER_PERSONS_REASON },
] as const;

/** Product-heuristic statement per severity band. Not an Article 23(3) finding. */
const SEVERITY_SIGNIFICANCE_STATEMENT: Record<IncidentSeverity, string> = {
  critical:
    "This incident is assessed as CRITICAL under a product heuristic, not a legal significance test. Early-warning notification may apply. Draft — pending legal review.",
  high: "This incident is assessed as HIGH severity under a product heuristic, not a legal significance test. Early-warning notification may apply. Draft — pending legal review.",
  medium:
    "This incident is assessed as MEDIUM severity under a product heuristic, not a legal significance test. Draft — pending legal review.",
  low: "This incident is assessed as LOW severity under a product heuristic and does not currently meet that product threshold. This is not a legal significance test. Draft — pending legal review.",
};

/* ------------------------------------------------------------------ */
/* Sanitization helpers                                                */
/* ------------------------------------------------------------------ */

/** Coerce a number to a non-negative finite value; anything else -> 0. */
const toNonNegative = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;

/** Coerce a flag to a strict boolean (non-true -> false). */
const toFlag = (value: boolean | undefined): boolean => value === true;

/** Coerce a date to a valid Date; invalid input -> `fallback`. */
const toValidDate = (value: Date | undefined, fallback: Date): Date =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value : fallback;

/** A usable instant, or null when the value is missing or invalid. */
const asInstant = (value: Date | null | undefined): Date | null =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value : null;

/** Coerce a severity label to a known band; unknown -> "low". */
const toSeverity = (value: unknown): IncidentSeverity =>
  value === "critical" || value === "high" || value === "medium" || value === "low" ? value : "low";

/** Compute a deadline lifecycle status against the reference clock. */
const deadlineStatus = (deadlineMs: number, nowMs: number): DeadlineStatus => {
  if (nowMs >= deadlineMs) return "overdue";
  if (nowMs >= deadlineMs - DUE_WINDOW_HOURS * HOUR_MS) return "due";
  return "pending";
};

/* ------------------------------------------------------------------ */
/* Category matching                                                   */
/* ------------------------------------------------------------------ */

/**
 * Match a free-text cause against the ENISA threat taxonomy.
 * Case-insensitive keyword matching against `CATEGORY_KEYWORD_MAP`; resolves
 * the winning id through `ENISA_THREAT_TAXONOMY` so the returned category
 * name comes from the taxonomy itself. Falls back to "Other" / "TH-000".
 */
function matchCategory(cause: string): { category: string; categoryId: string } {
  const text = cause.toLowerCase();
  for (const { keyword, categoryId } of CATEGORY_KEYWORD_MAP) {
    if (text.includes(keyword)) {
      const entry = ENISA_THREAT_TAXONOMY.find((t) => t.id === categoryId);
      return {
        category: entry ? entry.name : (CATEGORY_ID_LABELS[categoryId] ?? "Other"),
        categoryId: entry ? entry.id : categoryId,
      };
    }
  }
  return { category: "Other", categoryId: "TH-000" };
}

/* ------------------------------------------------------------------ */
/* Public engine functions                                             */
/* ------------------------------------------------------------------ */

/**
 * Classify a single incident with the product significance heuristic,
 * produce an additive 0-100 severity score, and resolve the ENISA
 * threat category from the free-text cause.
 *
 * Never throws; malformed input yields `EMPTY_INCIDENT_CLASSIFICATION`
 * (score 0, low severity, not significant, category "Other" / "TH-000").
 */
export function classifyIncident(input: IncidentClassificationInput): IncidentClassificationResult {
  if (!input || typeof input !== "object") {
    return { ...EMPTY_INCIDENT_CLASSIFICATION };
  }

  const cause = typeof input.cause === "string" ? input.cause : "";
  const affectedUsers = toNonNegative(input.affectedUsers);
  const durationMinutes = toNonNegative(input.durationMinutes);
  const financialLossCents = toNonNegative(input.financialLossCents);
  const publicSafetyImpact = toFlag(input.publicSafetyImpact);
  const criticalInfrastructureAffected = toFlag(input.criticalInfrastructureAffected);
  const dataIntegrityCompromised = toFlag(input.dataIntegrityCompromised);
  const crossBorderImpact = toFlag(input.crossBorderImpact);
  const thirdPartyImpactDescription = typeof input.thirdPartyImpactDescription === "string"
    ? input.thirdPartyImpactDescription.trim()
    : "";
  const criteria = Array.isArray(input.significanceCriteria) ? input.significanceCriteria : [];
  const thirdPartyTicked = input.thirdPartyImpact === true || criteria.includes("third_party_impact");

  // --- Product significance heuristic (not a legal test) -------------
  const reasons: string[] = [];
  if (durationMinutes > SIGNIFICANT_DURATION_MINUTES) {
    reasons.push("Operational disruption exceeds 120 minutes");
  }
  if (affectedUsers > SIGNIFICANT_AFFECTED_USERS) {
    reasons.push("Large number of users affected (>1000)");
  }
  if (financialLossCents > SIGNIFICANT_LOSS_CENTS) {
    reasons.push("Significant financial loss detected (above EUR 10,000)");
  }
  if (publicSafetyImpact) {
    reasons.push("Direct impact on public safety or public health");
  }
  if (criticalInfrastructureAffected) {
    reasons.push("Critical infrastructure or essential services affected");
  }
  if (dataIntegrityCompromised) {
    reasons.push("Confidentiality, integrity or authenticity of data compromised");
  }
  if (crossBorderImpact) {
    reasons.push("Cross-border impact (entities or users in multiple member states affected)");
  }
  if (thirdPartyImpactDescription.length > 0 || thirdPartyTicked) {
    reasons.push(DAMAGE_TO_OTHER_PERSONS_REASON);
  }
  const isSignificant = reasons.length > 0;

  // --- Severity score (additive, clamped 0-100) ----------------------
  let score = 0;
  if (publicSafetyImpact) score += WEIGHT_PUBLIC_SAFETY;
  if (criticalInfrastructureAffected) score += WEIGHT_CRITICAL_INFRASTRUCTURE;
  if (dataIntegrityCompromised) score += WEIGHT_DATA_INTEGRITY;
  if (crossBorderImpact) score += WEIGHT_CROSS_BORDER;
  if (affectedUsers > SIGNIFICANT_AFFECTED_USERS) score += WEIGHT_AFFECTED_USERS;
  if (durationMinutes > SIGNIFICANT_DURATION_MINUTES) score += WEIGHT_DURATION;
  if (financialLossCents > SIGNIFICANT_LOSS_CENTS) score += WEIGHT_FINANCIAL_LOSS;
  score = Math.max(0, Math.min(100, score));

  const severity: IncidentSeverity =
    score >= SEVERITY_CRITICAL ? "critical" : score >= SEVERITY_HIGH ? "high" : score >= SEVERITY_MEDIUM ? "medium" : "low";

  const { category, categoryId } = matchCategory(cause);

  return {
    score,
    severity,
    isSignificant,
    reasons,
    category,
    categoryId,
    nextDeadline: isSignificant ? "24h" : null,
  };
}

/**
 * Add calendar months in UTC. Day-of-month clamps to the target month,
 * so 31 Jan becomes 28 Feb, or 29 Feb in a leap year. The time of day is kept.
 */
export function addCalendarMonths(date: Date, months: number): Date {
  const day = date.getUTCDate();
  const monthIndex = date.getUTCMonth() + months;
  const year = date.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    year,
    month,
    Math.min(day, lastDay),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds(),
  ));
}

/** True when `offset` carries exactly one finite hours or months value. */
function isOffset(value: unknown): value is Offset {
  if (!value || typeof value !== "object") return false;
  const offset = value as { hours?: unknown; months?: unknown };
  const hours = typeof offset.hours === "number" && Number.isFinite(offset.hours);
  const months = typeof offset.months === "number" && Number.isFinite(offset.months);
  return hours !== months;
}

/** Apply a clock offset. Months use UTC calendar months; hours are exact. */
function applyOffset(from: Date, offset: Offset): Date {
  if ("months" in offset) return addCalendarMonths(from, offset.months);
  return new Date(from.getTime() + offset.hours * HOUR_MS);
}

/**
 * Use `jurisdiction` when it is a complete rules object. Anything else,
 * including a call that passes no options, uses the EU baseline.
 */
function resolveRules(value: Nis2ClockRules | undefined): Nis2ClockRules {
  if (!value || typeof value !== "object") return EU_NIS2_BASELINE_CLOCKS;
  const anchorOk =
    value.anchor === "awareness" || value.anchor === "establishment" || value.anchor === "detection";
  if (!anchorOk) return EU_NIS2_BASELINE_CLOCKS;
  if (typeof value.id !== "string" || typeof value.version !== "string") return EU_NIS2_BASELINE_CLOCKS;
  if (!isOffset(value.earlyWarning) || !isOffset(value.notification) || !isOffset(value.notificationTrustService)) {
    return EU_NIS2_BASELINE_CLOCKS;
  }
  if (value.intermediate != null && !isOffset(value.intermediate)) return EU_NIS2_BASELINE_CLOCKS;
  if (!isOffset(value.final) || !isOffset(value.progress)) return EU_NIS2_BASELINE_CLOCKS;
  if (value.finalAfterHandled != null && !isOffset(value.finalAfterHandled)) return EU_NIS2_BASELINE_CLOCKS;
  return value;
}

/**
 * NIS2 Art. 23(4) reporting deadlines. This is the only deadline function.
 * Callers: incidentClassifier.deadlines, computeIncidentClock, the Nova
 * watchdog, the dashboard clock, the NIS2 board, and CyberIncidentDetail.
 *
 * Offsets come from `options.jurisdiction`, or from EU_NIS2_BASELINE_CLOCKS
 * when that is omitted. On the EU baseline:
 *
 *   - early warning          : anchor + 24h   (Art. 23(4)(a))
 *   - incident notification  : anchor + 72h   (Art. 23(4)(b); 24h for a trust service provider)
 *   - final report           : Art. 23(4)(d), moved by Art. 23(4)(e)
 *   - progress report        : Art. 23(4)(e), only while the incident is
 *     still ongoing at the Art. 23(4)(d) deadline
 *
 * VERIFY: pending legal review.
 * Art. 23(4)(a) and (b) run from becoming aware of the significant incident,
 * not from detection. A missing `awareAt` falls back to detection and
 * sets `awarenessEstimated`.
 * Art. 23(4)(d): the final report is due no later than one calendar month
 * after the incident notification submitted under Art. 23(4)(b). When that
 * submission is recorded, the deadline is that instant plus one calendar
 * month. Otherwise it is awareness (or the detection fallback) + 72h + one
 * calendar month and `finalReportEstimated` is true.
 * Art. 23(4)(e): if the incident is still ongoing at that deadline, a
 * progress report is due then, and the final report is due one calendar
 * month after the incident is handled (`incidentHandledAt`). Pass
 * `ongoing: true`, or a handling time later than the (d) deadline.
 * Art. 23(4)(c), the intermediate report, is only on request and does not
 * move these deadlines. `rules.intermediate` records that offset (null on
 * the EU baseline). This function does not take the request timestamp.
 *
 * Adding one calendar month to the exact UTC timestamp is a conservative,
 * earlier-than-legal deadline (see NIS2_MONTH_COUNTING_NOTE). This is not
 * 30 days.
 *
 * Bulgaria (ZKS Art. 23(5), secondary consolidated text only, not the
 * State Gazette issue): clocks count from establishment ("установяването"), and point 5
 * calls the ongoing-incident report "междинен доклад", which is not the
 * on-request intermediate report in point 3. No country rules are defined
 * in this module. Pass a Nis2ClockRules object as `jurisdiction` when a
 * transposition is added. Pending legal review.
 *
 * The second argument may be a Date (`now`, existing callers) or
 * ReportingDeadlineOptions.
 *
 * Status semantics (injectable `now`, default `new Date()`):
 *   pending  = now is more than 12h before the deadline
 *   due      = now is inside the 12h window before the deadline
 *   overdue  = now is at or past the deadline
 *
 * Never throws: an invalid `detectedAt` anchors the deadlines to `now`;
 * an invalid `now` defaults to the real clock; an invalid awareness,
 * submission, or handling time is treated as not recorded. An unusable
 * `jurisdiction` falls back to EU_NIS2_BASELINE_CLOCKS.
 */
export function getReportingDeadlines(
  detectedAt: Date,
  nowOrOptions?: Date | ReportingDeadlineOptions,
): ReportingDeadlines {
  const options: ReportingDeadlineOptions =
    nowOrOptions instanceof Date || nowOrOptions == null || typeof nowOrOptions !== "object"
      ? { now: nowOrOptions instanceof Date ? nowOrOptions : undefined }
      : nowOrOptions;

  const rules = resolveRules(options.jurisdiction);
  const safeNow = toValidDate(options.now, new Date());
  const safeDetected = toValidDate(detectedAt, safeNow);
  const nowMs = safeNow.getTime();

  const aware = asInstant(options.awareAt);
  const established = asInstant(options.establishedAt);
  let anchor: Date;
  let awarenessEstimated: boolean;
  if (rules.anchor === "detection") {
    anchor = safeDetected;
    awarenessEstimated = false;
  } else if (rules.anchor === "establishment") {
    anchor = established ?? safeDetected;
    awarenessEstimated = established === null;
  } else {
    anchor = aware ?? safeDetected;
    awarenessEstimated = aware === null;
  }

  const notificationOffset =
    options.trustServiceProvider === true ? rules.notificationTrustService : rules.notification;
  const earlyWarning = applyOffset(anchor, rules.earlyWarning);
  const incidentNotification = applyOffset(anchor, notificationOffset);
  const submitted = asInstant(options.notificationSubmittedAt);
  const hasSubmission = submitted !== null;
  const notificationInstant = hasSubmission ? submitted : incidentNotification;
  const articleD = applyOffset(notificationInstant, rules.final);
  const progressInstant = applyOffset(notificationInstant, rules.progress);

  const handled = asInstant(options.incidentHandledAt);
  const handledByDeadline = handled !== null && handled.getTime() <= articleD.getTime();
  const handledAfterDeadline = handled !== null && handled.getTime() > articleD.getTime();
  const progressReportRequired =
    !handledByDeadline && (options.ongoing === true || handledAfterDeadline);

  let finalReport = articleD;
  let finalReportPendingHandling = false;
  let finalReportEstimated = !hasSubmission;
  let finalReportUnlimited = false;
  if (progressReportRequired) {
    if (handled) {
      if (rules.finalAfterHandled == null) {
        // No statutory limit after handling. Keep the (d) instant on the
        // Date field and force the status to pending so it is not overdue.
        finalReportEstimated = false;
        finalReportUnlimited = true;
      } else {
        finalReport = applyOffset(handled, rules.finalAfterHandled);
        finalReportEstimated = false;
      }
    } else {
      finalReportPendingHandling = true;
      finalReportEstimated = true;
    }
  }

  const progressReport = progressReportRequired ? progressInstant : null;
  const statusFor = (deadlineMs: number): DeadlineStatus => {
    const status = deadlineStatus(deadlineMs, nowMs);
    if (options.reportingClosed === true && status === "overdue") return "pending";
    return status;
  };

  return {
    earlyWarning,
    incidentNotification,
    finalReport,
    progressReport,
    earlyWarningStatus: statusFor(earlyWarning.getTime()),
    incidentNotificationStatus: statusFor(incidentNotification.getTime()),
    finalReportStatus: finalReportPendingHandling || finalReportUnlimited
      ? "pending"
      : statusFor(finalReport.getTime()),
    progressReportStatus: progressReport
      ? statusFor(progressReport.getTime())
      : null,
    awarenessEstimated,
    finalReportEstimated,
    progressReportEstimated: progressReportRequired && !hasSubmission,
    progressReportRequired,
    finalReportPendingHandling,
    appliedRules: { id: rules.id, version: rules.version },
  };
}

function formatCsirtInstant(value: Date, timeZone?: string): string {
  const zone = (timeZone || "").trim() || "UTC";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: zone,
      timeZoneName: "short",
    }).format(value);
  } catch {
    return value.toISOString();
  }
}

function csirtContactEmail(
  authority: { incidentEmail?: string | null; email?: string | null } | undefined,
  input: CsirtTemplateInput | null | undefined,
): string {
  if (input?.demoSafe === true) return DEMO_CSIRT_CONTACT;
  const configured = (input?.contactEmail ?? "").trim();
  if (configured) return configured;
  return (authority?.incidentEmail ?? authority?.email ?? "").trim();
}

/**
 * Build a concise plain-text CSIRT notification template addressed to the
 * NIS2 competent authority for `countryCode` (registry: lib/nis2/
 * competent-authorities.ts). Unknown country codes produce generic
 * "competent authority" wording. Never throws; invalid detected-at falls
 * back to the current time.
 */
export function buildCsirtTemplate(input: CsirtTemplateInput): CsirtTemplate {
  try {
    const title = (input?.incidentTitle ?? "").trim() || "Untitled incident";
    const severity = toSeverity(input?.severity);
    const summary = [input?.incidentSummary, input?.description, input?.summary]
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .find((value) => value.length > 0) ?? "";
    const detected = toValidDate(input?.detectedAt, new Date());
    const countryCode = (input?.countryCode ?? "").trim().toUpperCase();

    const authority = COMPETENT_AUTHORITIES.find((ca) => ca.countryCode === countryCode);

    const subject = `[NIS2] Incident notification: ${title} (${severity})`;

    const lines: string[] = [
      `NIS2 INCIDENT NOTIFICATION - ${title.toUpperCase()}`,
      "=============================================",
      "",
      `Severity: ${severity}`,
      `Detected at: ${formatCsirtInstant(detected, input?.timeZone)}`,
      "",
      "Product significance heuristic (not a legal test):",
      SEVERITY_SIGNIFICANCE_STATEMENT[severity],
      "",
      "Summary:",
      summary ? summary : "(not provided)",
      "",
      "Report to:",
    ];

    if (authority) {
      const acronym = authority.acronym ? ` (${authority.acronym})` : "";
      lines.push(`${authority.authorityName}${acronym} - ${authority.countryName}`);
      const contactEmail = csirtContactEmail(authority, input);
      if (contactEmail) {
        lines.push(`Email: ${contactEmail}`);
      }
      if (authority.reportingPortal) {
        lines.push(`Reporting portal: ${authority.reportingPortal}`);
      }
      lines.push(`Website: ${authority.website}`);
    } else {
      lines.push(
        "The competent authority for NIS2 incident reporting in the member state where the entity is established.",
        `No authority registry entry exists for country code "${countryCode}". Verify the correct authority before sending.`
      );
    }

    lines.push(
      "",
      "This template was generated by GRCompliance. Verify current national reporting requirements before submission."
    );

    return { subject, body: lines.join("\n") };
  } catch {
    // Absolute safety net — the template builder must never throw.
    return {
      subject: "[NIS2] Incident notification",
      body: "NIS2 incident notification template. Verify the correct competent authority before submission.",
    };
  }
}
