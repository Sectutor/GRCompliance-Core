import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

/**
 * Bulgaria pack, from the approved plan §7.2.
 * The legal anchor is establishment ("установяването"). D20 stores that
 * instant on aware_at, labelled "установено на".
 * Point 3 and point 5 are both called "междинен доклад" and stay separate.
 * Status stays draft. Reviewer: Technical Editor. Approver: empty.
 */
export const BG_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "bg-zks-clocks-2026-10",
  version: "2026-10",
  source: "Закон за киберсигурност Art. 23(5), ДВ бр. 17/2026",
  anchor: "establishment",
};

export const BG_PROFILE: JurisdictionProfile = {
  id: "bg-zks-2026-10",
  code: "BG",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Държавен вестник бр. 17 от 13.02.2026",
      article: "Закон за изменение и допълнение на Закона за киберсигурност",
      url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=241234",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "Народно събрание, закон ID 165851",
      url: "https://www.parliament.bg/bg/laws/ID/165851",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "lex.bg consolidated ЗКС (secondary; ДВ бр. 55/2026)",
      url: "https://lex.bg/bg/laws/ldoc/2137188253",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "C",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  reviewerNote: "The amending law has no own entry-into-force clause in the text the plan read. The general rule (Constitution Art. 5(5), three days after promulgation) would give about 16 February 2026. Trackers say 13 February. VERIFY. validFrom uses 16 February 2026 only so the draft pack can be selected; it is not a verified in-force date. An exception for investigations is truncated in the plan's extract. VERIFY. the ДВ 17 text says министърът на електронното управление.",
  validFrom: "2026-02-16",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (ZKS), as amended",
    nameLocal: "Закон за киберсигурност (ЗКС)",
    citation: "Adopted by the 51st National Assembly on 5 February 2026; ДВ бр. 17 от 13.02.2026. Further amended by ДВ бр. 55/2026 (ministry name; secondary consolidated text).",
  },
  transposition: {
    status: "transposed",
    inForceFrom: null,
  },
  authorities: [
    { name: "Секторни национални компетентни органи (НКО), designated by Council of Ministers decision", role: "competent" },
    { name: "Министерство на иновациите и дигиталната трансформация (ДВ бр. 55/2026)", role: "competent" },
    { name: "Commission for Communications Regulation, НКО for telecoms (ЗЕС Art. 21(6), § 52)", role: "competent" },
  ],
  csirts: [
    { name: "Секторни CSIRT (СЕРИКС), attached to the НКО (Art. 18)" },
    { name: "Национален CSIRT (НЕРИКС), coordinating" },
  ],
  portal: null,
  clocks: BG_CLOCKS,
  labels: {
    language: "bg",
    anchor: {
      national: "установено на",
      en: "established at",
    },
    stages: {
      earlyWarning: {
        national: "след установяването (чл. 23(5) т. 1)",
        en: "24 hours after establishment",
      },
      notification: {
        national: "след установяването (чл. 23(5) т. 2)",
        en: "72 hours after establishment",
      },
      notificationTrustService: {
        national: "чл. 23(5) т. 2",
        en: "24 hours for trust service providers",
      },
      intermediate: {
        national: "междинен доклад (чл. 23(5) т. 3)",
        en: "Intermediate report on request of the СЕРИКС. This is not the ongoing-incident report.",
      },
      progress: {
        national: "междинен доклад (чл. 23(5) т. 5)",
        en: "Ongoing-incident report, also called междинен доклад, distinct from point 3",
      },
      final: {
        national: "окончателен доклад",
        en: "Final report no later than one month after the point-2 notification",
      },
      finalAfterHandled: {
        national: "окончателен доклад до един месец от справянето с инцидента",
        en: "Final report within one month of handling the incident",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "до СЕРИКС, по образец съгласно наредбите по чл. 3",
      en: "Report to the sector CSIRT (СЕРИКС) only, on the form in the Art. 3 ordinances. The portal is not sourced. The СЕРИКС replies within 24 hours (Art. 23(6)).",
    },
    reportTo: ["sector_csirt"],
  },
  extraNotices: [
    {
      id: "zks-art-23-2",
      label: {
        national: "когато е подходящо и без ненужно забавяне",
        en: "Where appropriate and without undue delay, notify service recipients of significant incidents.",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "ZKS Art. 23(2)",
    },
    {
      id: "zks-art-23-4",
      label: {
        national: "чл. 23(4)",
        en: "Tell recipients about significant cyber threats and protective measures",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "ZKS Art. 23(4)",
    },
  ],
  registration: {
    model: "authority_designation",
    summary: {
      national: "чл. 6 и § 48",
      en: "The competent authority designates essential and important entities. This is not self-registration. The non-public register is kept by the Minister (Art. 6(1), (5)) and includes IP ranges. Digital-provider types give main and other establishment addresses within two months (Art. 6(2)). Designation is within five months of the Council of Ministers decision (§ 48). Whether that decision was adopted is not sourced.",
    },
    changeDeadline: "within two weeks of the change, to the competent НКО (Art. 6(3))",
  },
  management: {
    summary: {
      national: "чл. 21",
      en: "Management bodies approve and oversee the measures (Art. 21(1)). Members take training every two years (Art. 21(2)) and offer and organise training for staff (Art. 21(3)).",
    },
  },
  penalties: {
    summary: {
      national: "чл. 28, чл. 29 и § 51",
      en: "Essential: up to €10,000,000 or 2%, minimum €25,000 (Art. 29(2)). Important: up to €7,000,000 or 1.4%, minimum €12,500 (Art. 29(3)). Managers: €500–5,000 for Art. 21 breaches (Art. 29(4)). Non-compliance with enforcement measures: €2,500–12,000, and €5,000–25,000 if repeated (Art. 28). Fines are reduced by 50% for breaches committed before 1 June 2026 (§ 51).",
    },
  },
  templateLanguages: ["bg", "en"],
  scopeNote:
    "Essential entities include the Art. 4а(1) points 1-7 cases, including former operators of essential services, and medium telecom providers. When size is determined, ЗМСП Art. 4(9) does not apply (Art. 4 point 2). The effect on linked and partner aggregation is VERIFY and is not applied. Art. 22(2) lists 12 measures. The measure text is not copied here because the plan does not quote the twelve items in full.",
  immediateWording: false,
};
