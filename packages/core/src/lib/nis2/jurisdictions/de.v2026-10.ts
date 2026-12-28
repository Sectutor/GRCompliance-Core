import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

/**
 * Germany pack — NIS2UmsuCG & BSIG (2025), BGBl. 2025 I Nr. 301.
 * Status stays draft pending legal sign-off. Reviewer: Technical Editor.
 * Clock offsets match Directive (EU) 2022/2555 Art. 23; national layer adds
 * BSIG § 32 awareness wording, BSI/BBK joint reporting office, § 33 registration,
 * § 38 management liability & training, and § 65 administrative fines.
 */
export const DE_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "de-bsig-clocks-2026-10",
  version: "2026-10",
  source: "BSIG (2025), BGBl. 2025 I Nr. 301, § 32 Meldepflichten",
  anchor: "awareness",
};

export const DE_PROFILE: JurisdictionProfile = {
  id: "de-bsig-2026-10",
  code: "DE",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "BSIG 2025 § 32 (Meldepflichten)",
      article: "§ 32",
      url: "https://www.gesetze-im-internet.de/bsig_2025/__32.html",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "BSIG 2025 § 33 (Registrierungspflicht)",
      article: "§ 33",
      url: "https://www.gesetze-im-internet.de/bsig_2025/__33.html",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "BGBl. 2025 I Nr. 301 — NIS-2-Umsetzungs- und Cybersicherheitsstärkungsgesetz",
      article: "§§ 28, 30, 32, 33, 38, 65",
      url: "https://www.recht.bund.de/bgbl/1/2025/301/regelungstext.pdf",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "BSI: NIS-2-Regulierung und Meldeportal",
      url: "https://www.bsi.bund.de/DE/Themen/Regulierte-Wirtschaft/NIS-2-regulierte-Unternehmen/nis-2-regulierte-unternehmen_node.html",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "B",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-12-06",
  nationalClocksEnabled: true,
  law: {
    name: "NIS2 Implementation and Cybersecurity Strengthening Act (NIS2UmsuCG / BSIG 2025)",
    nameLocal: "NIS-2-Umsetzungs- und Cybersicherheitsstärkungsgesetz (NIS2UmsuCG / BSIG 2025)",
    citation: "BGBl. 2025 I Nr. 301",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-12-06",
    note: "In force 6 December 2025 (BGBl. 2025 I Nr. 301). Registration with BSI within 3 months of falling in scope (§ 33 BSIG).",
  },
  authorities: [
    { name: "Bundesamt für Sicherheit in der Informationstechnik (BSI)", role: "competent" },
    { name: "Gemeinsame Meldestelle von BSI und BBK (joint reporting office)", role: "competent" },
    { name: "BaFin (financial sector coordination under DORA lex specialis)", role: "competent" },
  ],
  csirts: [
    { name: "CERT-Bund (BSI)", url: "https://www.bsi.bund.de/" },
  ],
  portal: {
    name: "BSI Melde- und Registrierungsportal (MUK / Mein Unternehmenskonto)",
    url: "https://www.gesetze-im-internet.de/bsig_2025/__33.html",
  },
  clocks: DE_CLOCKS,
  labels: {
    language: "de",
    anchor: {
      national: "unverzüglich nach Kenntniserlangung eines erheblichen Sicherheitsvorfalls",
      en: "without undue delay after becoming aware of a significant security incident",
    },
    stages: {
      earlyWarning: {
        national: "unverzüglich, spätestens innerhalb von 24 Stunden (§ 32 Abs. 1 Nr. 1 BSIG)",
        en: "Without undue delay and within 24 hours of becoming aware (BSIG § 32(1)(1))",
      },
      notification: {
        national: "unverzüglich, spätestens innerhalb von 72 Stunden (§ 32 Abs. 1 Nr. 2 BSIG)",
        en: "Without undue delay and within 72 hours of becoming aware (BSIG § 32(1)(2))",
      },
      notificationTrustService: {
        national: "innerhalb von 24 Stunden für Vertrauensdiensteanbieter (§ 32 Abs. 1 Nr. 2 BSIG)",
        en: "Within 24 hours for qualified trust service providers",
      },
      intermediate: {
        national: "Zwischenmeldung auf Ersuchen des BSI (§ 32 Abs. 1 Nr. 3 BSIG)",
        en: "Intermediate report upon request of the BSI",
      },
      final: {
        national: "Abschlussmeldung spätestens einen Monat nach der Vorfallmeldung (§ 32 Abs. 1 Nr. 4 BSIG)",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "Fortschrittsmeldung bei noch andauerndem Vorfall (§ 32 Abs. 1 Nr. 4 BSIG)",
        en: "Progress report if the incident is still ongoing at the one-month mark",
      },
      finalAfterHandled: {
        national: "Abschlussmeldung innerhalb eines Monats nach Bewältigung des Vorfalls",
        en: "Final report within one month after the incident has been handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "BSIG § 32: Meldung über die gemeinsame Meldestelle von BSI und BBK",
      en: "Submit via the joint BSI and BBK reporting office (BSIG § 32) using Mein Unternehmenskonto (MUK).",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "de-bsig-35-recipients",
      label: {
        national: "Unterrichtung der Empfänger der Dienste (§ 35 BSIG)",
        en: "Notify service recipients without undue delay where a significant incident or threat may adversely affect them",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "BSIG § 35",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "BSIG § 33: Registrierung beim BSI innerhalb von drei Monaten über das BSI-Portal",
      en: "Self-registration with BSI within 3 months of becoming an essential or important entity (§ 33 BSIG), including entity name, address, contact details, sector, IP ranges, and EU Member States where services are provided.",
    },
    changeDeadline: "unverzüglich, spätestens innerhalb von zwei Wochen (§ 33 Abs. 3 BSIG)",
  },
  management: {
    summary: {
      national: "BSIG § 38: Billigungs-, Überwachungs- und Schulungspflicht der Geschäftsleitung",
      en: "Managing bodies must approve and oversee § 30 risk-management measures, attend regular cybersecurity training (every 3 years), and bear personal statutory liability for breaches under § 38 BSIG (waiver or settlement restricted).",
    },
  },
  penalties: {
    summary: {
      national: "BSIG § 65: Bußgeldvorschriften",
      en: "Essential (besonders wichtige Einrichtungen): up to €10,000,000 or 2% of global annual turnover. Important (wichtige Einrichtungen): up to €7,000,000 or 1.4% of global annual turnover (§ 65 BSIG).",
    },
  },
  templateLanguages: ["de", "en"],
  scopeNote:
    "BSIG 2025 distinguishes 'besonders wichtige Einrichtungen' (essential, including KRITIS operators) and 'wichtige Einrichtungen' (important) under § 28 BSIG. Federal administration entities are separately regulated under § 29 BSIG.",
  immediateWording: true,
};
