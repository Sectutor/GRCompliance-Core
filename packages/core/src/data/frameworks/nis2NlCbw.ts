/**
 * Dutch Cbw framework pack, G01–G40.
 *
 * This is the only file the owner needs to edit when the kit text arrives.
 * Replace a `pending("G01")` line with overrides. Leave every field you do not
 * have as "Text to be added" or null. Do not invent requirement wording,
 * national article numbers, or control mappings in this file.
 *
 * Example, once the kit text exists:
 *   pending("G01", {
 *     name: "...",
 *     requirementText: "...",
 *     nationalReference: "...",
 *     section: "a",
 *     nis2Article21ControlId: "NIS2-ART21-1",
 *     iso27001AnnexA: "A.5.1",
 *     evidenceSlots: [{ slotId: "G01-1", label: "..." }],
 *   }),
 *
 * The pack stays draft until legal review changes NIS2_NL_PACK_STATUS.
 */

export const TEXT_TO_BE_ADDED = "Text to be added";

export const NIS2_NL_FRAMEWORK = "NIS2-NL (Cbw + Cyberbeveiligingsbesluit)";

export const NIS2_NL_PACK_STATUS = "draft" as const;

export const NIS2_NL_REVIEW_LABEL = "Draft, pending legal review";

export const NIS2_NL_RULE_SET_VERSION = "2026-10-draft";

export const NIS2_NL_SECTIONS = [
  { id: "a" },
  { id: "b" },
  { id: "c" },
  { id: "d" },
  { id: "e" },
  { id: "f" },
  { id: "g" },
  { id: "h" },
  { id: "i" },
  { id: "j" },
  { id: "governance" },
  { id: "registration" },
  { id: "unassigned" },
] as const;

export type Nis2NlSectionId = (typeof NIS2_NL_SECTIONS)[number]["id"];

export interface Nis2NlEvidenceSlot {
  slotId: string;
  label: string;
}

export interface Nis2NlRequirement {
  controlId: string;
  name: string;
  requirementText: string;
  /** National reference from the kit. Null until the owner supplies it. */
  nationalReference: string | null;
  section: Nis2NlSectionId;
  /** Catalog id such as NIS2-ART21-1. Null until mapped. */
  nis2Article21ControlId: string | null;
  /** Annex A id such as A.5.1. Null until mapped. */
  iso27001AnnexA: string | null;
  evidenceSlots: Nis2NlEvidenceSlot[];
}

export function pending(
  controlId: string,
  overrides: Partial<Omit<Nis2NlRequirement, "controlId">> = {},
): Nis2NlRequirement {
  return {
    name: TEXT_TO_BE_ADDED,
    requirementText: TEXT_TO_BE_ADDED,
    nationalReference: null,
    section: "unassigned",
    nis2Article21ControlId: null,
    iso27001AnnexA: null,
    evidenceSlots: [{ slotId: `${controlId}-1`, label: TEXT_TO_BE_ADDED }],
    ...overrides,
    controlId,
  };
}

export const NIS2_NL_REQUIREMENTS: Nis2NlRequirement[] = [
  pending("G01"),
  pending("G02"),
  pending("G03"),
  pending("G04"),
  pending("G05"),
  pending("G06"),
  pending("G07"),
  pending("G08"),
  pending("G09"),
  pending("G10"),
  pending("G11"),
  pending("G12"),
  pending("G13"),
  pending("G14"),
  pending("G15"),
  pending("G16"),
  pending("G17"),
  pending("G18"),
  pending("G19"),
  pending("G20"),
  pending("G21"),
  pending("G22"),
  pending("G23"),
  pending("G24"),
  pending("G25"),
  pending("G26"),
  pending("G27"),
  pending("G28"),
  pending("G29"),
  pending("G30"),
  pending("G31"),
  pending("G32"),
  pending("G33"),
  pending("G34"),
  pending("G35"),
  pending("G36"),
  pending("G37"),
  pending("G38"),
  pending("G39"),
  pending("G40"),
];

export const NIS2_ARTICLE21_FRAMEWORKS = ["EU NIS2 Directive", "NIS2"] as const;

export const ISO_ANNEX_FRAMEWORKS = ["ISO 27001:2022", "ISO 27001"] as const;
