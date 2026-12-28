import { draftSignoff } from "./signoff";
import { ANNEX_III_POINTS } from "./annex-iii.v2026-10";

export { ANNEX_III_AREAS, ANNEX_III_CHAPEAU, ANNEX_III_HEADING, ANNEX_III_POINTS, ANNEX_III_SUBPOINTS } from "./annex-iii.v2026-10";

/**
 * EU AI Act rule set v2026-10.
 * Status stays draft. Technical Editor reviewed on 22 Oct 2026.
 * Owner approval is empty.
 * Regulation (EU) 2026/1744 does not amend Annex III, Art. 6(3)–(4), Art. 26, Art. 27(1), Art. 43(1)–(2), Art. 49 or Art. 73.
 */
export const OMNIBUS_CITATION =
    "Regulation (EU) 2026/1744 of the European Parliament and of the Council of 8 July 2026 (Digital Omnibus on AI), OJ L, 2026/1744, 24.7.2026, ELI http://data.europa.eu/eli/reg/2026/1744/oj";

export const EU_AI_ACT_RULE_SET = {
    version: "2026-10",
    signoff: draftSignoff(
        `Regulation (EU) 2024/1689 and ${OMNIBUS_CITATION}. Technical Editor review 22 Oct 2026. Annex III headings are the review Annex A.`,
    ),
} as const;

/**
 * Confirmed application dates.
 * Art. 50 from 2 Aug 2026. Art. 5(1)(ba)/(bb) from 2 Dec 2026.
 * Annex III Chapter III sections 1–3 from 2 Dec 2027. Annex I from 2 Aug 2028.
 * Art. 26 follows those high-risk dates (Art. 113 as amended): 2 Dec 2027 for Annex III, 2 Aug 2028 for Annex I.
 */
export const APPLICATION_DATES = {
    art50: "2026-08-02",
    art5BaBbAndArt50Transition: "2026-12-02",
    annexIii: "2027-12-02",
    annexIA: "2028-08-02",
    /** A literal reading of Art. 113 applies Arts. 43, 49, 72 and 73 from this date. */
    literalArts43497273: "2026-08-02",
} as const;

export const APPLICATION_DATE_INTERPRETATION =
    "Interpretation: this duty is dated from the high-risk application date because it bites once a system is high-risk. A literal reading of Art. 113 applies Arts. 43, 49, 72 and 73 from 2 Aug 2026.";

export const INTERPRETED_DATE_CODES = ["ART43", "ART49", "ART72", "ART73", "ART49_2_REGISTRATION"] as const;

/**
 * Art. 6(3) second subparagraph, Regulation (EU) 2024/1689.
 * Not amended by Regulation (EU) 2026/1744. The derogation also requires that the system
 * does not pose a significant risk of harm, including by not materially influencing the outcome of decision making.
 * Profiling of natural persons (GDPR Art. 4(4), AI Act Art. 3(52)) always keeps the system high-risk.
 */
export const ART6_3_CONDITIONS = [
    { code: "a", label: "the AI system is intended to perform a narrow procedural task" },
    { code: "b", label: "the AI system is intended to improve the result of a previously completed human activity" },
    { code: "c", label: "the AI system is intended to detect decision-making patterns or deviations from prior decision-making patterns and is not meant to replace or influence the previously completed human assessment, without proper human review" },
    { code: "d", label: "the AI system is intended to perform a preparatory task to an assessment relevant for the purposes of the use cases listed in Annex III" },
] as const;

export const ART_43_CASES = [
    { code: "a", label: "no harmonised standards and no common specifications" },
    { code: "b", label: "the provider has not applied, or has applied only part of, the harmonised standard" },
    { code: "c", label: "common specifications exist but the provider has not applied them" },
    { code: "d", label: "a harmonised standard was published with a restriction, and only the restricted part is in issue" },
] as const;

export const CLASSIFIER_QUESTIONS = [
    { code: "art5", articleRef: "Art. 5", prompt: "Is a prohibited practice indicated?" },
    { code: "art5_ba_bb", articleRef: "Art. 5(1)(ba)/(bb)", prompt: "Is new Art. 5(1)(ba) or (bb) indicated? Applies from 2 Dec 2026." },
    { code: "annex_i", articleRef: "Annex I", prompt: "Annex I Section A, Annex I Section B, or neither? Section B is high-risk under Art. 6(1), with only Arts. 6(1), 60a and 102–112 applying. It is not the Act's limited-risk class." },
    { code: "annex_iii", articleRef: "Annex III", prompt: "Which Annex III area and sub-point, if any? Headings are the Annex III text. Regulation (EU) 2026/1744 does not change Annex III." },
    { code: "use_permitted", articleRef: "Annex III points 1, 6 and 7", prompt: "Points 1, 6 and 7 apply only in so far as their use is permitted under relevant Union or national law. Is this use permitted?" },
    { code: "art6_3", articleRef: "Art. 6(3)", prompt: "Is an Art. 6(3) derogation claimed? It needs no significant risk of harm and one condition (a)–(d). Profiling always stays high-risk." },
    { code: "art6_3_condition", articleRef: "Art. 6(3)", prompt: "Which Art. 6(3) condition (a), (b), (c) or (d) is relied on?" },
    { code: "profiling", articleRef: "Art. 6(3) / Art. 3(52)", prompt: "Does the system profile natural persons (GDPR Art. 4(4), AI Act Art. 3(52))? Profiling keeps the Annex III result high-risk." },
    { code: "standards", articleRef: "Art. 40 / Art. 41 / Art. 43(1)", prompt: "Annex III point 1: were harmonised standards or common specifications fully applied? If not, Annex VII is mandatory." },
    { code: "art43_case", articleRef: "Art. 43(1)", prompt: "If standards or common specifications were not fully applied, which Art. 43(1) case (a)–(d) applies? The route is still Annex VII." },
    { code: "art43_election", articleRef: "Art. 43", prompt: "Only when standards or common specifications were fully applied: elect Annex VI or Annex VII." },
    { code: "role", articleRef: "Art. 25", prompt: "Provider, deployer, or an Art. 25 role switch?" },
    { code: "art50", articleRef: "Art. 50", prompt: "Does Art. 50 apply? This marks the transparency tier. It does not by itself file Art. 50(1), (3) or (4)." },
    { code: "art50_1", articleRef: "Art. 50(1)", prompt: "Art. 50(1) provider of an interactive system: design so people are informed they are interacting with an AI system. Applies from 2 Aug 2026. No transition." },
    { code: "art50_2", articleRef: "Art. 50(2) / Art. 111(4)", prompt: "Art. 50(2) provider of synthetic content. Applies from 2 Aug 2026. The Art. 111(4) transition to 2 Dec 2026 is only for a system placed on the market before 2 Aug 2026." },
    { code: "art50_3", articleRef: "Art. 50(3)", prompt: "Art. 50(3) deployer: emotion recognition or biometric categorisation. Applies from 2 Aug 2026." },
    { code: "art50_4", articleRef: "Art. 50(4)", prompt: "Art. 50(4) deployer: deepfake, or public-interest text that is artificially generated or manipulated. Applies from 2 Aug 2026." },
    { code: "gpai", articleRef: "GPAI", prompt: "General-purpose model indicated? A deployer stays on the minimal tier: GPAI duties fall on the model provider. No GPAI-only articles are added in this draft." },
] as const;

export const PROVIDER_OBLIGATIONS = [
    { code: "ART9", articleRef: "Art. 9", title: "Art. 9 risk management." },
    { code: "ART10", articleRef: "Art. 10", title: "Art. 10 data and data governance." },
    { code: "ART11", articleRef: "Art. 11", title: "Art. 11 technical documentation." },
    { code: "ART12", articleRef: "Art. 12", title: "Art. 12 record-keeping." },
    { code: "ART13", articleRef: "Art. 13", title: "Art. 13 transparency and information to deployers." },
    { code: "ART14", articleRef: "Art. 14", title: "Art. 14 human oversight." },
    { code: "ART15", articleRef: "Art. 15", title: "Art. 15 accuracy, robustness and cybersecurity." },
    { code: "ART17", articleRef: "Art. 17", title: "Art. 17 quality management system." },
    { code: "ART43", articleRef: "Art. 43", title: "Art. 43 conformity assessment." },
    { code: "ART49", articleRef: "Art. 49", title: "Art. 49 registration." },
    { code: "ART72", articleRef: "Art. 72", title: "Art. 72 post-market monitoring." },
    { code: "ART73", articleRef: "Art. 73", title: "Art. 73 serious incident reporting." },
] as const;

export const DEPLOYER_OBLIGATIONS = [
    { code: "ART26", articleRef: "Art. 26", title: "Art. 26 deployer duties. Applies from 2 Dec 2027 for Annex III and 2 Aug 2028 for Annex I (Art. 113 as amended)." },
    { code: "ART26_2_OVERSIGHT", articleRef: "Art. 26(2)", title: "Art. 26(2) human oversight by natural persons who have the necessary competence, training and authority." },
    {
        code: "ART26_5_INFORM_PROVIDER",
        articleRef: "Art. 26(5)",
        title: "Immediately inform first the provider. No numeric deadline. If the provider cannot be reached, Art. 73 applies. The clock starts when the deployer identifies a serious incident.",
    },
    {
        code: "ART26_7_INFORM_WORKERS",
        articleRef: "Art. 26(7)",
        title: "Art. 26(7) is a gate before the system is put into service: inform workers' representatives and the affected workers that they will be subject to the system. Not a dated deadline.",
    },
    {
        code: "ART26_5_RISK",
        articleRef: "Art. 26(5)",
        title: "Art. 26(5) first subparagraph, where the system presents a risk within the meaning of Art. 79(1): inform the provider or distributor and the market surveillance authority without undue delay, and suspend use.",
    },
] as const;

export const ROLES = ["provider", "deployer", "distributor_importer", "role_switch_check", "out_of_scope", "tbd"] as const;

export const DEPLOYER_CATEGORIES = [
    "public_body",
    "public_service",
    "annex_iii_5b",
    "annex_iii_5c",
    "not_in_scope",
] as const;

export function annexIiiPointRecord(point: string) {
    return ANNEX_III_POINTS.find((area) => area.point === point) ?? null;
}
