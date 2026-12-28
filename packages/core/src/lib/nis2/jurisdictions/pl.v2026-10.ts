import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

/**
 * Poland pack — Act of 23 January 2026 amending the National Cybersecurity System Act (KSC).
 * Status stays draft pending legal sign-off. Reviewer: Technical Editor.
 * Uses the Grade A sourced detection anchor (KSC Art. 11, Dz.U. 2026 poz. 252:
 * "od momentu jego wykrycia"), which anchors deadlines to detected_at.
 */
export const PL_SOURCED_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "pl-ksc-clocks-2026-252",
  version: "2026-10",
  source: "Ustawa o krajowym systemie cyberbezpieczeństwa, Art. 11, Dz.U. 2026 poz. 252: od momentu jego wykrycia",
  anchor: "detection",
};

export const PL_PROFILE: JurisdictionProfile = {
  id: "pl-ksc-2026-10",
  code: "PL",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Dz.U. 2026 poz. 252",
      article: "KSC Art. 11",
      url: "https://www.dziennikustaw.gov.pl/D2026000025201.pdf",
      retrievedAt: "2026-10-22",
      primary: true,
      grade: "A",
    },
    {
      title: "Ministerstwo Cyfryzacji: nowelizacja KSC",
      url: "https://www.gov.pl/web/cyfryzacja/nowelizacja-ustawy-o-krajowym-systemie-cyberbezpieczenstwa-ksc--najwazniejsze-terminy",
      retrievedAt: "2026-10-22",
      primary: false,
      grade: "C",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  reviewerNote: "Detection anchor (KSC Art. 11) is Grade A sourced. Pending final legal sign-off.",
  validFrom: "2026-04-03",
  nationalClocksEnabled: true,
  law: {
    name: "Act of 23 January 2026 amending the National Cybersecurity System Act",
    nameLocal: "Ustawa z 23 stycznia 2026 r. o zmianie ustawy o krajowym systemie cyberbezpieczeństwa",
    citation: "Dz.U. 2026 poz. 252",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-04-03",
    note: "In force 3 April 2026 (Dz.U. 2026 poz. 252). Incident clocks anchor from detection (od momentu jego wykrycia).",
  },
  authorities: [
    { name: "Minister Cyfryzacji and sector authorities", role: "competent" },
  ],
  csirts: [
    { name: "CSIRT NASK, CSIRT GOV, CSIRT MON, and sector CSIRTs" },
  ],
  portal: {
    name: "Wykaz podmiotów kluczowych i ważnych",
    url: "https://www.gov.pl/web/cyfryzacja/nowelizacja-ustawy-o-krajowym-systemie-cyberbezpieczenstwa-ksc--najwazniejsze-terminy",
  },
  clocks: PL_SOURCED_CLOCKS,
  labels: {
    language: "pl",
    anchor: {
      national: "od momentu wykrycia incydentu poważnego (Art. 11 KSC)",
      en: "from the moment of detecting the significant incident (KSC Art. 11)",
    },
    stages: {
      earlyWarning: {
        national: "wczesne ostrzeżenie niezwłocznie, nie później niż w ciągu 24 godzin od wykrycia",
        en: "Early warning without undue delay and within 24 hours of detection",
      },
      notification: {
        national: "zgłoszenie incydentu poważnego w ciągu 72 godzin od wykrycia",
        en: "Significant incident notification within 72 hours of detection",
      },
      notificationTrustService: {
        national: "w ciągu 24 godzin dla dostawców usług zaufania",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "sprawozdanie okresowe na żądanie właściwego CSIRT",
        en: "Intermediate report upon request of the competent CSIRT",
      },
      final: {
        national: "sprawozdanie końcowe nie później niż w ciągu miesiąca od zgłoszenia incydentu",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "sprawozdanie z postępów, jeżeli incydent nadal trwa",
        en: "Progress report if the incident is still ongoing at the one-month mark",
      },
      finalAfterHandled: {
        national: "sprawozdanie końcowe w ciągu miesiąca od zakończenia obsługi incydentu",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Zgłoszenie do właściwego CSIRT (CSIRT NASK, CSIRT GOV, CSIRT MON lub CSIRT sektorowego) przez system S46",
      en: "Report to the competent national or sectoral CSIRT (CSIRT NASK, CSIRT GOV, CSIRT MON) via the S46 platform.",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "pl-ksc-recipients",
      label: {
        national: "Poinformowanie odbiorców usług o incydencie poważnym lub znaczącym zagrożeniu",
        en: "Notify service recipients without undue delay of significant incidents or threats that may adversely affect them",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "KSC Art. 11",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Wpis do wykazu podmiotów kluczowych i ważnych prowadzonego przez Ministra Cyfryzacji",
      en: "Self-registration in the Registry of Essential and Important Entities (Wykaz podmiotów kluczowych i ważnych) maintained by the Minister of Digital Affairs.",
    },
    changeDeadline: "niezwłocznie, nie później niż w terminie 14 dni",
  },
  management: {
    summary: {
      national: "Odpowiedzialność kierownika podmiotu kluczowego i ważnego oraz obowiązkowe szkolenia z cyberbezpieczeństwa",
      en: "Management bodies must approve and oversee risk-management measures, complete cybersecurity training, and face personal statutory accountability under the amended KSC.",
    },
  },
  penalties: {
    summary: {
      national: "Kary pieniężne w ustawie o KSC (podmioty kluczowe i ważne)",
      en: "Essential entities (podmioty kluczowe): up to €10,000,000 or 2% of global annual turnover. Important entities (podmioty ważne): up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["pl", "en"],
  scopeNote:
    "Poland's KSC amendment applies to podmioty kluczowe (essential) and podmioty ważne (important), with incident reporting clocks anchored to detection (od momentu jego wykrycia) under Art. 11.",
  immediateWording: true,
};
