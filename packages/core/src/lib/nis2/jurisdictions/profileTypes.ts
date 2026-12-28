/**
 * Versioned NIS2 member-state profiles.
 *
 * Legal fields stay on the EU baseline unless a profile cites them.
 * NL and BG are the only packs whose clocks are applied, and both stay
 * "Draft - pending legal review" until sign-off.
 */

import type { EUCountryCode } from "../competent-authorities";
import type { ClockAnchor, Nis2ClockRules } from "./types";

export const DRAFT_PENDING_LEGAL_REVIEW = "Draft - pending legal review" as const;

export type ProfileStatus = typeof DRAFT_PENDING_LEGAL_REVIEW | "verified";

export interface SourceRef {
  title: string;
  article?: string;
  url: string;
  /** Day the plan's research read the source, YYYY-MM-DD. */
  retrievedAt: string;
  primary: boolean;
  /** Evidence grade from the country-pack plan. Not a legal verdict. */
  grade?: "A" | "B" | "C" | "T";
}

export interface BilingualLabel {
  /** National-language wording. Quoted from the sourced text when we have it. */
  national: string;
  en: string;
}

export interface JurisdictionLabels {
  /** ISO 639-1 code of `national`. English is always the working copy. */
  language: string;
  anchor: BilingualLabel;
  stages: Record<string, BilingualLabel>;
}

export interface JurisdictionProfile {
  id: string;
  code: "EU" | EUCountryCode;
  version: string;
  status: ProfileStatus;
  sources: SourceRef[];
  /** Set only after verification. Empty while the pack is draft. */
  verifiedBy: string | null;
  /** Person assigned to review. Not a claim that verification is done. */
  reviewer: string | null;
  /** Approver. Empty until sign-off. */
  approvedBy: string | null;
  /**
   * Reviewer notes stay off the status card. User-facing copy is the draft
   * badge, the law fields, and a public in-force note when one exists.
   */
  reviewerNote?: string;
  /** Inclusive ISO date. A profile is selectable on or after this day. */
  validFrom: string;
  validTo?: string;
  /**
   * National clocks are applied only when this is true.
   * False means the registry uses EU_NIS2_BASELINE_CLOCKS.
   */
  nationalClocksEnabled: boolean;
  law: { name: string; nameLocal: string; citation: string };
  transposition: {
    status: "transposed" | "partial" | "draft" | "none";
    /** ISO date when sourced. Null when the plan does not give a verified date. */
    inForceFrom: string | null;
    note?: string;
  };
  authorities: { name: string; role: "competent" | "spoc" | "supervisor"; url?: string }[];
  csirts: { name: string; url?: string }[];
  /** Portal shown on the free status card. */
  portal: { name: string; url?: string } | null;
  /**
   * Clock rules. Null when nothing sourced is safe to store.
   * PL stores a detection anchor here but nationalClocksEnabled is false,
   * so the registry does not apply it.
   */
  clocks: Nis2ClockRules | null;
  labels: JurisdictionLabels | null;
  /** Paid pack only. */
  reportingDetail: {
    summary: BilingualLabel;
    reportTo: ("csirt" | "authority" | "sector_csirt")[];
  } | null;
  extraNotices: {
    id: string;
    label: BilingualLabel;
    due: "without_undue_delay" | string;
    recipient: string;
    article: string;
  }[] | null;
  registration: {
    model: "self" | "authority_designation";
    summary: BilingualLabel;
    changeDeadline: string | null;
  } | null;
  management: { summary: BilingualLabel } | null;
  penalties: { summary: BilingualLabel } | null;
  /** Product choice D21. Not a claim that a statutory form exists in each language. */
  templateLanguages: string[] | null;
  scopeNote: string | null;
  /** True when the law says "without undue delay" alongside the outer limit. */
  immediateWording: boolean | null;
}

export interface Nis2StatusCard {
  code: string;
  countryName: string;
  id: string;
  version: string;
  status: ProfileStatus;
  reviewer: string | null;
  verifiedBy: string | null;
  approvedBy: string | null;
  lawName: string;
  lawNameLocal: string;
  citation: string;
  transposition: JurisdictionProfile["transposition"]["status"];
  inForceFrom: string | null;
  inForceNote: string | null;
  authorities: { name: string }[];
  csirts: { name: string }[];
  portal: string | null;
  portalUrl: string | null;
  /** True only for a pack that applies its own national clocks (NL, BG). */
  nationalRules: boolean;
  sources: SourceRef[];
  warning: string | null;
}

export interface Nis2PackBody {
  clocks: Nis2ClockRules;
  legalAnchor: ClockAnchor;
  /** D20 column. Establishment uses aware_at. Detection uses detected_at. */
  anchorField: "aware_at" | "detected_at";
  labels: JurisdictionLabels;
  reportingDetail: NonNullable<JurisdictionProfile["reportingDetail"]>;
  extraNotices: NonNullable<JurisdictionProfile["extraNotices"]>;
  registration: JurisdictionProfile["registration"];
  management: JurisdictionProfile["management"];
  penalties: JurisdictionProfile["penalties"];
  templateLanguages: string[];
  scopeNote: string | null;
  immediateWording: boolean;
}

export const EARLIEST_DEADLINE_BANNER_LABEL =
  "Earliest deadline is a product choice, not a legal conclusion.";

/** Shown instead of the draft badge when the country has no national clock pack. */
export const EU_DIRECTIVE_BASELINE_LABEL = "Uses the Directive (EU) 2022/2555 baseline";

/**
 * User-facing clock label. Establishment is stored on the awareness time
 * (D20), so the label says that instead of naming the database column.
 */
export function publicAnchorLabel(anchor: ClockAnchor): string {
  if (anchor === "establishment") return "Establishment, counted from the awareness time";
  if (anchor === "detection") return "Starts from the detection time";
  return "Starts from the awareness time";
}

export const PACK_LOCKED_WARNING =
  "This country pack is included with paid plans. Deadlines shown use the Directive (EU) 2022/2555 baseline.";

/**
 * Reviewer notes that must not reach the status card. Legal deadline
 * values are not stored in these notes.
 */
const INTERNAL_REVIEWER_NOTE = /\bVERIFY\b|the plan read|\bgrade [A-Z]\b|\bin the plan\b|\bD17\b|truncated in the plan/i;

/** Null when the note is an internal reviewer comment. Public notes pass through. */
export function publicInForceNote(note: string | null | undefined): string | null {
  const text = note?.trim();
  if (!text) return null;
  if (INTERNAL_REVIEWER_NOTE.test(text)) return null;
  return text;
}

export function unverifiedNationalRulesWarning(countryName: string): string {
  return `National NIS2 rules for ${countryName} are not yet verified. Deadlines use the Directive (EU) 2022/2555 baseline.`;
}

export function notInForceWarning(countryName: string): string {
  return `No national NIS2 law in force in ${countryName}. Showing the Directive baseline. National rules are not yet verified.`;
}

/** D20: awareness and establishment read aware_at. Detection reads detected_at. */
export function anchorFieldFor(anchor: ClockAnchor): "aware_at" | "detected_at" {
  return anchor === "detection" ? "detected_at" : "aware_at";
}
