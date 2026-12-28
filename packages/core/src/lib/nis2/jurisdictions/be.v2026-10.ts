import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

/**
 * Belgium pack — Loi du 26 avril 2024 / Wet van 26 april 2024 (NIS2 Belgium).
 * Status stays draft pending legal sign-off. Reviewer: Technical Editor.
 * Highlights CCB oversight, CERT.be CSIRT, Safeonweb@Work registration,
 * and the Belgian CyberFundamentals (CyFun) conformity assessment scheme.
 */
export const BE_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "be-nis2-clocks-2026-10",
  version: "2026-10",
  source: "Loi du 26 avril 2024 / Wet van 26 april 2024, Art. 36-38 (NUMAC 2024202344)",
  anchor: "awareness",
};

export const BE_PROFILE: JurisdictionProfile = {
  id: "be-nis2-2026-10",
  code: "BE",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Loi du 26 avril 2024 / Wet van 26 april 2024 (Moniteur belge 17 May 2024)",
      article: "Art. 14, 30-31, 36-38, 59-60",
      url: "https://www.ejustice.just.fgov.be/eli/loi/2024/04/26/2024202344/justel",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "CCB: NIS2 Incident Notifications How-To",
      url: "https://ccb.belgium.be/cert/report-incident/nis2-notifications-howto",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "B",
    },
    {
      title: "Safeonweb@Work — CCB NIS2 Registration Portal",
      url: "https://atwork.safeonweb.be/nis2",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "B",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-10-18",
  nationalClocksEnabled: true,
  law: {
    name: "Act of 26 April 2024 establishing a framework for the cybersecurity of networks and information systems",
    nameLocal: "Loi du 26 avril 2024 / Wet van 26 april 2024 (NIS2)",
    citation: "NUMAC 2024202344, Moniteur belge / Belgisch Staatsblad 17 May 2024",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-10-18",
    note: "In force 18 October 2024. Mandatory conformity assessment via CyFun (Basic / Important / Essential) or ISO 27001 certification for essential entities.",
  },
  authorities: [
    { name: "Centre for Cybersecurity Belgium (CCB)", role: "competent" },
    { name: "Sectoral authorities designated by Royal Decree", role: "competent" },
  ],
  csirts: [
    { name: "CERT.be (CCB)", url: "https://ccb.belgium.be/cert" },
  ],
  portal: {
    name: "Safeonweb@Work",
    url: "https://atwork.safeonweb.be/nis2",
  },
  clocks: BE_CLOCKS,
  labels: {
    language: "nl",
    anchor: {
      national: "zodra zij kennis krijgt van het significante incident / dès qu'elle a connaissance de l'incident significatif",
      en: "upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "vroegtijdige waarschuwing binnen 24 uur / alerte précoce dans les 24 heures (Art. 37 §1)",
        en: "Early warning without undue delay and within 24 hours of awareness",
      },
      notification: {
        national: "incidentmelding binnen 72 uur / notification d'incident dans les 72 heures (Art. 37 §2)",
        en: "Incident notification without undue delay and within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "binnen 24 uur voor gekwalificeerde vertrouwensdienstverleners",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "tussentijds verslag op verzoek van CERT.be / rapport intermédiaire",
        en: "Intermediate status update upon request of CERT.be / CCB",
      },
      final: {
        national: "eindverslag uiterlijk één maand na de incidentmelding / rapport final",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "voortgangsverslag indien het incident nog voortduurt / rapport d'avancement",
        en: "Progress report if the incident is still ongoing after one month",
      },
      finalAfterHandled: {
        national: "eindverslag binnen één maand na afhandeling van het incident",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Melding aan CERT.be via het Safeonweb@Work-portaal (Art. 36-37)",
      en: "Notify CERT.be (national CSIRT) via the Safeonweb@Work portal; CCB coordinates with sectoral authorities.",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "be-nis2-art-38-recipients",
      label: {
        national: "Kennisgeving aan afnemers van diensten / Notification aux destinataires (Art. 38)",
        en: "Inform service recipients without undue delay of significant incidents or significant cyber threats and possible mitigation measures",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Art. 38",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Zelfregistratie via Safeonweb@Work binnen 5 maanden na inwerkingtreding of kwalificatie (Art. 14)",
      en: "Self-registration via Safeonweb@Work (CCB) within 5 months of entering scope (2 months for digital/DNS/TLD/cloud/MSP entities), including enterprise number (BCE/KBO), IP ranges, and EU Member States.",
    },
    changeDeadline: "binnen twee weken / dans les deux semaines (Art. 14 §3)",
  },
  management: {
    summary: {
      national: "Goedkeuring, toezicht en verplichte opleiding voor bestuursorganen (Art. 31)",
      en: "Management bodies must approve and oversee cybersecurity risk-management measures, follow mandatory cybersecurity training, and can be held liable for non-compliance (Art. 31).",
    },
  },
  penalties: {
    summary: {
      national: "Administratieve geldboeten (Art. 59-60)",
      en: "Essential entities: up to €10,000,000 or 2% of total worldwide annual turnover. Important entities: up to €7,000,000 or 1.4% of total worldwide annual turnover (Art. 59).",
    },
  },
  templateLanguages: ["nl", "fr", "de", "en"],
  scopeNote:
    "Belgium pairs NIS2 with the CCB CyberFundamentals (CyFun) framework. Essential entities undergo regular conformity assessment (CyFun Essential/Important or ISO 27001 certification via accredited CABs); important entities may use CyFun Basic/Important verification.",
  immediateWording: true,
};
