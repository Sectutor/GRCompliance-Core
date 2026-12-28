import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

/**
 * Italy pack — Decreto Legislativo 4 settembre 2024, n. 138 (D.Lgs. 138/2024).
 * Status stays draft pending legal sign-off. Reviewer: Technical Editor.
 * Highlights ACN (Agenzia per la Cybersicurezza Nazionale), CSIRT Italia,
 * annual ACN portal registration window, and Art. 23-26 obligations.
 */
export const IT_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "it-dlgs138-clocks-2026-10",
  version: "2026-10",
  source: "D.Lgs. 4 settembre 2024, n. 138, Art. 25 (Obblighi di notifica)",
  anchor: "awareness",
};

export const IT_PROFILE: JurisdictionProfile = {
  id: "it-dlgs138-2026-10",
  code: "IT",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Decreto Legislativo 4 settembre 2024, n. 138 (Gazzetta Ufficiale)",
      article: "Art. 7, 23, 24, 25, 26, 38",
      url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2024-09-04;138",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "ACN: Registrazione sulla piattaforma NIS",
      url: "https://www.acn.gov.it/portale/faq/nis/registrazione",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "B",
    },
    {
      title: "ACN: Misure di sicurezza e notifica di incidenti",
      url: "https://www.acn.gov.it/portale/faq/nis/misure-di-sicurezza-e-notifica-di-incidenti",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "B",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-10-16",
  nationalClocksEnabled: true,
  law: {
    name: "Legislative Decree No. 138 of 4 September 2024 (NIS2 Transposition)",
    nameLocal: "Decreto legislativo 4 settembre 2024, n. 138",
    citation: "D.Lgs. 138/2024 (GU Serie Generale n. 230 del 01-10-2024)",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-10-16",
    note: "In force 16 October 2024. ACN issues phased implementation determinations for Art. 24 security measures and Art. 25 incident notification.",
  },
  authorities: [
    { name: "Agenzia per la Cybersicurezza Nazionale (ACN) — National Competent Authority", role: "competent" },
    { name: "Sectoral authorities coordinating with ACN", role: "competent" },
  ],
  csirts: [
    { name: "CSIRT Italia (ACN)", url: "https://www.csirt.gov.it/" },
  ],
  portal: {
    name: "Portale dei Servizi ACN (Piattaforma NIS)",
    url: "https://www.acn.gov.it/portale/faq/nis/registrazione",
  },
  clocks: IT_CLOCKS,
  labels: {
    language: "it",
    anchor: {
      national: "dal momento in cui il soggetto viene a conoscenza dell'incidente significativo",
      en: "from the moment the entity becomes aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "preallarme senza ingiustificato ritardo e comunque entro 24 ore (Art. 25, c. 5, lett. a)",
        en: "Early warning without undue delay and within 24 hours of awareness",
      },
      notification: {
        national: "notifica dell'incidente entro 72 ore dalla conoscenza (Art. 25, c. 5, lett. b)",
        en: "Incident notification without undue delay and within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "entro 24 ore per i prestatori di servizi fiduciari",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "relazione intermedia su richiesta di CSIRT Italia (Art. 25, c. 5, lett. c)",
        en: "Intermediate report upon request by CSIRT Italia",
      },
      final: {
        national: "relazione finale entro un mese dalla notifica dell'incidente (Art. 25, c. 5, lett. d)",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "relazione sui progressi se l'incidente è ancora in corso (Art. 25, c. 6)",
        en: "Progress report if the incident is still ongoing at the one-month mark",
      },
      finalAfterHandled: {
        national: "relazione finale entro un mese dalla gestione dell'incidente (Art. 25, c. 6)",
        en: "Final report within one month after the incident has been handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Notifica a CSIRT Italia tramite la piattaforma ACN (Art. 25 D.Lgs. 138/2024)",
      en: "Submit significant incident notifications to CSIRT Italia via the ACN NIS platform (Art. 25 D.Lgs. 138/2024).",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "it-dlgs138-art-25-recipients",
      label: {
        national: "Comunicazione ai destinatari dei servizi (Art. 25, c. 3-4)",
        en: "Notify service recipients without undue delay where a significant incident or cyber threat may adversely affect them",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "D.Lgs. 138/2024 Art. 25(3)-(4)",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registrazione annuale sulla piattaforma ACN (1 gennaio – 28 febbraio, Art. 7 D.Lgs. 138/2024)",
      en: "Annual registration and update on the ACN NIS platform between 1 January and 28 February (17 January for digital/DNS/TLD/cloud/MSP entities), designating a Point of Contact (Punto di Contatto).",
    },
    changeDeadline: "entro 14 giorni dalla variazione dei dati (Art. 7, c. 4)",
  },
  management: {
    summary: {
      national: "Organi di amministrazione e direttivi: approvazione, supervisione e formazione (Art. 23)",
      en: "Administrative and management bodies approve cybersecurity risk-management measures, oversee implementation, undergo periodic training, and are held accountable for breaches (Art. 23 D.Lgs. 138/2024).",
    },
  },
  penalties: {
    summary: {
      national: "Sanzioni amministrative pecuniarie (Art. 38 D.Lgs. 138/2024)",
      en: "Essential entities: up to €10,000,000 or 2% of total worldwide annual turnover. Important entities: up to €7,000,000 or 1.4% of total worldwide annual turnover (Art. 38).",
    },
  },
  templateLanguages: ["it", "en"],
  scopeNote:
    "D.Lgs. 138/2024 applies to essential (soggetti essenziali) and important (soggetti importanti) entities, plus public administrations listed in Annex III. ACN publishes binding technical baseline specifications for Art. 24 measures.",
  immediateWording: true,
};
