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
 * Wave 1 — DACH, Benelux & EU Nordics transposition packs:
 * AT (Austria), LU (Luxembourg), SE (Sweden), DK (Denmark), FI (Finland).
 * All kept Draft - pending legal review with Technical Editor as reviewer.
 */
export const AT_PROFILE: JurisdictionProfile = {
  id: "at-nisg2026-2026-10",
  code: "AT",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Bundesamt für Cybersicherheit: Meldepflicht", "https://www.bundesamt-cybersicherheit.gv.at/303/meldepflicht-und-fristen.html", "B", true),
    src("Bundesamt für Cybersicherheit: Registrierung", "https://www.bundesamt-cybersicherheit.gv.at/303/registrierung.html", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-10-01",
  nationalClocksEnabled: true,
  law: {
    name: "NISG 2026 (Network and Information Systems Security Act 2026)",
    nameLocal: "Netz- und Informationssystemsicherheitsgesetz 2026 (NISG 2026)",
    citation: "BGBl. I Nr. 94/2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-10-01",
    note: "In force 1 October 2026 (BGBl. I Nr. 94/2025). Registration via USP NIS2-Services.",
  },
  authorities: [
    { name: "Bundesamt für Cybersicherheit", role: "competent" },
  ],
  csirts: [
    { name: "Sector CSIRTs: national CERT (CERT.at), GovCERT, Austrian Health CERT" },
  ],
  portal: {
    name: "USP app NIS2-Services",
    url: "https://www.bundesamt-cybersicherheit.gv.at/303/registrierung.html",
  },
  clocks: awarenessClocks("at-nisg2026-clocks-2026-10", "NISG 2026, BGBl. I Nr. 94/2025"),
  labels: {
    language: "de",
    anchor: {
      national: "unverzüglich ab Kenntniserlangung eines erheblichen Cybersicherheitsvorfalls",
      en: "without undue delay upon becoming aware of a significant cybersecurity incident",
    },
    stages: {
      earlyWarning: {
        national: "Frühwarnung unverzüglich, spätestens binnen 24 Stunden",
        en: "Early warning without undue delay and within 24 hours of awareness",
      },
      notification: {
        national: "Vorfallmeldung unverzüglich, spätestens binnen 72 Stunden",
        en: "Incident notification without undue delay and within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "binnen 24 Stunden für Vertrauensdiensteanbieter",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "Zwischenbericht auf Ersuchen des CSIRT oder der Behörde",
        en: "Intermediate report upon request of the CSIRT or authority",
      },
      final: {
        national: "Abschlussbericht spätestens einen Monat nach der Vorfallmeldung",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "Fortschrittsbericht bei noch andauerndem Vorfall",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "Abschlussbericht binnen eines Monats nach Bewältigung des Vorfalls",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Meldung über das USP-Portal (NIS2-Services) an das zuständige CSIRT und das Bundesamt für Cybersicherheit",
      en: "Submit via the USP NIS2-Services portal to the competent CSIRT and Bundesamt für Cybersicherheit.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "at-nisg-recipients",
      label: {
        national: "Unverzügliche Unterrichtung betroffener Dienstleistungsempfänger",
        en: "Notify affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "NISG 2026",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registrierung über das Unternehmensserviceportal (USP app NIS2-Services) beim Bundesamt für Cybersicherheit",
      en: "Self-registration via USP app NIS2-Services with Bundesamt für Cybersicherheit, including entity details, sector, IP ranges, and cross-border EU operations.",
    },
    changeDeadline: "unverzüglich, spätestens binnen zwei Wochen",
  },
  management: {
    summary: {
      national: "Billigung, Überwachung und verpflichtende Schulungen der Leitungsorgane nach NISG 2026",
      en: "Management bodies must approve and oversee cybersecurity risk-management measures and complete mandatory cybersecurity training under NISG 2026.",
    },
  },
  penalties: {
    summary: {
      national: "Verwaltungsstrafen nach NISG 2026",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["de", "en"],
  scopeNote: "NISG 2026 (BGBl. I Nr. 94/2025) transposes NIS2 for essential (wesentliche) and important (wichtige) entities in Austria.",
  immediateWording: true,
};

export const LU_PROFILE: JurisdictionProfile = {
  id: "lu-nis2-2026-10",
  code: "LU",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Legilux: loi du 5 mai 2026", "https://legilux.public.lu/filestore/eli/etat/leg/loi/2026/05/05/a225/jo/fr/pdfa/eli-etat-leg-loi-2026-05-05-a225-jo-fr-pdfa.pdf", "B", true),
    src("ILR: auto-enregistrement", "https://www.ilr.lu/secteurs-activites/niss/auto-enregistrement/", "B"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-05-10",
  nationalClocksEnabled: true,
  law: {
    name: "Act of 5 May 2026 transposing Directive (EU) 2022/2555 (NIS2)",
    nameLocal: "Loi du 5 mai 2026",
    citation: "Mémorial A n° 225",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-05-10",
    note: "In force 10 May 2026 (Mémorial A n° 225). Self-registration via ILR.",
  },
  authorities: [
    { name: "Institut Luxembourgeois de Régulation (ILR)", role: "competent" },
  ],
  csirts: [
    { name: "CIRCL and GOVCERT.LU" },
  ],
  portal: {
    name: "ILR self-registration",
    url: "https://www.ilr.lu/secteurs-activites/niss/auto-enregistrement/",
  },
  clocks: awarenessClocks("lu-nis2-clocks-2026-10", "Loi du 5 mai 2026, Mémorial A n° 225"),
  labels: {
    language: "fr",
    anchor: {
      national: "dès qu'elle a connaissance de l'incident significatif",
      en: "upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "alerte précoce sans retard injustifié et dans les 24 heures",
        en: "Early warning without undue delay and within 24 hours of awareness",
      },
      notification: {
        national: "notification d'incident dans les 72 heures",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "dans les 24 heures pour les prestataires de services de confiance",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "rapport intermédiaire à la demande du CSIRT ou de l'ILR",
        en: "Intermediate report upon request of CIRCL / GOVCERT.LU or ILR",
      },
      final: {
        national: "rapport final au plus tard un mois après la notification",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "rapport d'avancement si l'incident est toujours en cours",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "rapport final dans le mois suivant le traitement de l'incident",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Notification auprès du CSIRT compétent (CIRCL ou GOVCERT.LU) et de l'ILR",
      en: "Notify the competent CSIRT (CIRCL for private entities, GOVCERT.LU for public entities) and ILR.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "lu-nis2-recipients",
      label: {
        national: "Notification sans retard injustifié aux destinataires des services concernés",
        en: "Inform affected service recipients without undue delay of significant incidents or threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "Loi du 5 mai 2026",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Auto-enregistrement auprès de l'Institut Luxembourgeois de Régulation (ILR)",
      en: "Self-registration via the ILR portal with entity identification, sector, IP ranges, and cross-border EU Member States.",
    },
    changeDeadline: "sans retard et au plus tard dans les deux semaines",
  },
  management: {
    summary: {
      national: "Approbation, supervision et formation obligatoire des organes de direction",
      en: "Management bodies must approve and oversee risk-management measures and complete mandatory cybersecurity training under the Act of 5 May 2026.",
    },
  },
  penalties: {
    summary: {
      national: "Sanctions administratives (Loi du 5 mai 2026)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["fr", "de", "en"],
  scopeNote: "Loi du 5 mai 2026 (Mémorial A n° 225) establishes ILR as competent authority alongside CIRCL and GOVCERT.LU. Awareness baseline clocks apply.",
  immediateWording: true,
};

export const SE_PROFILE: JurisdictionProfile = {
  id: "se-csl-2026-10",
  code: "SE",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Riksdagen: SFS 2025:1506", "https://data.riksdagen.se/dokument/sfs-2025-1506.html", "C", true),
    src("NCSC Sweden: NIS2", "https://www.ncsc.se/sv/radgivning-och-stod/cybersakerhetslagen-nis2/sa-ser-nis2-regleringen-ut/", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2026-01-15",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Cybersäkerhetslag 2025:1506)",
    nameLocal: "Cybersäkerhetslag (2025:1506)",
    citation: "SFS 2025:1506",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2026-01-15",
    note: "In force 15 January 2026 (SFS 2025:1506). Reporting via Cyberportalen / CERT-SE.",
  },
  authorities: [
    { name: "Sector supervisory authorities and NCSC Sweden (FRA)", role: "competent" },
  ],
  csirts: [
    { name: "CERT-SE" },
  ],
  portal: {
    name: "Cyberportalen",
    url: "https://www.ncsc.se/sv/radgivning-och-stod/cybersakerhetslagen-nis2/sa-ser-nis2-regleringen-ut/",
  },
  clocks: awarenessClocks("se-csl-clocks-2026-10", "Cybersäkerhetslag (2025:1506), SFS 2025:1506"),
  labels: {
    language: "sv",
    anchor: {
      national: "utan onödigt dröjsmål efter att verksamhetsutövaren fått kännedom om den betydande incidenten",
      en: "without undue delay after becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "tidig varning inom 24 timmar från kännedom",
        en: "Early warning within 24 hours of becoming aware",
      },
      notification: {
        national: "incidentanmälan inom 72 timmar från kännedom",
        en: "Incident notification within 72 hours of becoming aware",
      },
      notificationTrustService: {
        national: "inom 24 timmar för tillhandahållare av betrodda tjänster",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "delrapport på begäran av CERT-SE eller tillsynsmyndighet",
        en: "Intermediate report upon request of CERT-SE or supervisory authority",
      },
      final: {
        national: "slutrapport senast en månad efter incidentanmälan",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "lägesrapport om incidenten fortfarande pågår",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "slutrapport inom en månad efter att incidenten hanterats",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Rapportering av betydande incidenter till CERT-SE via Cyberportalen",
      en: "Submit significant incident notifications to CERT-SE via Cyberportalen.",
    },
    reportTo: ["csirt"],
  },
  extraNotices: [
    {
      id: "se-csl-recipients",
      label: {
        national: "Information till tjänstemottagare utan onödigt dröjsmål vid betydande incident eller cyberhot",
        en: "Inform service recipients without undue delay of significant incidents or cyber threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "SFS 2025:1506",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Anmälan av verksamhet till behörig tillsynsmyndighet via Cyberportalen",
      en: "Register with the competent Swedish supervisory authority via Cyberportalen, providing organization details, sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "utan dröjsmål och senast inom två veckor",
  },
  management: {
    summary: {
      national: "Ledningens godkännande, tillsyn och utbildningsplikt enligt cybersäkerhetslagen",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under SFS 2025:1506.",
    },
  },
  penalties: {
    summary: {
      national: "Sanktionsavgifter enligt cybersäkerhetslagen (SFS 2025:1506)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["sv", "en"],
  scopeNote: "Cybersäkerhetslag (2025:1506) applies to väsentliga (essential) and viktiga (important) entities across Sweden, supervised by sectoral authorities with CERT-SE as national CSIRT.",
  immediateWording: true,
};

export const DK_PROFILE: JurisdictionProfile = {
  id: "dk-nis2-2026-10",
  code: "DK",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Retsinformation: lov nr. 434 af 6. maj 2025", "https://www.retsinformation.dk/eli/lta/2025/434", "C", true),
    src("SAMSIK: registrering", "https://samsik.dk/nis2/registrering-nis2/", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-07-01",
  nationalClocksEnabled: true,
  law: {
    name: "Danish NIS2 Act (NIS 2-loven)",
    nameLocal: "NIS 2-loven, lov nr. 434 af 6. maj 2025",
    citation: "lov nr. 434 af 6. maj 2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-07-01",
    note: "In force 1 July 2025 (lov nr. 434 af 6. maj 2025). Registration via Virk / SAMSIK.",
  },
  authorities: [
    { name: "SAMSIK and sector authorities", role: "competent" },
  ],
  csirts: [
    { name: "CFCS (Center for Cybersikkerhed)" },
  ],
  portal: {
    name: "Virk",
    url: "https://samsik.dk/nis2/registrering-nis2/",
  },
  clocks: awarenessClocks("dk-nis2-clocks-2026-10", "NIS 2-loven, lov nr. 434 af 6. maj 2025"),
  labels: {
    language: "da",
    anchor: {
      national: "uden unødigt ophold efter at have fået kendskab til den væsentlige hændelse",
      en: "without undue delay after becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "tidlig varsling inden for 24 timer efter kendskab",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "hændelsesunderretning inden for 72 timer efter kendskab",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "inden for 24 timer for tillidstjenesteudbydere",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "foreløbig rapport efter anmodning fra CFCS eller tilsynsmyndighed",
        en: "Intermediate report upon request of CFCS or competent authority",
      },
      final: {
        national: "endelig rapport senest en måned efter hændelsesunderretningen",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "statusrapport hvis hændelsen fortsat pågår",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "endelig rapport senest en måned efter hændelsens afslutning",
        en: "Final report within one month after the incident is resolved",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Indberetning via Virk til CFCS og den relevante sektormyndighed",
      en: "Report significant incidents via Virk to CFCS and the relevant sectoral authority.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "dk-nis2-recipients",
      label: {
        national: "Underretning af tjenestemodtagere uden unødigt ophold",
        en: "Notify service recipients without undue delay of significant incidents or cyber threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "NIS 2-loven",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Registrering via Virk.dk til SAMSIK og sektormyndigheder",
      en: "Self-registration via Virk.dk with CVR details, sector, IP ranges, and cross-border EU Member States.",
    },
    changeDeadline: "uden unødigt ophold og senest inden to uger",
  },
  management: {
    summary: {
      national: "Ledelsesgodkendelse, tilsyn og uddannelsespligt efter NIS 2-loven",
      en: "Management bodies must approve and oversee risk-management measures and complete cybersecurity training under NIS 2-loven.",
    },
  },
  penalties: {
    summary: {
      national: "Bødestraf efter NIS 2-loven (lov nr. 434 af 6. maj 2025)",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["da", "en"],
  scopeNote: "NIS 2-loven (lov nr. 434 af 6. maj 2025) transposes NIS2 for væsentlige (essential) and vigtige (important) entities in Denmark, with sector-specific acts for telecoms and financial services.",
  immediateWording: true,
};

export const FI_PROFILE: JurisdictionProfile = {
  id: "fi-ktl-2026-10",
  code: "FI",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    src("Finlex: 124/2025", "https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2025/124", "C", true),
    src("Kyberturvallisuuskeskus: ilmoittautuminen", "https://kyberturvallisuuskeskus.fi/fi/nis2-ja-kyberturvallisuuslaki/ilmoittaudu-traficomin-nis2-toimijaluetteloon", "C"),
  ],
  verifiedBy: null,
  reviewer: "Technical Editor",
  approvedBy: null,
  validFrom: "2025-04-08",
  nationalClocksEnabled: true,
  law: {
    name: "Cybersecurity Act (Kyberturvallisuuslaki 124/2025)",
    nameLocal: "Kyberturvallisuuslaki 124/2025",
    citation: "124/2025",
  },
  transposition: {
    status: "transposed",
    inForceFrom: "2025-04-08",
    note: "In force 8 April 2025 (124/2025). Registration in Traficom's NIS2 entity list.",
  },
  authorities: [
    { name: "Traficom and sector authorities", role: "competent" },
  ],
  csirts: [
    { name: "NCSC-FI (Kyberturvallisuuskeskus)" },
  ],
  portal: {
    name: "Traficom NIS2 entity list",
    url: "https://kyberturvallisuuskeskus.fi/fi/nis2-ja-kyberturvallisuuslaki/ilmoittaudu-traficomin-nis2-toimijaluetteloon",
  },
  clocks: awarenessClocks("fi-ktl-clocks-2026-10", "Kyberturvallisuuslaki 124/2025"),
  labels: {
    language: "fi",
    anchor: {
      national: "viipymättä saatuaan tiedon merkittävästä poikkeamasta",
      en: "without undue delay upon becoming aware of the significant incident",
    },
    stages: {
      earlyWarning: {
        national: "ensivaiheen ilmoitus 24 tunnin kuluessa tiedonsaannista",
        en: "Early warning within 24 hours of awareness",
      },
      notification: {
        national: "jatkoilmoitus 72 tunnin kuluessa tiedonsaannista",
        en: "Incident notification within 72 hours of awareness",
      },
      notificationTrustService: {
        national: "24 tunnin kuluessa luottamuspalvelun tarjoajille",
        en: "Within 24 hours for trust service providers",
      },
      intermediate: {
        national: "väliraportti valvovan viranomaisen tai CSIRT-yksikön pyynnöstä",
        en: "Intermediate report upon request of NCSC-FI or supervisory authority",
      },
      final: {
        national: "loppuraportti viimeistään kuukauden kuluttua jatkoilmoituksesta",
        en: "Final report no later than one month after the incident notification",
      },
      progress: {
        national: "tilanneraportti, jos poikkeama on edelleen käynnissä",
        en: "Progress report if the incident is still ongoing at one month",
      },
      finalAfterHandled: {
        national: "loppuraportti kuukauden kuluttua poikkeaman käsittelystä",
        en: "Final report within one month after the incident is handled",
      },
    },
  },
  reportingDetail: {
    summary: {
      national: "Ilmoitus valvovalle viranomaiselle ja Kyberturvallisuuskeskukselle (NCSC-FI)",
      en: "Report significant incidents to the competent sectoral supervisory authority and NCSC-FI.",
    },
    reportTo: ["csirt", "authority"],
  },
  extraNotices: [
    {
      id: "fi-ktl-recipients",
      label: {
        national: "Ilmoitus palvelun vastaanottajille ilman aiheetonta viivytystä",
        en: "Notify service recipients without undue delay of significant incidents or cyber threats",
      },
      due: "without_undue_delay",
      recipient: "service recipients",
      article: "124/2025",
    },
  ],
  registration: {
    model: "self",
    summary: {
      national: "Ilmoittautuminen Traficomin ja sektoriviranomaisten NIS2-toimijaluetteloon",
      en: "Register in the NIS2 entity list maintained by Traficom and sectoral supervisory authorities, including Business ID (Y-tunnus), sector, IP ranges, and EU Member States.",
    },
    changeDeadline: "viipymättä, viimeistään kahden viikon kuluessa",
  },
  management: {
    summary: {
      national: "Johdon vastuu riskienhallinnan hyväksymisestä, valvonnasta ja koulutuksesta",
      en: "Management bodies must approve and oversee risk-management measures and maintain sufficient cybersecurity competence through training under Act 124/2025.",
    },
  },
  penalties: {
    summary: {
      national: "Seuraamusmaksut kyberturvallisuuslain 124/2025 mukaisesti",
      en: "Essential entities: up to €10,000,000 or 2% of global annual turnover. Important entities: up to €7,000,000 or 1.4% of global annual turnover.",
    },
  },
  templateLanguages: ["fi", "sv", "en"],
  scopeNote: "Kyberturvallisuuslaki (124/2025) transposes NIS2 for keskeiset (essential) and tärkeät (important) toimijat in Finland, supervised by Traficom and sectoral regulators.",
  immediateWording: true,
};

export const NORDICS_DACH_BENELUX_PROFILES: JurisdictionProfile[] = [
  AT_PROFILE,
  LU_PROFILE,
  SE_PROFILE,
  DK_PROFILE,
  FI_PROFILE,
];
