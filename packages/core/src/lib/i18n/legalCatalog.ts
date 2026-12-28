import { NIS2_NL_PACK_STATUS, NIS2_NL_REQUIREMENTS, NIS2_NL_REVIEW_LABEL } from "../../data/frameworks/nis2NlCbw";
import { DEPLOYER_OBLIGATIONS, EU_AI_ACT_RULE_SET, PROVIDER_OBLIGATIONS } from "../ai-governance/rules/eu-ai-act.v2026-10";
import { DRAFT_LEGAL_BADGE, type RuleSignoff } from "../ai-governance/rules/signoff";
import type { JurisdictionLabels } from "../nis2/jurisdictions/profileTypes";
import {
  resolveCatalogField,
  type CatalogTranslationRow,
  type CatalogWatch,
} from "./catalogTranslation";

/**
 * Legal catalog fields (AI Act obligation titles, Cbw kit text).
 * No machine translation is stored. A locale row is a sibling the reader
 * may consult. Draft and stale rows never replace the English sentence.
 * A verified locale row does not change the English module's sign-off.
 * Jurisdiction quotations are not fields here: the screen keeps the
 * national quotation and the English working copy.
 */
export const AI_ACT_OBLIGATION_ENTITY = "ai_act_obligation";
export const CBW_REQUIREMENT_ENTITY = "cbw_requirement";

const AI_ACT_OBLIGATIONS = [...PROVIDER_OBLIGATIONS, ...DEPLOYER_OBLIGATIONS];

export interface LegalLocaleSlot {
  entityType: string;
  entityKey: string;
  field: string;
  /** Legal sentences are not machine-seeded. */
  machineText: null;
}

export function legalCatalogWatches(): CatalogWatch[] {
  const watches: CatalogWatch[] = [];
  for (const item of AI_ACT_OBLIGATIONS) {
    watches.push({
      entityType: AI_ACT_OBLIGATION_ENTITY,
      entityKey: item.code,
      field: "title",
      sourceText: item.title,
    });
  }
  for (const requirement of NIS2_NL_REQUIREMENTS) {
    watches.push(
      { entityType: CBW_REQUIREMENT_ENTITY, entityKey: requirement.controlId, field: "name", sourceText: requirement.name },
      { entityType: CBW_REQUIREMENT_ENTITY, entityKey: requirement.controlId, field: "requirementText", sourceText: requirement.requirementText },
    );
  }
  return watches;
}

export function legalLocaleSlots(): LegalLocaleSlot[] {
  return legalCatalogWatches().map((watch) => ({
    entityType: watch.entityType,
    entityKey: watch.entityKey,
    field: watch.field,
    machineText: null,
  }));
}

export function aiActObligationTitle(code: string): string {
  return AI_ACT_OBLIGATIONS.find((item) => item.code === code)?.title ?? "";
}

export interface PresentedAiActObligation {
  code: string;
  title: string;
  badge: typeof DRAFT_LEGAL_BADGE;
  signoff: RuleSignoff;
  untranslated: boolean;
}

/**
 * The badge and the English module sign-off are not locale fields.
 * `signoff.status` stays the English module's status even when the
 * locale row is `verified`.
 */
export function presentAiActObligation(input: {
  code: string;
  locale?: string | null;
  entitled: boolean;
  translation?: CatalogTranslationRow | null;
}): PresentedAiActObligation {
  const resolved = resolveCatalogField({
    source: aiActObligationTitle(input.code),
    locale: input.locale,
    entitled: input.entitled,
    translation: input.translation,
  });
  return {
    code: input.code,
    title: resolved.text,
    badge: DRAFT_LEGAL_BADGE,
    signoff: EU_AI_ACT_RULE_SET.signoff,
    untranslated: resolved.untranslated,
  };
}

export function presentAiActObligations(input: {
  locale?: string | null;
  entitled: boolean;
  translations?: ReadonlyMap<string, CatalogTranslationRow>;
}): PresentedAiActObligation[] {
  return AI_ACT_OBLIGATIONS.map((item) => presentAiActObligation({
    code: item.code,
    locale: input.locale,
    entitled: input.entitled,
    translation: input.translations?.get(`${item.code}\0title`) ?? null,
  }));
}

export function presentCbwPack<T extends {
  status: string;
  reviewLabel: string;
  requirements: Array<{ controlId: string; name: string; requirementText: string }>;
}>(
  pack: T,
  input: {
    locale?: string | null;
    entitled: boolean;
    translations?: ReadonlyMap<string, CatalogTranslationRow>;
  },
): T {
  if (!input.locale) return pack;
  return {
    ...pack,
    status: NIS2_NL_PACK_STATUS,
    reviewLabel: NIS2_NL_REVIEW_LABEL,
    requirements: pack.requirements.map((row) => ({
      ...row,
      name: resolveCatalogField({
        source: row.name,
        locale: input.locale,
        entitled: input.entitled,
        translation: input.translations?.get(`${row.controlId}\0name`) ?? null,
      }).text,
      requirementText: resolveCatalogField({
        source: row.requirementText,
        locale: input.locale,
        entitled: input.entitled,
        translation: input.translations?.get(`${row.controlId}\0requirementText`) ?? null,
      }).text,
    })),
  };
}

/**
 * National quotation plus the English working copy.
 * A translation offered for another UI language is ignored, including a
 * published one. Article numbers and hour counts are not fields here.
 */
export function presentJurisdictionLabels(
  labels: JurisdictionLabels,
  translation?: CatalogTranslationRow | null,
): JurisdictionLabels {
  void translation;
  const stages: JurisdictionLabels["stages"] = {};
  for (const [key, value] of Object.entries(labels.stages)) {
    stages[key] = { national: value.national, en: value.en };
  }
  return {
    language: labels.language,
    anchor: { national: labels.anchor.national, en: labels.anchor.en },
    stages,
  };
}

export function presentBilingualQuotation<T extends { national: string; en: string }>(
  label: T,
  translation?: CatalogTranslationRow | null,
): T {
  void translation;
  return { ...label, national: label.national, en: label.en };
}
