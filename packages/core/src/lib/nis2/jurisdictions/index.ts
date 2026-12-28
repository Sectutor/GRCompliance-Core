/**
 * Jurisdiction registry.
 *
 * getProfile returns the member-state record. National clocks are applied
 * only for an enabled pack whose version is in force on the incident date.
 * Every other country uses EU_NIS2_BASELINE_CLOCKS and a warning.
 */

import { EU_COUNTRIES, type EUCountryCode } from "../competent-authorities";
import { BE_PROFILE } from "./be.v2026-10";
import { BG_PROFILE } from "./bg.v2026-10";
import { CEE_PROFILES } from "./cee.v2026-10";
import { DE_PROFILE } from "./de.v2026-10";
import { EU_PROFILE } from "./eu.baseline.v2026-10";
import { IT_PROFILE } from "./it.v2026-10";
import { NL_PROFILE } from "./nl.v2026-10";
import { NORDICS_DACH_BENELUX_PROFILES } from "./nordics-dach-benelux.v2026-10";
import { PL_PROFILE } from "./pl.v2026-10";
import { SOUTH_BALTICS_MED_PROFILES } from "./south-baltics-med.v2026-10";
import {
  notInForceWarning,
  PACK_LOCKED_WARNING,
  publicInForceNote,
  unverifiedNationalRulesWarning,
  type JurisdictionProfile,
  type Nis2PackBody,
  type Nis2StatusCard,
} from "./profileTypes";
import { STUB_PROFILES } from "./stubs.v2026-10";
import { presentBilingualQuotation, presentJurisdictionLabels } from "../../i18n/legalCatalog";
import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";

export const JURISDICTION_PROFILES: JurisdictionProfile[] = [
  EU_PROFILE,
  NL_PROFILE,
  BG_PROFILE,
  DE_PROFILE,
  BE_PROFILE,
  IT_PROFILE,
  PL_PROFILE,
  ...NORDICS_DACH_BENELUX_PROFILES,
  ...CEE_PROFILES,
  ...SOUTH_BALTICS_MED_PROFILES,
  ...STUB_PROFILES,
];

/**
 * All 24 transposed EU Member State packs (Premium-gated via presentJurisdiction
 * and premiumClientProcedure). FR, ES, and IE remain on status-card stubs until transposed.
 */
const ENABLED_PACKS = new Set<string>([
  "NL", "BG", "DE", "BE", "IT", "PL",
  "AT", "LU", "SE", "DK", "FI",
  "CZ", "RO", "HU", "SK", "HR", "SI",
  "PT", "GR", "EE", "LV", "LT", "CY", "MT",
]);

export interface ProfileResolution {
  requestedCode: string;
  profile: JurisdictionProfile;
  /** True when the deadlines are the Directive baseline rather than a pack. */
  fallback: boolean;
  appliedClocks: Nis2ClockRules;
  warning: string | null;
}

function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function countryName(code: string): string {
  if (code === "EU") return "European Union";
  return EU_COUNTRIES.find((country) => country.code === code)?.name ?? code;
}

export function isEuCountryCode(code: string): code is EUCountryCode {
  return EU_COUNTRIES.some((country) => country.code === code);
}

function profilesFor(code: string): JurisdictionProfile[] {
  return JURISDICTION_PROFILES.filter((profile) => profile.code === code);
}

function inForce(profile: JurisdictionProfile, day: string): boolean {
  if (profile.validFrom > day) return false;
  if (profile.validTo && profile.validTo < day) return false;
  return true;
}

function warningFor(profile: JurisdictionProfile, clocksApplied: boolean): string | null {
  if (profile.code === "EU") return null;
  const name = countryName(profile.code);
  if (profile.transposition.status !== "transposed") {
    return notInForceWarning(name);
  }
  if (!clocksApplied) {
    return unverifiedNationalRulesWarning(name);
  }
  return null;
}

/**
 * Resolve a country on a date. Unknown codes and dates before validFrom
 * fall back to the EU profile. Known countries keep their status card;
 * clocks fall back unless the pack is enabled and in force.
 */
export function getProfile(code: string | null | undefined, at: Date = new Date()): ProfileResolution {
  const requested = (code ?? "").trim().toUpperCase();
  const day = isoDay(at);
  if (requested === "EU" || requested === "") {
    return {
      requestedCode: requested || "EU",
      profile: EU_PROFILE,
      fallback: requested !== "EU" && requested !== "",
      appliedClocks: EU_NIS2_BASELINE_CLOCKS,
      warning: requested && requested !== "EU"
        ? unverifiedNationalRulesWarning(requested)
        : null,
    };
  }

  const matches = profilesFor(requested).sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const profile = matches.length ? matches[matches.length - 1] : null;
  if (!profile) {
    return {
      requestedCode: requested,
      profile: EU_PROFILE,
      fallback: true,
      appliedClocks: EU_NIS2_BASELINE_CLOCKS,
      warning: unverifiedNationalRulesWarning(requested),
    };
  }

  const clocksApplied = profile.nationalClocksEnabled
    && profile.clocks != null
    && ENABLED_PACKS.has(profile.code)
    && inForce(profile, day);

  if (!inForce(profile, day)) {
    return {
      requestedCode: requested,
      profile,
      fallback: true,
      appliedClocks: EU_NIS2_BASELINE_CLOCKS,
      warning: `The ${profile.code} profile ${profile.version} is not in force on ${day}. ${unverifiedNationalRulesWarning(countryName(profile.code))}`,
    };
  }

  return {
    requestedCode: requested,
    profile,
    fallback: !clocksApplied,
    appliedClocks: clocksApplied && profile.clocks ? profile.clocks : EU_NIS2_BASELINE_CLOCKS,
    warning: warningFor(profile, clocksApplied),
  };
}

export function listStatusProfiles(): JurisdictionProfile[] {
  return JURISDICTION_PROFILES.filter((profile) => profile.code !== "EU");
}

export function toStatusCard(resolution: ProfileResolution): Nis2StatusCard {
  const profile = resolution.profile;
  return {
    code: profile.code,
    countryName: countryName(profile.code),
    id: profile.id,
    version: profile.version,
    status: profile.status,
    reviewer: profile.reviewer,
    verifiedBy: profile.verifiedBy,
    approvedBy: profile.approvedBy,
    lawName: profile.law.name,
    lawNameLocal: profile.law.nameLocal,
    citation: profile.law.citation,
    transposition: profile.transposition.status,
    inForceFrom: profile.transposition.inForceFrom,
    inForceNote: publicInForceNote(profile.transposition.note),
    authorities: profile.authorities.map((authority) => ({ name: authority.name })),
    csirts: profile.csirts.map((csirt) => ({ name: csirt.name })),
    portal: profile.portal?.name ?? null,
    portalUrl: profile.portal?.url ?? null,
    nationalRules: profile.nationalClocksEnabled === true && profile.clocks != null && ENABLED_PACKS.has(profile.code),
    sources: profile.sources,
    warning: resolution.warning,
  };
}

export function toPackBody(resolution: ProfileResolution): Nis2PackBody | null {
  const profile = resolution.profile;
  if (!profile.nationalClocksEnabled || !profile.clocks || !profile.labels || !profile.reportingDetail) {
    return null;
  }
  if (resolution.fallback) return null;
  return {
    clocks: profile.clocks,
    legalAnchor: profile.clocks.anchor,
    anchorField: profile.clocks.anchor === "detection" ? "detected_at" : "aware_at",
    labels: presentJurisdictionLabels(profile.labels),
    reportingDetail: {
      ...profile.reportingDetail,
      summary: presentBilingualQuotation(profile.reportingDetail.summary),
    },
    extraNotices: (profile.extraNotices ?? []).map((notice) => ({
      ...notice,
      label: presentBilingualQuotation(notice.label),
    })),
    registration: profile.registration
      ? { ...profile.registration, summary: presentBilingualQuotation(profile.registration.summary) }
      : null,
    management: profile.management
      ? { summary: presentBilingualQuotation(profile.management.summary) }
      : null,
    penalties: profile.penalties
      ? { summary: presentBilingualQuotation(profile.penalties.summary) }
      : null,
    templateLanguages: profile.templateLanguages ?? ["en"],
    scopeNote: profile.scopeNote,
    immediateWording: profile.immediateWording === true,
  };
}

export interface JurisdictionPresentation {
  statusCard: Nis2StatusCard;
  /** Paid pack content. Null on the free tier and for countries without a pack. */
  pack: Nis2PackBody | null;
  appliedClocks: Nis2ClockRules;
  fallback: boolean;
  warning: string | null;
  packLocked: boolean;
}

/**
 * Free callers get the status card and the EU baseline clocks.
 * Paid callers also get the NL or BG pack. The decision flag is the
 * `allowed` boolean from resolvePremiumDecision.
 */
export function presentJurisdiction(
  code: string,
  allowed: boolean,
  at: Date = new Date(),
): JurisdictionPresentation {
  const resolution = getProfile(code, at);
  const pack = allowed ? toPackBody(resolution) : null;
  const packLocked = !allowed && resolution.profile.nationalClocksEnabled && !resolution.fallback;
  const appliedClocks = allowed ? resolution.appliedClocks : EU_NIS2_BASELINE_CLOCKS;
  const fallback = appliedClocks.id === EU_NIS2_BASELINE_CLOCKS.id;
  let warning = resolution.warning;
  if (packLocked) {
    warning = PACK_LOCKED_WARNING;
  } else if (!allowed && resolution.profile.nationalClocksEnabled && resolution.fallback) {
    warning = resolution.warning;
  }
  return {
    statusCard: {
      ...toStatusCard(resolution),
      warning,
    },
    pack,
    appliedClocks,
    fallback,
    warning,
    packLocked,
  };
}

export function profileIssues(profile: JurisdictionProfile): string[] {
  const issues: string[] = [];
  if (!profile.id || !profile.version || !profile.status) issues.push(`${profile.code}: missing id, version, or status`);
  if (!profile.sources.length) issues.push(`${profile.code}: no sources`);
  for (const source of profile.sources) {
    if (!source.title || !source.url.startsWith("https://") || !source.retrievedAt) {
      issues.push(`${profile.code}: incomplete source`);
    }
  }
  if (profile.status === "verified" && (!profile.verifiedBy || !profile.approvedBy)) {
    issues.push(`${profile.code}: verified requires verifiedBy and approvedBy`);
  }
  if (profile.nationalClocksEnabled) {
    if (!ENABLED_PACKS.has(profile.code)) issues.push(`${profile.code}: pack enabled outside enabled packs`);
    if (!profile.clocks) issues.push(`${profile.code}: enabled pack has no clocks`);
    if (!profile.labels) issues.push(`${profile.code}: enabled pack has no labels`);
    if (profile.verifiedBy) issues.push(`${profile.code}: draft pack must not set verifiedBy`);
    if (profile.approvedBy) issues.push(`${profile.code}: draft pack must not set approvedBy`);
  }
  if (profile.clocks && !profile.nationalClocksEnabled && profile.code !== "EU" && profile.code !== "PL") {
    issues.push(`${profile.code}: unverified profile stores clocks`);
  }
  return issues;
}
