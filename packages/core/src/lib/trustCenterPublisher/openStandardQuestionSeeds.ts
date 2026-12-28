/**
 * 100% Verbatim Official Open-Standard & Public Government Questionnaires
 * for the Zero-Trust EU Questionnaire Exchange.
 *
 * ZERO AI-authored or fabricated questions — every single question in
 * `officialQuestionPacks.json` was extracted verbatim from its official
 * open-licensed / public-domain upstream source:
 *
 * - MVSP v3.0 (25 controls) — CC0 1.0 Public Domain (github.com/vendorsec/mvsp)
 * - Google VSAQ (242 questions across 4 official templates: Web App 73,
 *   Security & Privacy 45, Infrastructure 95, Physical & Datacenter 29)
 *   — Apache License 2.0 (github.com/google/vsaq)
 * - Belgium CCB CyFun 2025 (Small 8 + Full Essential 218 requirements)
 *   — Public Government Standard (Centre for Cybersecurity Belgium)
 *
 * Proprietary licensed questionnaires (CSA CAIQ v4 261 Qs, Shared Assessments
 * SIG, EDUCAUSE HECVAT) are supported via the workspace Excel/CSV/JSON Importer.
 */

import type { ExchangeQuestion } from "./questionnaireExchangeProtocol";
import officialPacksData from "./officialQuestionPacks.json";

export interface SeedQuestionPack {
  packKey: string;
  label: string;
  description: string;
  standardSource: string;
  licenseName: string;
  attribution: string;
  paidOnly: boolean;
  questions: ExchangeQuestion[];
}

export const OPEN_STANDARD_SEED_PACKS: SeedQuestionPack[] =
  officialPacksData as SeedQuestionPack[];
