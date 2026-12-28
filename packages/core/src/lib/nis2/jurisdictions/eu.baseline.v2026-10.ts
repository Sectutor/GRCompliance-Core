import { EU_NIS2_BASELINE_CLOCKS } from "./types";
import type { JurisdictionProfile } from "./profileTypes";
import { DRAFT_PENDING_LEGAL_REVIEW } from "./profileTypes";

/**
 * Directive (EU) 2022/2555 Article 23(4).
 * The clock numbers are EU_NIS2_BASELINE_CLOCKS. This file is the fallback
 * profile. It is not a member-state pack.
 */
export const EU_PROFILE: JurisdictionProfile = {
  id: "eu-nis2-2026-10",
  code: "EU",
  version: "2026-10",
  status: DRAFT_PENDING_LEGAL_REVIEW,
  sources: [
    {
      title: "Directive (EU) 2022/2555",
      article: "Article 23(4)",
      url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32022L2555",
      retrievedAt: "2026-10-22",
      primary: true,
      grade: "A",
    },
  ],
  verifiedBy: null,
  reviewer: null,
  approvedBy: null,
  validFrom: "2022-12-27",
  nationalClocksEnabled: false,
  law: {
    name: "Directive (EU) 2022/2555",
    nameLocal: "Directive (EU) 2022/2555",
    citation: "OJ L 333, 27.12.2022, p. 80, Article 23(4)",
  },
  transposition: {
    status: "transposed",
    inForceFrom: null,
    note: "Union baseline. Member-state application depends on national transposition. The baseline date is the Official Journal publication date, not a national entry-into-force date.",
  },
  authorities: [],
  csirts: [],
  portal: null,
  clocks: EU_NIS2_BASELINE_CLOCKS,
  labels: {
    language: "en",
    anchor: { national: "becoming aware", en: "becoming aware" },
    stages: {
      earlyWarning: {
        national: "Early warning within 24 hours of becoming aware",
        en: "Early warning within 24 hours of becoming aware",
      },
      notification: {
        national: "Incident notification within 72 hours of becoming aware",
        en: "Incident notification within 72 hours of becoming aware",
      },
      notificationTrustService: {
        national: "Trust service providers: notification within 24 hours",
        en: "Trust service providers: notification within 24 hours",
      },
      intermediate: {
        national: "Intermediate report on request",
        en: "Intermediate report on request",
      },
      final: {
        national: "Final report not later than one month after the notification",
        en: "Final report not later than one month after the notification",
      },
      progress: {
        national: "Progress report if the incident is still ongoing",
        en: "Progress report if the incident is still ongoing",
      },
    },
  },
  reportingDetail: null,
  extraNotices: null,
  registration: null,
  management: null,
  penalties: null,
  templateLanguages: ["en"],
  scopeNote: null,
  immediateWording: true,
};
