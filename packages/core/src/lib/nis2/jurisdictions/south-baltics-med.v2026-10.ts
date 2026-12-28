import { EU_NIS2_BASELINE_CLOCKS, type Nis2ClockRules } from "./types";
import type { JurisdictionProfile, SourceRef } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

function src(title: string, url: string, grade: SourceRef["grade"], primary = false): SourceRef {
  return { title, url, retrievedAt: RETRIEVED, primary, grade };
}

function awarenessClocks(id: string, source: string): Nis2ClockRules {
  return {
    ...EU_NIS2_BASELINE_CLOCKS,
    id,
    version: "2026-10",
    source,
    anchor: "awareness",
  };
}

/**
 * Wave 3 — Southern EU, Baltics & Mediterranean transposition packs:
 * PT (Portugal), GR (Greece), EE (Estonia), LV (Latvia), LT (Lithuania), CY (Cyprus), MT (Malta).
 * All kept Draft - pending legal review with Technical Editor as reviewer.
 */
export const PT_PROFILE: JurisdictionProfile = {
  id: "pt-dl125-2026-10",
  code: "PT",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Diário da República: Decreto-Lei 125/2025", "https://diariodarepublica.pt/dr/detalhe/decreto-lei/125-2025-962603401", "C", true),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-04-03",
  nationalClocksEnabled: true,
  law: {
    name: "Decree-Law No. 125/2025 (NIS2 Transposition)",
    nameLocal: "Decreto-Lei n.º 125/2025, de 4 de dezembro",
    citation: "Decreto-Lei n.º 125/2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-04-03",
    note: "In force 3 April 2026 (Decreto-Lei n.º 125/2025). Supervised by CNCS with CERT.PT.",
  },
  authorities: [
    { name: "CNCS (Centro Nacional de Cibersegurança)", role: "competent" },
  ],
  csirts: [
    { name: "CERT.PT" },
  ],
  portal: {
    name: "CNCS platform",
    url: "https://diariodarepublica.pt/dr/detalhe/decreto-lei/125-2025-962603401",
  },
  clocks: awarenessClocks("pt-dl125-clocks-2026-10", "Decreto-Lei n.º 125/2025, de 4 de dezembro"),
  labels: {
    language: "pt",
    anchor: {
      national: "sem demora injustificada após tomar conhecimento do incidente significativo",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "alerta precoce no prazo de 24 horas após o conhecimento",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "notificação de incidente no prazo de 72 horas",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "no prazo de 24 horas para prestadores de serviços de confiança",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "relatório intercalar a pedido do CERT.PT ou do CNCS",
        en: "Intermediate report upon request of CERT.PT or CNCS",
      },
      final: {
        national: "relatório final no prazo máximo de um mês após a notificação",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "relatório de progresso se o incidente ainda estiver em curso",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "relatório final no prazo de um mês após o tratamento do incidente",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Notificação de incidentes significativos ao CERT.PT / CNCS através da plataforma nacional",
      en: "Submit significant incident notifications to CERT.PT / CNCS via the national CNCS platform.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "pt-dl125-recipients",
      label: {
        national: "Comunicação sem demora injustificada aos destinatários dos serviços",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Decreto-Lei n.º 125/2025",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registo obrigatório na plataforma do CNCS como entidade essencial ou importante",
      en: "Register on the CNCS platform as an essential or important entity with NIF, sector, IP ranges, and cross-border EU Member States.",
    },
    changeDeadline: "sem demora injustificada e no prazo máximo de duas semanas",
  },
  management: {
    summary: {
      national: "Aprovação, supervisão e formação obrigatória dos órgãos de gestão",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under Decree-Law 125/2025.",
    },
  },
  penalties: {
    summary: {
      national: "Regime contraordenacional (Decreto-Lei n.º 125/2025)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["pt", "en"],
  scopeNote: "Decreto-Lei n.º 125/2025 transposes NIS2 in Portugal under CNCS oversight and CERT.PT incident response.",
  immediateWording: true,
};

export const GR_PROFILE: JurisdictionProfile = {
  id: "gr-5160-2026-10",
  code: "GR",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("cyber.gov.gr: registration deadline", "https://cyber.gov.gr/eos-tin-triti-30-septemvrioy-2025-parateinetai-i-prothesmia-ypovolis-stoicheion-vasikon-kai-simantikon-ontotiton-toy-n-5160-2024/", "C", true),
    src("Law 5160/2024 PDF", "https://adae.gov.gr/images/nomothetiko-plaisio/N.5160-2024.pdf", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-11-27",
  nationalClocksEnabled: true,
  law: {
    name: "Law 5160/2024 (NIS2 Transposition)",
    nameLocal: "Νόμος 5160/2024",
    citation: "ΦΕΚ Α' 195/27.11.2024",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-11-27",
    note: "In force 27 November 2024 (ΦΕΚ Α' 195/27.11.2024). Registration via nis2register.cyber.gov.gr.",
  },
  authorities: [
    { name: "National Cybersecurity Authority (Εθνική Αρχή Κυβερνοασφάλειας)", role: "competent" },
  ],
  csirts: [
    { name: "National CSIRT (GR-CSIRT)" },
  ],
  portal: {
    name: "nis2register.cyber.gov.gr",
    url: "https://cyber.gov.gr/eos-tin-triti-30-septemvrioy-2025-parateinetai-i-prothesmia-ypovolis-stoicheion-vasikon-kai-simantikon-ontotiton-toy-n-5160-2024/",
  },
  clocks: awarenessClocks("gr-5160-clocks-2026-10", "Νόμος 5160/2024, ΦΕΚ Α' 195/27.11.2024"),
  labels: {
    language: "el",
    anchor: {
      national: "χωρίς αδικαιολόγητη καθυστέρηση από τη στιγμή που λαμβάνει γνώση του σημαντικού περιστατικού",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "έγκαιρη προειδοποίηση εντός 24 ωρών από τη γνώση",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "κοινοποίηση περιστατικού εντός 72 ωρών",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "εντός 24 ωρών για παρόχους υπηρεσιών εμπιστοσύνης",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "ενδιάμεση έκθεση κατόπιν αιτήματος του CSIRT ή της Αρχής",
        en: "Intermediate report upon request of the National CSIRT or Authority",
      },
      final: {
        national: "τελική έκθεση εντός ενός μηνός από την κοινοποίηση του περιστατικού",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "έκθεση προόδου εάν το περιστατικό συνεχίζεται",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "τελική έκθεση εντός ενός μηνός από την αντιμετώπιση του περιστατικού",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Κοινοποίηση σημαντικών περιστατικών στο Εθνικό CSIRT και την Εθνική Αρχή Κυβερνοασφάλειας",
      en: "Report significant incidents to the National CSIRT and the National Cybersecurity Authority under Law 5160/2024.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "gr-5160-recipients",
      label: {
        national: "Ενημέρωση αποδεκτών υπηρεσιών χωρίς αδικαιολόγητη καθυστέρηση",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Law 5160/2024",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Εγγραφή βασικών και σημαντικών οντοτήτων στην πλατφόρμα nis2register.cyber.gov.gr",
      en: "Register as an essential or important entity on nis2register.cyber.gov.gr with entity details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "εντός δύο εβδομάδων από τη μεταβολή",
  },
  management: {
    summary: {
      national: "Έγκριση μέτρων, εποπτεία και υποχρεωτική εκπαίδευση διοικητικών οργάνων",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under Law 5160/2024.",
    },
  },
  penalties: {
    summary: {
      national: "Διοικητικά πρόστιμα (Νόμος 5160/2024)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["el", "en"],
  scopeNote: "Law 5160/2024 transposes NIS2 in Greece for essential (βασικές) and important (σημαντικές) entities under the National Cybersecurity Authority.",
  immediateWording: true,
};

export const EE_PROFILE: JurisdictionProfile = {
  id: "ee-kubs-2026-10",
  code: "EE",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Riigi Teataja", "https://www.riigiteataja.ee/et/dyn/111032026007/id/106082022018", "C", true),
    src("RIA: CERT-EE", "https://ria.ee/kuberturvalisus/kuberintsidentide-kasitlemine-cert-ee/soovitused-kuberintsidendi-kasitlemisel", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-01-01",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Küberturvalisuse seadus)",
    nameLocal: "Küberturvalisuse seadus",
    citation: "RT I, 30.12.2025, 4",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-01-01",
    note: "In force 1 January 2026. Supervised by RIA with CERT-EE.",
  },
  authorities: [
    { name: "RIA (Riigi Infosüsteemi Amet)", role: "competent" },
  ],
  csirts: [
    { name: "CERT-EE" },
  ],
  portal: null,
  clocks: awarenessClocks("ee-kubs-clocks-2026-10", "Küberturvalisuse seadus, RT I, 30.12.2025, 4"),
  labels: {
    language: "et",
    anchor: {
      national: "põhjendamatu viivituseta olulisest küberintsidendist teada saamisest",
      en: "without undue delay upon becoming aware of the significant cyber incident",
    },
    stages: {
      earlyWarning: {
        national: "varajane hoiatus 24 tunni jooksul teada saamisest",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "intsidenditeade 72 tunni jooksul",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "24 tunni jooksul usaldusteenuse osutajatele",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "vahearuanne CERT-EE või RIA nõudmisel",
        en: "Intermediate report upon request of CERT-EE or RIA",
      },
      final: {
        national: "lõpparuanne hiljemalt ühe kuu jooksul pärast intsidenditeadet",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "vahekokkuvõte, kui intsident endiselt kestab",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "lõpparuanne ühe kuu jooksul pärast intsidendi lahendamist",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Olulistest intsidentidest teavitamine CERT-EE / RIA portaali kaudu",
      en: "Report significant incidents to CERT-EE / RIA via the Estonian reporting portal.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "ee-kubs-recipients",
      label: {
        national: "Teenuse saajate teavitamine põhjendamatu viivituseta",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "KüTS",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registreerimine RIA juures koos E-ITS või ISO 27001 turvameetmete rakendamisega",
      en: "Register with RIA and align security measures with the Estonian Information Security Standard (E-ITS) or ISO 27001.",
    },
    changeDeadline: "viivitamata, hiljemalt kahe nädala jooksul",
  },
  management: {
    summary: {
      national: "Juhtorgani kohustus kinnitada turvameetmed, teostada järelevalvet ja läbida koolitus",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under the Estonian Cybersecurity Act.",
    },
  },
  penalties: {
    summary: {
      national: "Väärteotrahvid küberturvalisuse seaduse alusel",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["et", "en"],
  scopeNote: "Estonia's Küberturvalisuse seadus pairs NIS2 compliance with E-ITS (Estonian Information Security Standard) or ISO 27001, supervised by RIA and CERT-EE.",
  immediateWording: true,
};

export const LV_PROFILE: JurisdictionProfile = {
  id: "lv-nkl-2026-10",
  code: "LV",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("likumi.lv: Nacionālās kiberdrošības likums", "https://likumi.lv/ta/id/353390-nacionalas-kiberdrosibas-likums", "C", true),
    src("cyber.gov.lv", "https://www.cyber.gov.lv/lv/nozares-politika/nacionalas-kiberdrosibas-likums-0", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-09-01",
  nationalClocksEnabled: true,
  law: {
    name: "National Cybersecurity Law (Nacionālās kiberdrošības likums)",
    nameLocal: "Nacionālās kiberdrošības likums",
    citation: "likumi.lv id 353390",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-09-01",
    note: "In force 1 September 2024 (likumi.lv id 353390). Supervised by NKDC with CERT.LV.",
  },
  authorities: [
    { name: "NKDC (Nacionālais kiberdrošības centrs, Ministry of Defence)", role: "competent" },
  ],
  csirts: [
    { name: "CERT.LV" },
  ],
  portal: null,
  clocks: awarenessClocks("lv-nkl-clocks-2026-10", "Nacionālās kiberdrošības likums, likumi.lv id 353390"),
  labels: {
    language: "lv",
    anchor: {
      national: "bez nepamatotas kavēšanās pēc tam, kad kļuvis zināms par būtisku kiberincidentu",
      en: "without undue delay upon becoming aware of the significant cyber incident",
    },
    stages: {
      earlyWarning: {
        national: "agrīnais brīdinājums 24 stundu laikā",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "ziņojums par incidentu 72 stundu laikā",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "24 stundu laikā uzticamības pakalpojumu sniedzējiem",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "starpziņojums pēc CERT.LV vai NKDC pieprasījuma",
        en: "Intermediate report upon request of CERT.LV or NKDC",
      },
      final: {
        national: "galīgais ziņojums ne vēlāk kā vienu mēnesi pēc paziņojuma",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "progresa ziņojums, ja incidents joprojām turpinās",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "galīgais ziņojums viena mēneša laikā pēc incidenta atrisināšanas",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Ziņošana par būtiskiem incidentiem CERT.LV un NKDC",
      en: "Report significant cybersecurity incidents to CERT.LV and the National Cybersecurity Centre (NKDC).",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "lv-nkl-recipients",
      label: {
        national: "Pakalpojumu saņēmēju informēšana bez nepamatotas kavēšanās",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "NKL",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Pašnoteikšanās un reģistrācija NKDC būtisko vai svarīgo pakalpojumu sniedzēju sarakstā",
      en: "Self-assessment and registration with NKDC as an essential or important entity, including designated cybersecurity manager details.",
    },
    changeDeadline: "bez kavēšanās, ne vēlāk kā divu nedēļu laikā",
  },
  management: {
    summary: {
      national: "Vadības atbildība par riska pārvaldības pasākumu apstiprināšanu, uzraudzību un apmācībām",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under Latvia's National Cybersecurity Law.",
    },
  },
  penalties: {
    summary: {
      national: "Administratīvie sodi (Nacionālās kiberdrošības likums)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["lv", "en"],
  scopeNote: "Latvia's Nacionālās kiberdrošības likums (in force 1 September 2024) designates NKDC as competent authority and CERT.LV as national CSIRT.",
  immediateWording: true,
};

export const LT_PROFILE: JurisdictionProfile = {
  id: "lt-ksi-2026-10",
  code: "LT",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("e-Seimas consolidated text", "https://e-seimas.lrs.lt/rs/actualedition/f6958c2085dd11e495dc9901227533ee/uhYWDUWMTF/format/ISO_PDF/", "C", true),
    src("NKSC FAQ", "https://www.nksc.lt/ksi-duk.html", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-10-18",
  nationalClocksEnabled: true,
  law: {
    name: "Law on Cyber Security (Kibernetinio saugumo įstatymas)",
    nameLocal: "Kibernetinio saugumo įstatymas",
    citation: "Nr. XIV-2902",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-10-18",
    note: "In force 18 October 2024. Supervised by NKSC with CERT-LT.",
  },
  authorities: [
    { name: "NKSC (Nacionalinis kibernetinio saugumo centras)", role: "competent" },
  ],
  csirts: [
    { name: "CERT-LT (NKSC)" },
  ],
  portal: {
    name: "NKSC cybersecurity entity register",
    url: "https://www.nksc.lt/ksi-duk.html",
  },
  clocks: awarenessClocks("lt-ksi-clocks-2026-10", "Kibernetinio saugumo įstatymas, Nr. XIV-2902"),
  labels: {
    language: "lt",
    anchor: {
      national: "nepagrįstai nedelsiant sužinojus apie didelį kibernetinį incidentą",
      en: "without undue delay upon becoming aware of the significant cyber incident",
    },
    stages: {
      earlyWarning: {
        national: "ankstyvasis įspėjimas per 24 valandas",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "pranešimas apie incidentą per 72 valandas",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "per 24 valandas patikimumo užtikrinimo paslaugų teikėjams",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "tarpinė ataskaita NKSC / CERT-LT prašymu",
        en: "Intermediate report upon request of NKSC / CERT-LT",
      },
      final: {
        national: "galutinė ataskaita ne vėliau kaip per vieną mėnesį nuo pranešimo",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "pažangos ataskaita, jei incidentas tebesitęsia",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "galutinė ataskaita per vieną mėnesį nuo incidento suvaldymo",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Pranešimų apie didelius incidentus teikimas NKSC / CERT-LT",
      en: "Submit significant incident reports to NKSC / CERT-LT under Lithuania's Law on Cyber Security.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "lt-ksi-recipients",
      label: {
        national: "Paslaugų gavėjų informavimas nepagrįstai nedelsiant",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "KSĮ",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registracija NKSC kibernetinio saugumo subjektų registre",
      en: "Register in the NKSC Cybersecurity Entity Register as an essential or important entity with entity details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "nedelsiant, ne vėliau kaip per 14 dienų",
  },
  management: {
    summary: {
      national: "Vadovybės pareiga tvirtinti priemones, prižiūrėti įgyvendinimą ir dalyvauti mokymuose",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under KSĮ.",
    },
  },
  penalties: {
    summary: {
      national: "Ekonominės sankcijos (Kibernetinio saugumo įstatymas)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["lt", "en"],
  scopeNote: "Lithuania's Kibernetinio saugumo įstatymas (in force 18 October 2024) designates NKSC as both competent authority and national CSIRT (CERT-LT).",
  immediateWording: true,
};

export const CY_PROFILE: JurisdictionProfile = {
  id: "cy-60i-2026-10",
  code: "CY",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("CyLaw: Law 89(I)/2020", "https://www.cylaw.org/nomoi/enop/ind/2020_1_89/section-sc5ce2529c-c2a8-59e7-7848-363fb01b1f44.html", "A", true),
    src("Digital Security Authority", "https://www.dsa.cy/legislation/laws/", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-04-25",
  nationalClocksEnabled: true,
  law: {
    name: "Security of Networks and Information Systems Law 89(I)/2020 as amended by 60(I)/2025",
    nameLocal: "Νόμος 89(Ι)/2020 όπως τροποποιήθηκε από τον Ν. 60(Ι)/2025",
    citation: "Law 89(I)/2020, amended by 60(I)/2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-04-25",
    note: "In force 25 April 2025 (Law 60(I)/2025). Supervised by Digital Security Authority (DSA) with CSIRT-CY.",
  },
  authorities: [
    { name: "Digital Security Authority (DSA)", role: "competent" },
  ],
  csirts: [
    { name: "CSIRT-CY" },
  ],
  portal: null,
  clocks: awarenessClocks("cy-60i-clocks-2026-10", "Law 89(I)/2020 as amended by 60(I)/2025"),
  labels: {
    language: "el",
    anchor: {
      national: "χωρίς αδικαιολόγητη καθυστέρηση μόλις λάβει γνώση του σημαντικού περιστατικού",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "έγκαιρη προειδοποίηση εντός 24 ωρών",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "κοινοποίηση περιστατικού εντός 72 ωρών",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "εντός 24 ωρών για παρόχους υπηρεσιών εμπιστοσύνης",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "ενδιάμεση έκθεση κατόπιν αιτήματος της ΑΨΑ / CSIRT-CY",
        en: "Intermediate report upon request of DSA / CSIRT-CY",
      },
      final: {
        national: "τελική έκθεση εντός ενός μηνός από την κοινοποίηση",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "έκθεση προόδου εάν το περιστατικό συνεχίζεται",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "τελική έκθεση εντός ενός μηνός από την ολοκλήρωση χειρισμού",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Κοινοποίηση σημαντικών περιστατικών στο CSIRT-CY και την Αρχή Ψηφιακής Ασφάλειας (DSA)",
      en: "Submit significant incident notifications to CSIRT-CY and the Digital Security Authority (DSA).",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "cy-60i-recipients",
      label: {
        national: "Ενημέρωση αποδεκτών υπηρεσιών χωρίς αδικαιολόγητη καθυστέρηση",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Law 60(I)/2025",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Εγγραφή στο μητρώο της Αρχής Ψηφιακής Ασφάλειας (DSA)",
      en: "Register with the Digital Security Authority (DSA) providing entity details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "εντός δύο εβδομάδων από τη μεταβολή",
  },
  management: {
    summary: {
      national: "Έγκριση, εποπτεία και εκπαίδευση διοικητικών οργάνων",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under Law 89(I)/2020 as amended.",
    },
  },
  penalties: {
    summary: {
      national: "Διοικητικά πρόστιμα (Νόμος 89(Ι)/2020 & 60(Ι)/2025)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["el", "en"],
  scopeNote: "Cyprus Law 60(I)/2025 amends Law 89(I)/2020 to transpose NIS2 under the Digital Security Authority (DSA) and CSIRT-CY.",
  immediateWording: true,
};

export const MT_PROFILE: JurisdictionProfile = {
  id: "mt-ln71-2026-10",
  code: "MT",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("legislation.mt: L.N. 71/2025", "https://legislation.mt/eli/ln/2025/71/eng/portalpdf", "C", true),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-01-23",
  nationalClocksEnabled: true,
  law: {
    name: "Measures for a High Common Level of Cybersecurity across the EU (Malta) Order",
    nameLocal: "Legal Notice 71 of 2025 (S.L. 460.41), amended by Legal Notice 89 of 2026",
    citation: "L.N. 71/2025, amended by L.N. 89/2026",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-01-23",
    note: "Transposed via L.N. 71/2025 (S.L. 460.41), amended by L.N. 89/2026. Supervised by CIPD with CSIRTMalta.",
  },
  authorities: [
    { name: "CIPD (Critical Infrastructure Protection Directorate)", role: "competent" },
  ],
  csirts: [
    { name: "CSIRTMalta" },
  ],
  portal: null,
  clocks: awarenessClocks("mt-ln71-clocks-2026-10", "L.N. 71/2025 (S.L. 460.41), amended by L.N. 89/2026"),
  labels: {
    language: "mt",
    anchor: {
      national: "mingħajr dewmien żejjed malli ssir taf bl-inċident sinifikanti",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "twissija bikrija fi żmien 24 siegħa",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "notifika ta' inċident fi żmien 72 siegħa",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "fi żmien 24 siegħa għal fornituri ta' servizzi fiduċjarji",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "rapport intermedju fuq talba ta' CSIRTMalta jew CIPD",
        en: "Intermediate report upon request of CSIRTMalta or CIPD",
      },
      final: {
        national: "rapport finali mhux aktar tard minn xahar wara n-notifika",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "rapport ta' progress jekk l-inċident ikun għadu għaddej",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "rapport finali fi żmien xahar wara li l-inċident jiġi indirizzat",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Notifika ta' inċidenti sinifikanti lil CSIRTMalta u CIPD (S.L. 460.41)",
      en: "Report significant incidents to CSIRTMalta and the Critical Infrastructure Protection Directorate (CIPD).",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "mt-ln71-recipients",
      label: {
        national: "Notifika lir-riċevituri tas-servizzi mingħajr dewmien żejjed",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "S.L. 460.41",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Reġistrazzjoni mas-CIPD skont l-Ordni S.L. 460.41",
      en: "Register with CIPD as an essential or important entity with entity details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "mingħajr dewmien, fi żmien ġimagħtejn",
  },
  management: {
    summary: {
      national: "Approvazzjoni, sorveljanza u taħriġ obbligatorju tal-korpi ta' ġestjoni",
      en: "Management bodies must approve and oversee cybersecurity risk-management measures and complete training under S.L. 460.41.",
    },
  },
  penalties: {
    summary: {
      national: "Multi amministrattivi (S.L. 460.41)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["mt", "en"],
  scopeNote: "Malta transposes NIS2 via S.L. 460.41 (L.N. 71/2025, amended by L.N. 89/2026) under CIPD oversight and CSIRTMalta.",
  immediateWording: true,
};

export const SOUTH_BALTICS_MED_PROFILES: JurisdictionProfile[] = [
  PT_PROFILE,
  GR_PROFILE,
  EE_PROFILE,
  LV_PROFILE,
  LT_PROFILE,
  CY_PROFILE,
  MT_PROFILE,
];
