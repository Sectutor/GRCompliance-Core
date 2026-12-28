import React, { useMemo, useState } from "react";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Label } from "@complianceos/ui/ui/label";
import { CheckCircle2, ChevronDown, ChevronUp, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";

export interface TriageResult {
  score: number;
  tier: "tier1_critical" | "tier2_medium" | "tier3_low" | "tier4_minimal";
  tierLabel: string;
  recommendedCadenceDays: number;
  summary: string;
  aiProcessing?: number;
  regulatoryScope?: number;
}

export interface EvidenceProofState {
  iso27001Verified: boolean;
  soc2Verified: boolean;
  penTestVerified: boolean;
  deltaApplied: boolean;
}

interface InherentRiskTriageCardProps {
  onApplyTriage: (result: TriageResult) => void;
  evidenceProof: EvidenceProofState;
  onChangeEvidenceProof: (next: EvidenceProofState) => void;
  onApplyEvidenceDelta: () => void;
  currentQuestionCount: number;
}

export function computeInherentRiskTriage(scores: {
  dataSensitivity: number;
  systemAccess: number;
  downtimeImpact: number;
  regulatoryScope: number;
  aiProcessing: number;
}): TriageResult {
  const total =
    scores.dataSensitivity +
    scores.systemAccess +
    scores.downtimeImpact +
    scores.regulatoryScope +
    scores.aiProcessing;

  if (total >= 10) {
    return {
      score: total,
      tier: "tier1_critical",
      tierLabel: "Tier 1 · Critical",
      recommendedCadenceDays: 180,
      summary: `Inherent score ${total}/14 — Deep Assurance Questionnaire (95–261+ Qs) + independent audit proof required.`,
      aiProcessing: scores.aiProcessing,
      regulatoryScope: scores.regulatoryScope,
    };
  }
  if (total >= 5) {
    return {
      score: total,
      tier: "tier2_medium",
      tierLabel: "Tier 2 · Medium",
      recommendedCadenceDays: 365,
      summary: `Inherent score ${total}/14 — Standard Security & Privacy Questionnaire (45–75 Qs) + annual review.`,
      aiProcessing: scores.aiProcessing,
      regulatoryScope: scores.regulatoryScope,
    };
  }
  if (total >= 2) {
    return {
      score: total,
      tier: "tier3_low",
      tierLabel: "Tier 3 · Low",
      recommendedCadenceDays: 730,
      summary: `Inherent score ${total}/14 — Baseline Security Screen (MVSP 25 Qs) + biennial review.`,
      aiProcessing: scores.aiProcessing,
      regulatoryScope: scores.regulatoryScope,
    };
  }
  return {
    score: total,
    tier: "tier4_minimal",
    tierLabel: "Tier 4 · Minimal (No Questionnaire Needed)",
    recommendedCadenceDays: 730,
    summary: `Inherent score ${total}/14 — Minimal exposure; standard contractual confidentiality clause is sufficient (no questionnaire required).`,
    aiProcessing: scores.aiProcessing,
    regulatoryScope: scores.regulatoryScope,
  };
}

export default function InherentRiskTriageCard({
  onApplyTriage,
  evidenceProof,
  onChangeEvidenceProof,
  onApplyEvidenceDelta,
  currentQuestionCount,
}: InherentRiskTriageCardProps) {
  const [open, setOpen] = useState(false);
  const [dataSensitivity, setDataSensitivity] = useState(2);
  const [systemAccess, setSystemAccess] = useState(1);
  const [downtimeImpact, setDowntimeImpact] = useState(1);
  const [regulatoryScope, setRegulatoryScope] = useState(1);
  const [aiProcessing, setAiProcessing] = useState(0);

  const result = useMemo(
    () =>
      computeInherentRiskTriage({
        dataSensitivity,
        systemAccess,
        downtimeImpact,
        regulatoryScope,
        aiProcessing,
      }),
    [dataSensitivity, systemAccess, downtimeImpact, regulatoryScope, aiProcessing]
  );

  const hasIndependentCert =
    evidenceProof.iso27001Verified || evidenceProof.soc2Verified || evidenceProof.penTestVerified;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 overflow-hidden">
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 hover:text-indigo-700"
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
          Inherent Risk Triage (5 Internal Questions) &amp; Evidence-First Waiver
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            className={
              result.tier === "tier1_critical"
                ? "bg-red-600 text-white text-[10px]"
                : result.tier === "tier2_medium"
                  ? "bg-amber-500 text-white text-[10px]"
                  : result.tier === "tier3_low"
                    ? "bg-emerald-600 text-white text-[10px]"
                    : "bg-slate-600 text-white text-[10px]"
            }
          >
            {result.tierLabel} ({result.score}/14)
          </Badge>
          {hasIndependentCert && (
            <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 text-[10px]">
              Independent Proof On File
            </Badge>
          )}
        </div>
      </div>

      {open && (
        <div className="border-t bg-white p-3.5 space-y-4">
          {/* 5 Internal Inherent Risk Questions */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div>
              <Label className="text-[11px] text-slate-600">1. Data Sensitivity</Label>
              <select
                className="w-full h-8 rounded border bg-white px-2 text-xs mt-1"
                value={dataSensitivity}
                onChange={(e) => setDataSensitivity(Number(e.target.value))}
              >
                <option value={0}>Public / No Data (0)</option>
                <option value={1}>Internal Business Data (1)</option>
                <option value={2}>Customer / Employee PII (2)</option>
                <option value={3}>Special Category / Financial (3)</option>
              </select>
            </div>
            <div>
              <Label className="text-[11px] text-slate-600">2. System Access</Label>
              <select
                className="w-full h-8 rounded border bg-white px-2 text-xs mt-1"
                value={systemAccess}
                onChange={(e) => setSystemAccess(Number(e.target.value))}
              >
                <option value={0}>No System Access (0)</option>
                <option value={1}>Standalone SaaS (1)</option>
                <option value={2}>SSO / API Integration (2)</option>
                <option value={3}>Prod / Core Infra Access (3)</option>
              </select>
            </div>
            <div>
              <Label className="text-[11px] text-slate-600">3. 48h Downtime Impact</Label>
              <select
                className="w-full h-8 rounded border bg-white px-2 text-xs mt-1"
                value={downtimeImpact}
                onChange={(e) => setDowntimeImpact(Number(e.target.value))}
              >
                <option value={0}>Minimal (0)</option>
                <option value={1}>Moderate (1)</option>
                <option value={2}>Major Disruption (2)</option>
                <option value={3}>Critical / Halts Operations (3)</option>
              </select>
            </div>
            <div>
              <Label className="text-[11px] text-slate-600">4. Regulatory Scope</Label>
              <select
                className="w-full h-8 rounded border bg-white px-2 text-xs mt-1"
                value={regulatoryScope}
                onChange={(e) => setRegulatoryScope(Number(e.target.value))}
              >
                <option value={0}>Out of Scope (0)</option>
                <option value={1}>GDPR Art. 28 Processor (1)</option>
                <option value={2}>NIS2 Supply Chain (2)</option>
                <option value={3}>DORA Critical ICT (3)</option>
              </select>
            </div>
            <div>
              <Label className="text-[11px] text-slate-600">5. AI Data Usage</Label>
              <select
                className="w-full h-8 rounded border bg-white px-2 text-xs mt-1"
                value={aiProcessing}
                onChange={(e) => setAiProcessing(Number(e.target.value))}
              >
                <option value={0}>No AI Features (0)</option>
                <option value={1}>Internal AI Assist (1)</option>
                <option value={2}>Processes Customer Data in AI (2)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs">
            <span className="text-slate-800">{result.summary}</span>
            <Button
              type="button"
              size="sm"
              className="h-7 text-[11px] bg-indigo-600 hover:bg-indigo-700"
              onClick={() => onApplyTriage(result)}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Apply {result.tierLabel}
            </Button>
          </div>

          {/* Evidence-First Waiver Section */}
          <div className="border-t pt-3 space-y-2">
            <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Step 2 · Evidence-First Scoping (Avoid Re-Asking Audited Controls)
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evidenceProof.iso27001Verified}
                    onChange={(e) =>
                      onChangeEvidenceProof({ ...evidenceProof, iso27001Verified: e.target.checked })
                    }
                  />
                  Valid ISO/IEC 27001 + SoA verified
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evidenceProof.soc2Verified}
                    onChange={(e) =>
                      onChangeEvidenceProof({ ...evidenceProof, soc2Verified: e.target.checked })
                    }
                  />
                  Valid SOC 2 Type II verified
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evidenceProof.penTestVerified}
                    onChange={(e) =>
                      onChangeEvidenceProof({ ...evidenceProof, penTestVerified: e.target.checked })
                    }
                  />
                  Recent Pen-Test summary verified
                </label>
              </div>
              {hasIndependentCert && currentQuestionCount > 12 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                  onClick={onApplyEvidenceDelta}
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1" /> Trim to Targeted Delta (Privacy, Incident, Access &amp; Residency)
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
