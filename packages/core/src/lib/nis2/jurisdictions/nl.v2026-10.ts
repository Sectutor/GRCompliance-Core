import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

/**
 * Netherlands pack, from the approved plan §7.1.
 * Status stays draft. Reviewer: Technical Editor. Approver: empty.
 * Clock offsets match the Directive. The national layer is the anchor
 * wording, the route, Art. 30, registration and Art. 24.
 */
export const NL_CLOCKS: Nis2ClockRules = {
  ...EU_NIS2_BASELINE_CLOCKS,
  id: "nl-cbw-clocks-2026-10",
  version: "2026-10",
  source: "Cyberbeveiligingswet, Stb. 2026, 187, Art. 26-29; Cyberbeveiligingsbesluit, Stb. 2026, 189",
  anchor: "awareness",
};

export const NL_PROFILE: JurisdictionProfile = {
  id: "nl-cbw-2026-10",
  code: "NL",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Cyberbeveiligingswet, Stb. 2026, 187",
      article: "Art. 4, 15, 24, 26-30, 43-44, 80, 87",
      url: "https://zoek.officielebekendmakingen.nl/stb-2026-187",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "Cyberbeveiligingsbesluit, Stb. 2026, 189",
      article: "Art. 2, 20-22, 24, 25, 27, 35",
      url: "https://zoek.officielebekendmakingen.nl/stb-2026-189.html",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "Rijksoverheid: Cyberbeveiligingswet in force 15 August 2026",
      url: "https://www.rijksoverheid.nl/actueel/nieuws/2026/08/15/cyberbeveiligingswet-en-wet-weerbaarheid-kritieke-entiteiten-vanaf-vandaag-van-kracht",
      retrievedAt: RETRIEVED,
      primary: true,
      grade: "A",
    },
    {
      title: "NCSC: registreren",
      url: "https://www.ncsc.nl/cyberbeveiligingswet-nis2/registreren",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "C",
    },
    {
      title: "NCSC: Cbw en Wwke nu van kracht",
      url: "https://www.ncsc.nl/nieuws/cbw-en-wwke-nu-van-kracht",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "C",
    },
    {
      title: "RDI: registratieplicht",
      url: "https://www.rdi.nl/onderwerpen/digitale-weerbaarheid/cyberbeveiligingswet/registratieplicht",
      retrievedAt: RETRIEVED,
      primary: false,
      grade: "C",
    },
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-08-15",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Cbw) and Cybersecurity Decree (Cbb)",
    nameLocal: "Cyberbeveiligingswet (Cbw) en Cyberbeveiligingsbesluit (Cbb)",
    citation: "Wet van 8 juli 2026, Stb. 2026, 187; Besluit van 8 juli 2026, Stb. 2026, 189",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-08-15",
    note: "Published 10 July 2026. In force 15 August 2026 (Cbb Art. 35).",
  },
  authorities: [
    { name: "Sectoral ministers (Cbw Art. 15(1))", role: "competent" },
    { name: "Minister of the Interior and Kingdom Relations (BZK): government", role: "competent" },
    { name: "Minister of Economic Affairs (EZ): digital infrastructure, ICT service management B2B, space, post, manufacturing, digital providers, domain registration", role: "competent" },
    { name: "Minister of Finance: banking and financial-market infrastructure", role: "competent" },
    { name: "Minister of Infrastructure and Water Management (IenW): transport, drinking water, waste water, waste, chemicals, water boards", role: "competent" },
    { name: "Minister of Climate and Green Growth (KGG): energy, including hydrogen", role: "competent" },
    { name: "Minister of Agriculture, Fisheries, Food Security and Nature (LVVN): food", role: "competent" },
    { name: "Minister of Health, Welfare and Sport (VWS): health and medical devices", role: "competent" },
    { name: "Minister of Education, Culture and Science (OCW): designated higher education", role: "competent" },
  ],
  csirts: [
    { name: "NCSC (Minister of Justice and Security, Cbb Art. 2(1))", url: "https://www.ncsc.nl/" },
  ],
  portal: {
    name: "NCSC meldpunt / MijnNCSC",
    url: "https://www.ncsc.nl/cyberbeveiligingswet-nis2/registreren",
  },
  clocks: NL_CLOCKS,
  labels: {
    language: "nl",
    anchor: {
      national: "nadat zij kennis heeft gekregen van het significante incident",
      en: "after becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "onverwijld of, indien dat niet mogelijk is, binnen 24 uur",
        en: "Without undue delay or, if that is not possible, within 24 hours",
      },
      notification: {
        national: "Cbw Art. 27(1): 72 uur",
        en: "Within 72 hours of becoming aware",
      },
      notificationTrustService: {
        national: "Cbw Art. 27(2): 24 uur",
        en: "Within 24 hours when the trust service is affected",
      },
      intermediate: {
        national: "tussentijds verslag",
        en: "Intermediate report, on request of the CSIRT or the authority",
      },
      final: {
        national: "uiterlijk één maand na de melding",
        en: "No later than one month after the notification",
      },
      progress: {
        national: "voortgangsverslag",
        en: "Progress report if the incident is still ongoing at that time",
      },
      finalAfterHandled: {
        national: "Cbw Art. 29(2)",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Cbw Art. 26(1) en 27(1): CSIRT en toezichthouder, via het meldpunt (Cbb Art. 25)",
      en: "Report to both the entity's CSIRT and its competent authority, through the minister's reporting point",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "cbw-art-30-1",
      label: {
        national: "onverwijld",
        en: "Inform service recipients, without undue delay, of significant incidents that may adversely affect the services",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Cbw Art. 30(1)",
    },
    {
      id: "cbw-art-30-2",
      label: {
        national: "Cbw Art. 30(2)",
        en: "Tell recipients affected by a significant cyber threat what measures they can take",
      },
      due: "without_undue_delay",
      recipient: "recipients affected by a significant cyber threat",
      article: "Cbw Art. 30(2)",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "MijnNCSC. Cbw Art. 44(1) en Cbb Art. 27: KvK-nummer, domeinnamen.",
      en: "National register kept by the minister (Art. 43), operated by NCSC through MijnNCSC. Duty applies from 15 August 2026. Data include the KvK number or a foreign equivalent, and domain names (Art. 44(1) and Cbb Art. 27). The sources conflict on the eHerkenning level: the NCSC summary says EH2+ and the RDI page says minimaal veiligheidsniveau 3. That level is not chosen here.",
    },
    changeDeadline: "onverwijld of in elk geval binnen twee weken (Cbw Art. 44(2))",
  },
  management: {
    summary: {
      national: "Cbw Art. 24; Cbb Art. 20-22",
      en: "The board approves the Art. 21 measures (Art. 24(1)). Every board member needs the knowledge and skills within 2 years of Art. 24(2) entering into force, or within 2 years of appointment, and holds a certificate (Art. 24(5)). Whether Art. 24(2) started on 15 August 2026 is VERIFY. The certificate may be in Dutch or English (Cbb Art. 22).",
    },
  },
  penalties: {
    summary: {
      national: "Cbw Art. 80 en 87",
      en: "Essential: up to €10,000,000 or 2% of worldwide turnover for Art. 21, 21a and 25-30 breaches; other breaches up to €1,000,000 (Art. 80(3)). Important: €7,000,000 or 1.4%, otherwise €1,000,000 (Art. 87(3)).",
    },
  },
  templateLanguages: ["nl", "en"],
  scopeNote:
    "Essential by law (Art. 8), by criteria (Art. 9), and former OES (Art. 10). Higher-education institutions can be designated essential (Art. 11) or important (Art. 13). Supplier-exclusion power: Art. 21a. Size rules beyond the Directive are not in the sourced notes, so they are not applied.",
  immediateWording: true,
};
