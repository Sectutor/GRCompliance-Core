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
 * Wave 2 — Central & Eastern Europe (CEE) transposition packs:
 * CZ (Czechia), RO (Romania), HU (Hungary), SK (Slovakia), HR (Croatia), SI (Slovenia).
 * All kept Draft - pending legal review with Technical Editor as reviewer.
 */
export const CZ_PROFILE: JurisdictionProfile = {
  id: "cz-zkb-2026-10",
  code: "CZ",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Zákony pro lidi: 264/2025 Sb.", "https://www.zakonyprolidi.cz/cs/2025-264", "A", true),
    src("Portál NÚKIB", "https://portal.nukib.gov.cz/pruvodce-novym-zakonem-o-kyberneticke-bezpecnosti", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-11-01",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Zákon č. 264/2025 Sb.)",
    nameLocal: "Zákon č. 264/2025 Sb., o kybernetické bezpečnosti",
    citation: "Zákon č. 264/2025 Sb.",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-11-01",
    note: "In force 1 November 2025 (Zákon č. 264/2025 Sb.). Regulated via Portál NÚKIB.",
  },
  authorities: [
    { name: "NÚKIB (Národní úřad pro kybernetickou a informační bezpečnost)", role: "competent" },
  ],
  csirts: [
    { name: "Národní CERT and GovCERT.CZ" },
  ],
  portal: {
    name: "Portál NÚKIB",
    url: "https://portal.nukib.gov.cz/pruvodce-novym-zakonem-o-kyberneticke-bezpecnosti",
  },
  clocks: awarenessClocks("cz-zkb-clocks-2026-10", "Zákon č. 264/2025 Sb., o kybernetické bezpečnosti"),
  labels: {
    language: "cs",
    anchor: {
      national: "bez zbytečného odkladu po zjištění významného kybernetického bezpečnostního incidentu",
      en: "without undue delay upon becoming aware of a significant cybersecurity incident",
    },
    stages: {
      earlyWarning: {
        national: "prvotní hlášení (včasné varování) do 24 hodin",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "hlášení incidentu do 72 hodin",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "do 24 hodin pro poskytovatele služeb vytvářejících důvěru",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "průběžná zpráva na vyžádání NÚKIB / Národního CERT",
        en: "Intermediate report upon request of NÚKIB or National CERT",
      },
      final: {
        national: "závěrečná zpráva nejpozději do jednoho měsíce od hlášení incidentu",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "zpráva o postupu, pokud incident stále trvá",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "závěrečná zpráva do jednoho měsíce od vyřešení incidentu",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Hlášení incidentů prostřednictvím Portálu NÚKIB (vyšší režim NÚKIB / GovCERT.CZ, nižší režim Národní CERT)",
      en: "Report via Portál NÚKIB (higher-tier regime to NÚKIB/GovCERT.CZ; lower-tier regime to National CERT).",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "cz-zkb-recipients",
      label: {
        national: "Informování zákazníků bez zbytečného odkladu o významném incidentu nebo hrozbě",
        en: "Notify affected customers without undue delay of significant incidents or cyber threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Zákon č. 264/2025 Sb.",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Ohlášení regulované služby prostřednictvím Portálu NÚKIB do 60 dnů od naplnění podmínek",
      en: "Self-notification of regulated services via Portál NÚKIB within 60 days of meeting scope criteria; NÚKIB issues a formal registration decision assigning higher or lower obligations.",
    },
    changeDeadline: "do 14 dnů od změny údajů",
  },
  management: {
    summary: {
      national: "Odpovědnost vrcholového vedení za schvalování, dohled a školení kybernetické bezpečnosti",
      en: "Senior management must approve and oversee cybersecurity measures, complete mandatory training, and ensure adequate resources under Act 264/2025 Coll.",
    },
  },
  penalties: {
    summary: {
      national: "Přestupky a pokuty dle zákona č. 264/2025 Sb.",
      en: "Higher-tier (essential): up to CZK 250,000,000 (~€10M) or 2% of global annual turnover. Lower-tier (important): up to CZK 175,000,000 (~€7M) or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["cs", "en"],
  scopeNote: "Czechia's Act 264/2025 Coll. maps NIS2 essential/important entities into režim vyšších povinností (higher obligations) and režim nižších povinností (lower obligations), supervised by NÚKIB.",
  immediateWording: true,
};

export const RO_PROFILE: JurisdictionProfile = {
  id: "ro-oug155-2026-10",
  code: "RO",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("legislatie.just.ro: OUG 155/2024", "https://legislatie.just.ro/Public/DetaliiDocument/293121", "C", true),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-12-31",
  nationalClocksEnabled: true,
  law: {
    name: "Government Emergency Ordinance No. 155/2024 (NIS2 Transposition)",
    nameLocal: "Ordonanța de urgență nr. 155/2024",
    citation: "OUG nr. 155/2024",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-12-31",
    note: "In force 31 December 2024 (OUG nr. 155/2024). Supervised by DNSC via PNRISC.",
  },
  authorities: [
    { name: "DNSC (Directoratul Național de Securitate Cibernetică)", role: "competent" },
  ],
  csirts: [
    { name: "DNSC CSIRT" },
  ],
  portal: {
    name: "PNRISC",
    url: "https://legislatie.just.ro/Public/DetaliiDocument/293121",
  },
  clocks: awarenessClocks("ro-oug155-clocks-2026-10", "Ordonanța de urgență nr. 155/2024"),
  labels: {
    language: "ro",
    anchor: {
      national: "fără întârzieri nejustificate din momentul luării la cunoștință a incidentului semnificativ",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "avertizare timpurie în termen de 24 de ore de la luarea la cunoștință",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "notificare a incidentului în termen de 72 de ore",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "în termen de 24 de ore pentru prestatorii de servicii de încredere",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "raport intermediar la solicitarea DNSC",
        en: "Intermediate report upon request of DNSC",
      },
      final: {
        national: "raport final în cel mult o lună de la notificarea incidentului",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "raport de progres dacă incidentul este încă în desfășurare",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "raport final în termen de o lună de la soluționarea incidentului",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Notificarea incidentelor semnificative către DNSC prin platforma PNRISC",
      en: "Submit significant incident notifications to DNSC (national CSIRT and competent authority) via PNRISC.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "ro-oug155-recipients",
      label: {
        national: "Informarea fără întârzieri nejustificate a destinatarilor serviciilor",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "OUG nr. 155/2024",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Notificare de înregistrare în Registrul entităților esențiale și importante la DNSC",
      en: "Register with DNSC for inclusion in the National Registry of Essential and Important Entities, providing entity identification, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "fără întârziere și în cel mult 14 zile",
  },
  management: {
    summary: {
      national: "Aprobarea, supravegherea și instruirea obligatorie a organelor de conducere",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under OUG 155/2024.",
    },
  },
  penalties: {
    summary: {
      national: "Sancțiuni contravenționale (OUG nr. 155/2024)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["ro", "en"],
  scopeNote: "OUG nr. 155/2024 transposes NIS2 in Romania with DNSC acting as single competent authority and national CSIRT.",
  immediateWording: true,
};

export const HU_PROFILE: JurisdictionProfile = {
  id: "hu-lxix-2026-10",
  code: "HU",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("NJT: 2024. évi LXIX. törvény", "https://njt.jog.gov.hu/jogszabaly/2024-69-00-00", "C", true),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-01-01",
  nationalClocksEnabled: true,
  law: {
    name: "Act LXIX of 2024 on Cybersecurity of Hungary",
    nameLocal: "2024. évi LXIX. törvény Magyarország kiberbiztonságáról",
    citation: "2024. évi LXIX. törvény",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-01-01",
    note: "In force 1 January 2025 (2024. évi LXIX. törvény). Supervised by SZTFH with NKI as CSIRT.",
  },
  authorities: [
    { name: "SZTFH (Szabályozott Tevékenységek Felügyeleti Hatósága)", role: "competent" },
  ],
  csirts: [
    { name: "Nemzeti Kibervédelmi Intézet (NKI)" },
  ],
  portal: null,
  clocks: awarenessClocks("hu-lxix-clocks-2026-10", "2024. évi LXIX. törvény Magyarország kiberbiztonságáról"),
  labels: {
    language: "hu",
    anchor: {
      national: "a jelentős biztonsági eseményről való tudomásszerzéstől számítva haladéktalanul",
      en: "without undue delay upon becoming aware of the significant security incident",
    },
    stages: {
      earlyWarning: {
        national: "korai figyelmeztetés 24 órán belül",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "eseménybejelentés 72 órán belül",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "24 órán belül bizalmi szolgáltatók esetén",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "közbenső jelentés az NKI / CSIRT kérésére",
        en: "Intermediate report upon request of NKI",
      },
      final: {
        national: "zárójelentés legkésőbb egy hónappal a bejelentést követően",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "helyzetjelentés, ha az esemény még folyamatban van",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "zárójelentés az esemény lezárásától számított egy hónapon belül",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Jelentős biztonsági események bejelentése a Nemzeti Kibervédelmi Intézet (NKI) részére",
      en: "Report significant cybersecurity incidents to NKI (national CSIRT); SZTFH handles supervisory oversight and mandatory biennial cybersecurity audits.",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "hu-lxix-recipients",
      label: {
        national: "Érintett ügyfelek haladéktalan tájékoztatása",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "2024. évi LXIX. törvény",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Nyilvántartásba vétel az SZTFH-nál, kiberbiztonsági osztályba sorolás és kétévenkénti audit",
      en: "Registration with SZTFH, security classification (Basic / Significant / High), and mandatory cybersecurity audit every two years by an SZTFH-registered auditor.",
    },
    changeDeadline: "haladéktalanul, legkésőbb 15 napon belül",
  },
  management: {
    summary: {
      national: "A szervezet vezetőjének felelőssége, jóváhagyási és képzési kötelezettsége",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under Act LXIX of 2024.",
    },
  },
  penalties: {
    summary: {
      national: "Kiberbiztonsági bírságok (2024. évi LXIX. törvény)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["hu", "en"],
  scopeNote: "Hungary's Act LXIX of 2024 combines NIS2 transposition with mandatory SZTFH registration, security tier classification, and biennial third-party cybersecurity audits.",
  immediateWording: true,
};

export const SK_PROFILE: JurisdictionProfile = {
  id: "sk-366-2026-10",
  code: "SK",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Slov-Lex: 366/2024 Z. z.", "https://www.slov-lex.sk/ezbierky-fe/pravne-predpisy/SK/ZZ/2024/366/", "C", true),
    src("NBÚ NIS2 questions", "https://nis2.nbu.gov.sk/otazky-a-odpovede/", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-01-01",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Act No. 69/2018 Coll. as amended by 366/2024 Coll.)",
    nameLocal: "Zákon č. 69/2018 Z. z. v znení zákona č. 366/2024 Z. z.",
    citation: "366/2024 Z. z.",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-01-01",
    note: "In force 1 January 2025 (366/2024 Z. z.). Reporting and registration via JISKB / NBÚ.",
  },
  authorities: [
    { name: "NBÚ (Národný bezpečnostný úrad)", role: "competent" },
  ],
  csirts: [
    { name: "SK-CERT" },
  ],
  portal: {
    name: "JISKB",
    url: "https://nis2.nbu.gov.sk/otazky-a-odpovede/",
  },
  clocks: awarenessClocks("sk-366-clocks-2026-10", "Zákon č. 69/2018 Z. z. v znení 366/2024 Z. z."),
  labels: {
    language: "sk",
    anchor: {
      national: "bez zbytočného odkladu po tom, čo sa dozvie o závažnom kybernetickom bezpečnostnom incidente",
      en: "without undue delay upon becoming aware of the significant cybersecurity incident",
    },
    stages: {
      earlyWarning: {
        national: "včasné varovanie do 24 hodín",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "hlásenie incidentu do 72 hodín",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "do 24 hodín pre poskytovateľov dôveryhodných služieb",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "priebežná správa na požiadanie NBÚ / SK-CERT",
        en: "Intermediate report upon request of NBÚ / SK-CERT",
      },
      final: {
        national: "záverečná správa najneskôr do jedného mesiaca od hlásenia",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "správa o pokroku, ak incident stále pretrváva",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "záverečná správa do jedného mesiaca od vyriešenia incidentu",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Hlásenie závažných incidentov prostredníctvom Jednotného informačného systému kybernetickej bezpečnosti (JISKB)",
      en: "Report significant incidents via the Unified Cybersecurity Information System (JISKB) operated by NBÚ / SK-CERT.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "sk-366-recipients",
      label: {
        national: "Informovanie príjemcov služieb bez zbytočného odkladu",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "366/2024 Z. z.",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Oznámenie o vykonávaní činnosti NBÚ do 60 dní prostredníctvom portálu JISKB",
      en: "Notify NBÚ within 60 days of meeting scope criteria via JISKB for entry into the Register of Operators of Critical / Essential Services.",
    },
    changeDeadline: "bezodkladne, najneskôr do 14 dní",
  },
  management: {
    summary: {
      national: "Schvaľovanie, dohľad a pravidelné vzdelávanie štatutárneho orgánu",
      en: "Management bodies must approve and oversee cybersecurity measures and complete regular training under Act 69/2018 Coll. as amended by 366/2024 Coll.",
    },
  },
  penalties: {
    summary: {
      national: "Pokuty podľa zákona č. 69/2018 Z. z. (novela 366/2024 Z. z.)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["sk", "en"],
  scopeNote: "Act 366/2024 Coll. amends Slovakia's Cybersecurity Act 69/2018 Coll., supervised by NBÚ with SK-CERT and JISKB as central reporting infrastructure.",
  immediateWording: true,
};

export const HR_PROFILE: JurisdictionProfile = {
  id: "hr-zks-2026-10",
  code: "HR",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Narodne novine 14/2024", "https://narodne-novine.nn.hr/clanci/sluzbeni/2024_02_14_254.html", "C", true),
    src("CERT.hr: ZKS incident", "https://www.cert.hr/zks-incident", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2024-02-15",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Zakon o kibernetičkoj sigurnosti)",
    nameLocal: "Zakon o kibernetičkoj sigurnosti",
    citation: "NN 14/2024",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2024-02-15",
    note: "In force 15 February 2024 (NN 14/2024). Croatia was the first EU Member State to transpose NIS2.",
  },
  authorities: [
    { name: "NCSC-HR (SOA / Centar za kibernetičku sigurnost)", role: "competent" },
  ],
  csirts: [
    { name: "CERT.hr (CARNET) and NCSC-HR CSIRT" },
  ],
  portal: null,
  clocks: awarenessClocks("hr-zks-clocks-2026-10", "Zakon o kibernetičkoj sigurnosti, NN 14/2024"),
  labels: {
    language: "hr",
    anchor: {
      national: "bez nepotrebnog odgađanja nakon saznanja o značajnom incidentu",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "rano upozorenje u roku od 24 sata od saznanja",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "obavijest o incidentu u roku od 72 sata od saznanja",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "u roku od 24 sata za pružatelje usluga povjerenja",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "privremeno izvješće na zahtjev nadležnog CSIRT-a",
        en: "Intermediate report upon request of the competent CSIRT",
      },
      final: {
        national: "završno izvješće najkasnije mjesec dana nakon obavijesti o incidentu",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "izvješće o napretku ako je incident još u tijeku",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "završno izvješće u roku od mjesec dana nakon rješavanja incidenta",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Prijava značajnih incidenata nadležnom CSIRT-u (CERT.hr / NCSC-HR) putem nacionalne platforme PiXi",
      en: "Report significant incidents to the competent CSIRT (CERT.hr / NCSC-HR) via the national PiXi platform.",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "hr-zks-recipients",
      label: {
        national: "Obavještavanje primatelja usluga bez nepotrebnog odgađanja",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "NN 14/2024",
    },
  ],
  registration: {
    model: "authority",
    summary: {
      national: "Kategorizacija ključnih i važnih subjekata putem nadležnog tijela (NCSC-HR) uz dostavu podataka",
      en: "Entities submit categorization data to the competent authority (NCSC-HR / sectoral authorities), which issues formal categorization notices for essential and important entities.",
    },
    changeDeadline: "u roku od 14 dana od promjene podataka",
  },
  management: {
    summary: {
      national: "Odobravanje mjera, nadzor i obvezno osposobljavanje upravljačkih tijela",
      en: "Management bodies must approve and oversee risk-management measures and complete regular cybersecurity training under NN 14/2024.",
    },
  },
  penalties: {
    summary: {
      national: "Prekršajne odredbe (Zakon o kibernetičkoj sigurnosti, NN 14/2024)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["hr", "en"],
  scopeNote: "Croatia's Zakon o kibernetičkoj sigurnosti (NN 14/2024) applies to ključni (essential) and važni (important) subjekti with NCSC-HR and CERT.hr.",
  immediateWording: true,
};

export const SI_PROFILE: JurisdictionProfile = {
  id: "si-zinfv1-2026-10",
  code: "SI",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Uradni list RS 40/2025", "https://www.uradni-list.si/glasilo-uradni-list-rs/vsebina/2025-01-1571/zakon-o-informacijski-varnosti-zinfv-1", "C", true),
    src("gov.si: ZInfV-1", "https://www.gov.si/teme/obveznosti-in-podpora-zavezancem-po-zakonu-o-informacijski-varnosti-zinfv-1/", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-06-19",
  nationalClocksEnabled: true,
  law: {
    name: "Information Security Act (Zakon o informacijski varnosti — ZInfV-1)",
    nameLocal: "Zakon o informacijski varnosti (ZInfV-1)",
    citation: "Uradni list RS 40/2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-06-19",
    note: "In force 19 June 2025 (Uradni list RS 40/2025). Supervised by URSIV with SI-CERT.",
  },
  authorities: [
    { name: "URSIV (Urad Vlade RS za informacijsko varnost)", role: "competent" },
  ],
  csirts: [
    { name: "SI-CERT and SIGOV-CERT" },
  ],
  portal: null,
  clocks: awarenessClocks("si-zinfv1-clocks-2026-10", "Zakon o informacijski varnosti (ZInfV-1), Uradni list RS 40/2025"),
  labels: {
    language: "sl",
    anchor: {
      national: "brez nepotrebnega odlašanja po seznanitvi s pomembnim incidentom",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "zgodnje opozorilo v 24 urah po seznanitvi",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "priglasitev incidenta v 72 urah po seznanitvi",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "v 24 urah za ponudnike storitev zaupanja",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "vmesno poročilo na zahtevo SI-CERT ali URSIV",
        en: "Intermediate report upon request of SI-CERT or URSIV",
      },
      final: {
        national: "končno poročilo najpozneje en mesec po priglasitvi incidenta",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "poročilo o napredku, če incident še traja",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "končno poročilo v enem mesecu po obravnavi incidenta",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Priglasitev pomembnih incidentov nacionalnemu CSIRT (SI-CERT / SIGOV-CERT) in URSIV",
      en: "Report significant incidents to SI-CERT (or SIGOV-CERT for state bodies) and URSIV.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "si-zinfv1-recipients",
      label: {
        national: "Obveščanje prejemnikov storitev brez nepotrebnega odlašanja",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "ZInfV-1",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Samoregistracija zavezancev pri URSIV v skladu z ZInfV-1",
      en: "Self-registration with URSIV as an essential (bistveni) or important (pomembni) entity under ZInfV-1, providing entity details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "brez odlašanja, najpozneje v 14 dneh",
  },
  management: {
    summary: {
      national: "Odobritev ukrepov, nadzor in redno usposabljanje poslovodnih organov",
      en: "Management bodies must approve and oversee risk-management measures and complete regular cybersecurity training under ZInfV-1.",
    },
  },
  penalties: {
    summary: {
      national: "Kazenske določbe (ZInfV-1, Uradni list RS 40/2025)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["sl", "en"],
  scopeNote: "ZInfV-1 (Uradni list RS 40/2025) transposes NIS2 in Slovenia under URSIV supervision with SI-CERT and SIGOV-CERT.",
  immediateWording: true,
};

export const CEE_PROFILES: JurisdictionProfile[] = [
  CZ_PROFILE,
  RO_PROFILE,
  HU_PROFILE,
  SK_PROFILE,
  HR_PROFILE,
  SI_PROFILE,
];
