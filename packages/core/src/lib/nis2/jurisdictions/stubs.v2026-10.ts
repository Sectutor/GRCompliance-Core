/**
 * Status-card profiles for EU Member States whose national NIS2 transposition
 * law is not yet in force (FR, ES, IE). Clocks are null, so the registry uses
 * the EU Directive (EU) 2022/2555 baseline with a "no national law in force" warning.
 *
 * All 24 transposed EU Member States have full Premium transposition packs.
 */

import type { EUCountryCode } from "../competent-authorities";
import type { JurisdictionProfile, SourceRef } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

const RETRIEVED = "2026-10-22";

interface StubInput {
  code: EUCountryCode;
  law: string;
  lawLocal: string;
  citation: string;
  transposition: JurisdictionProfile["transposition"]["status"];
  inForceFrom: string | null;
  validFrom: string;
  note?: string;
  authority: string;
  csirt: string;
  portal: string | null;
  portalUrl?: string;
  sources: SourceRef[];
}

function stub(input: StubInput): JurisdictionProfile {
  return {
    id: `${input.code.toLowerCase()}-status-2026-10`,
    code: input.code,
    version: "2026-10",
    status: DRAFT_PENDING_LEGAL_REVIEW,
    sources: input.sources,
    verifiedBy: null,
    reviewer: null,
    approvedBy: null,
    validFrom: input.validFrom,
    nationalClocksEnabled: false,
    law: { name: input.law, nameLocal: input.lawLocal, citation: input.citation },
    transposition: {
      status: input.transposition,
      inForceFrom: input.inForceFrom,
      note: input.note,
    },
    authorities: [{ name: input.authority, role: "competent" }],
    csirts: [{ name: input.csirt }],
    portal: input.portal ? { name: input.portal, url: input.portalUrl } : null,
    clocks: null,
    labels: null,
    reportingDetail: null,
    extraNotices: null,
    registration: null,
    management: null,
    penalties: null,
    templateLanguages: null,
    scopeNote: null,
    immediateWording: null,
  };
}

function src(title: string, url: string, grade: SourceRef["grade"], primary = false): SourceRef {
  return { title, url, retrievedAt: RETRIEVED, primary, grade };
}

export const STUB_PROFILES: JurisdictionProfile[] = [
  stub({
    code: "FR",
    law: "Projet de loi relatif à la résilience des infrastructures critiques et au renforcement de la cybersécurité",
    lawLocal: "Projet de loi relatif à la résilience des infrastructures critiques et au renforcement de la cybersécurité (AN n° 1779)",
    citation: "Assemblée nationale n° 1779",
    transposition: "none",
    inForceFrom: null,
    validFrom: "2024-10-17",
    note: "Not transposed. The plan's grade is C.",
    authority: "ANSSI",
    csirt: "CERT-FR",
    portal: "MonEspaceNIS2",
    portalUrl: "https://aide.monespacenis2.cyber.gouv.fr/fr/article/avancement-de-la-transposition-de-la-directive-nis-2-1b3j1da/",
    sources: [
      src("Assemblée nationale: amendement 1779", "https://www.assemblee-nationale.fr/dyn/17/amendements/1779/AN/281", "C", true),
      src("MonEspaceNIS2: avancement", "https://aide.monespacenis2.cyber.gouv.fr/fr/article/avancement-de-la-transposition-de-la-directive-nis-2-1b3j1da/", "C"),
    ],
  }),
  stub({
    code: "IE",
    law: "National Cyber Security Bill",
    lawLocal: "National Cyber Security Bill (General Scheme, August 2024)",
    citation: "General Scheme, August 2024. Not enacted in the plan's sources.",
    transposition: "none",
    inForceFrom: null,
    validFrom: "2024-10-17",
    note: "Not transposed as of the plan's grade C sources.",
    authority: "NCSC (Ireland)",
    csirt: "NCSC (Ireland)",
    portal: null,
    sources: [
      src("Oireachtas question, 13 October 2026", "https://www.oireachtas.ie/en/debates/question/2026-10-13/533/", "C", true),
      src("NCSC Ireland: NIS2", "https://www.ncsc.gov.ie/nis2/", "C"),
    ],
  }),
  stub({
    code: "ES",
    law: "Anteproyecto de Ley de Coordinación y Gobernanza de la Ciberseguridad",
    lawLocal: "Anteproyecto de Ley de Coordinación y Gobernanza de la Ciberseguridad",
    citation: "Council of Ministers, 14 January 2025. Not in the BOE in the plan's sources.",
    transposition: "none",
    inForceFrom: null,
    validFrom: "2024-10-17",
    note: "Not transposed. RDL 12/2018 remains the NIS1 text in the plan's sources. Grade C.",
    authority: "Sector authorities under RD 43/2021",
    csirt: "CCN-CERT (public) and INCIBE-CERT (private)",
    portal: null,
    sources: [
      src("Departamento de Seguridad Nacional", "https://www.dsn.gob.es/en/node/24160", "C", true),
      src("Consejo de Estado", "https://www.consejo-estado.es/portal-de-transparencia/asuntos-despachados/pleno/interior-495/", "C"),
    ],
  }),
];
