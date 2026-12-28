/**
 * Board-summary figures for DORA.
 *
 * Critical-function coverage reads the register: a function marked critical
 * or important, the ICT services linked to it, and the service flag.
 * Major ICT incidents read the DORA reporting-clock columns. A count of zero
 * means the register was read and nothing is marked, which is different from
 * a figure the product cannot store.
 * Open DORA gaps read a DORA gap assessment when it has answers, otherwise
 * enrolled DORA requirements. No rows is zero, with source "none".
 */

import { doraReportingDeadlines } from "../cyber/doraReporting";

export const DORA_NOT_AVAILABLE = "not_available" as const;

export type DoraMetric = number | typeof DORA_NOT_AVAILABLE;

export interface DoraVendorRow {
  criticality?: string | null;
  category?: string | null;
  nis2Category?: string | null;
}

export interface DoraGapAssessmentRow {
  id: number;
}

export interface DoraGapResponseRow {
  currentStatus?: string | null;
}

/** An enrolled DORA catalogue control. Applicability "not_applicable" is out of the count. */
export interface DoraRequirementGapRow {
  status?: string | null;
  applicability?: string | null;
}

export type DoraGapSource = "assessment" | "requirements" | "none";

export interface DoraOpenGaps {
  count: number;
  source: DoraGapSource;
}

export interface DoraIncidentRow {
  title?: string | null;
  severity?: string | null;
  isSignificant?: boolean | null;
  reportedToAuthorities?: boolean | null;
  earlyWarningSentAt?: Date | string | null;
  notificationSubmittedAt?: Date | string | null;
  intermediateReportSentAt?: Date | string | null;
  finalReportSentAt?: Date | string | null;
  doraMajor?: boolean | null;
  doraClassifiedAt?: unknown;
  doraAwareAt?: unknown;
  doraInitialReportSentAt?: unknown;
  doraIntermediateReportSentAt?: unknown;
  doraIntermediateReports?: unknown;
  doraFinalReportSentAt?: unknown;
}

export interface DoraFunctionRow {
  id: number;
  isCriticalOrImportant?: boolean | null;
}

export interface DoraIctServiceRow {
  id: number;
  supportsCriticalOrImportantFunction?: boolean | null;
}

export interface DoraFunctionLinkRow {
  functionId: number;
  ictServiceId: number;
}

export interface DoraCriticalFunctionCoverage {
  criticalFunctions: number;
  coveredFunctions: number;
  servicesSupporting: number;
}

export interface DoraReportingRollup {
  overdue: number;
  due: number;
  pending: number;
  submitted: number;
}

export interface DoraBoardSection {
  criticalIctProviders: DoraMetric;
  criticalFunctionCoverage: DoraCriticalFunctionCoverage;
  openDoraGaps: number;
  /** Where openDoraGaps was read from. "none" is a zero state, not a missing figure. */
  openDoraGapSource: DoraGapSource;
  majorIctIncidents: number;
  majorIctReportingStatus: DoraReportingRollup;
}

const UNCLASSIFIED = new Set(["", "unassigned", "n/a", "na", "none", "-"]);
const CLOSED_GAP = new Set(["implemented", "not_applicable", "not applicable"]);
const ICT_HINT = /\b(ict|cloud|saas|iaas|paas|hosting|software|telecom|technology|data centre|data center)\b/i;

function isClosedGap(status: string | null | undefined): boolean {
  return CLOSED_GAP.has((status ?? "").trim().toLowerCase());
}

function classifiedText(vendor: DoraVendorRow): string | null {
  const parts = [vendor.category, vendor.nis2Category]
    .map((value) => (value ?? "").trim())
    .filter((value) => !UNCLASSIFIED.has(value.toLowerCase()));
  return parts.length > 0 ? parts.join(" ") : null;
}

function isCriticalVendor(criticality: string | null | undefined): boolean {
  const text = (criticality ?? "").trim().toLowerCase();
  return text === "high" || text.includes("critical");
}

export function countCriticalIctProviders(vendors: readonly DoraVendorRow[]): DoraMetric {
  if (vendors.length === 0) return 0;
  const classified = vendors
    .map((vendor) => classifiedText(vendor))
    .filter((text): text is string => text != null);
  if (classified.length === 0) return DORA_NOT_AVAILABLE;
  return vendors.filter((vendor) => {
    const text = classifiedText(vendor);
    return text != null && isCriticalVendor(vendor.criticality) && ICT_HINT.test(text);
  }).length;
}

/**
 * Open DORA gaps.
 *
 * A DORA gap assessment with answers wins. Otherwise enrolled DORA
 * requirements count: anything that is not implemented or not applicable
 * is open. When neither register has rows, the count is zero. That is a
 * zero state the product can store, not a figure it cannot read.
 */
export function countOpenDoraGaps(
  assessments: readonly DoraGapAssessmentRow[],
  responses: readonly DoraGapResponseRow[],
  requirements: readonly DoraRequirementGapRow[] = [],
): DoraOpenGaps {
  if (assessments.length > 0 && responses.length > 0) {
    return {
      count: responses.filter((response) => !isClosedGap(response.currentStatus)).length,
      source: "assessment",
    };
  }
  const applicable = requirements.filter((row) => (row.applicability ?? "").trim().toLowerCase() !== "not_applicable");
  if (applicable.length > 0) {
    return {
      count: applicable.filter((row) => !isClosedGap(row.status)).length,
      source: "requirements",
    };
  }
  return { count: 0, source: "none" };
}

export function openDoraGapNoteKey(source: DoraGapSource | null | undefined): "doraOpenGapsFromAssessment" | "doraOpenGapsFromRequirements" | "doraOpenGapsNone" {
  if (source === "assessment") return "doraOpenGapsFromAssessment";
  if (source === "requirements") return "doraOpenGapsFromRequirements";
  return "doraOpenGapsNone";
}

export function countCriticalFunctionCoverage(input: {
  functions?: readonly DoraFunctionRow[] | null;
  services?: readonly DoraIctServiceRow[] | null;
  links?: readonly DoraFunctionLinkRow[] | null;
}): DoraCriticalFunctionCoverage {
  const functions = input.functions ?? [];
  const services = input.services ?? [];
  const links = input.links ?? [];
  const critical = functions.filter((row) => row.isCriticalOrImportant === true);
  const linked = new Set(links.map((link) => link.functionId));
  return {
    criticalFunctions: critical.length,
    coveredFunctions: critical.filter((row) => linked.has(row.id)).length,
    servicesSupporting: services.filter((row) => row.supportsCriticalOrImportantFunction === true).length,
  };
}

export function rollUpMajorIctReporting(
  incidents: readonly DoraIncidentRow[],
  now?: unknown,
): { majorIctIncidents: number; majorIctReportingStatus: DoraReportingRollup } {
  const rollup: DoraReportingRollup = { overdue: 0, due: 0, pending: 0, submitted: 0 };
  let majorIctIncidents = 0;
  for (const incident of incidents) {
    if (incident.doraMajor !== true) continue;
    majorIctIncidents += 1;
    const clocks = doraReportingDeadlines({
      classifiedAt: incident.doraClassifiedAt,
      awareAt: incident.doraAwareAt,
      initialSubmittedAt: incident.doraInitialReportSentAt,
      intermediateSubmittedAt: incident.doraIntermediateReports ?? incident.doraIntermediateReportSentAt,
      finalSubmittedAt: incident.doraFinalReportSentAt,
      now,
    });
    for (const stage of [clocks.initial, clocks.intermediate, clocks.final]) {
      rollup[stage.status] += 1;
    }
  }
  return { majorIctIncidents, majorIctReportingStatus: rollup };
}

export function buildDoraBoardSection(input: {
  vendors: readonly DoraVendorRow[];
  doraAssessments: readonly DoraGapAssessmentRow[];
  doraResponses: readonly DoraGapResponseRow[];
  doraRequirements?: readonly DoraRequirementGapRow[] | null;
  incidents: readonly DoraIncidentRow[];
  functions?: readonly DoraFunctionRow[] | null;
  services?: readonly DoraIctServiceRow[] | null;
  links?: readonly DoraFunctionLinkRow[] | null;
  now?: unknown;
}): DoraBoardSection {
  const reporting = rollUpMajorIctReporting(input.incidents, input.now);
  const gaps = countOpenDoraGaps(input.doraAssessments, input.doraResponses, input.doraRequirements ?? []);
  return {
    criticalIctProviders: countCriticalIctProviders(input.vendors),
    criticalFunctionCoverage: countCriticalFunctionCoverage(input),
    openDoraGaps: gaps.count,
    openDoraGapSource: gaps.source,
    majorIctIncidents: reporting.majorIctIncidents,
    majorIctReportingStatus: reporting.majorIctReportingStatus,
  };
}
