import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import {
    AlertTriangle,
    ArrowRight,
    Bot,
    CheckCircle2,
    Copy,
    Download,
    ExternalLink,
    FileCode2,
    FileText,
    GitBranch,
    GitCommit,
    Github,
    History,
    ListPlus,
    Loader2,
    Lock,
    Package,
    Play,
    ShieldCheck,
    Sparkles,
    Terminal,
    TrendingUp,
    XCircle,
} from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { PageGuide } from "@/components/PageGuide";
import { useClientContext } from "@/contexts/ClientContext";
import { trpc } from "@/lib/trpc";
import type { GitRepoVerificationReport } from "@/lib/gitMitigationVerifier";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";

export default function GitCodeVerificationPage() {
    const { selectedClientId } = useClientContext();
    const params = useParams();
    const clientId = params.clientId ? parseInt(params.clientId, 10) : (selectedClientId || 0);

    const initialProjectIdFromQuery = useMemo(() => {
        if (typeof window === "undefined") return "";
        const sp = new URLSearchParams(window.location.search);
        return sp.get("projectId") || "";
    }, []);

    const { data: projects = [], refetch: refetchProjects } = trpc.devProjects.list.useQuery(
        { clientId },
        { enabled: clientId > 0 }
    );

    const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectIdFromQuery);
    const [asvsLevel, setAsvsLevel] = useState<"L1" | "L2" | "L3">("L2");
    const [asvsLevelFromApp, setAsvsLevelFromApp] = useState<boolean>(false);
    const [verificationMode, setVerificationMode] = useState<"asvs" | "ai">("asvs");
    const [repoUrl, setRepoUrl] = useState("");
    const [branch, setBranch] = useState("");
    const [githubToken, setGithubToken] = useState("");
    const [report, setReport] = useState<GitRepoVerificationReport | null>(null);
    const [selectedRiskIds, setSelectedRiskIds] = useState<number[]>([]);
    const [selectedControlCodes, setSelectedControlCodes] = useState<string[]>([]);
    const [controlVerdictFilter, setControlVerdictFilter] = useState<"in_scope" | "risk_driven" | "verified" | "not_found" | "not_applicable">("in_scope");
    const [controlChapterFilter, setControlChapterFilter] = useState<string>("all");
    const [sbomCreateCveRisks, setSbomCreateCveRisks] = useState<boolean>(false);
    const [createdTaskMeta, setCreatedTaskMeta] = useState<Record<string, { githubIssueUrl?: string; githubIssueNumber?: number; githubNewIssuePrefillUrl?: string; channels: string[] }>>({});

    const { data: savedHistory = [], refetch: refetchHistory } = trpc.devProjects.getGitVerificationHistory.useQuery(
        { clientId, devProjectId: Number(selectedProjectId) || 0 },
        { enabled: clientId > 0 && Number(selectedProjectId) > 0 }
    );

    const createTaskMutation = trpc.devProjects.createTask.useMutation({
        onSuccess: (res: any, vars: any) => {
            const channels: string[] = res?.dispatch?.dispatchedChannels || [];
            toast.success(
                channels.length > 0
                    ? `Created task "${vars.title}" & dispatched to ${channels.join(", ")}`
                    : `Created task "${vars.title}" in Application Hub`
            );
            refetchProjects();
        },
        onError: (err: any) => {
            toast.error(err?.message || "Failed to create remediation task");
        },
    });

    // Auto-select first project if none selected
    useEffect(() => {
        if (!selectedProjectId && projects.length > 0) {
            setSelectedProjectId(String(projects[0].id));
        }
    }, [projects, selectedProjectId]);

    // Sync repoUrl, verificationMode (AI vs ASVS) & declared Target Level when selected project changes
    useEffect(() => {
        const proj = projects.find((p: any) => String(p.id) === selectedProjectId);
        if (proj?.repositoryUrl) {
            setRepoUrl(proj.repositoryUrl);
        }
        const tags = Array.isArray(proj?.techStack) ? proj.techStack : [];
        const isAiApp = tags.some((t: string) => /^(AI_SCOPE:TRUE|AISVS:)/i.test(String(t)));
        setVerificationMode(isAiApp ? "ai" : "asvs");

        const levelTag = tags.find((t: string) => String(t).startsWith("AISVS:") || String(t).startsWith("ASVS:"));
        const declared = levelTag ? String(levelTag).replace(/^(AISVS|ASVS):/, "").trim().toUpperCase() : "";
        if (declared === "L1" || declared === "L2" || declared === "L3") {
            setAsvsLevel(declared);
            setAsvsLevelFromApp(true);
        } else {
            const isCrit = tags.some((t: string) => String(t).toUpperCase() === "CRIT:CRITICAL" || String(t).toUpperCase() === "DATA:RESTRICTED");
            setAsvsLevel(isCrit ? "L3" : "L2");
            setAsvsLevelFromApp(false);
        }
    }, [selectedProjectId, projects]);

    const verifyMutation = trpc.devProjects.verifyGitMitigations.useMutation({
        onSuccess: (data: GitRepoVerificationReport) => {
            setReport(data);
            const verifiedOpenRisks = data.risks
                .filter((r) => r.verdict === "verified" && !["mitigated", "closed", "accepted"].includes(r.currentStatus.toLowerCase()))
                .map((r) => r.riskScenarioId);
            const verifiedControls = data.controls
                .filter((c) => c.verdict === "verified")
                .map((c) => c.controlId);
            setSelectedRiskIds(verifiedOpenRisks);
            setSelectedControlCodes(verifiedControls);
            refetchHistory();
            toast.success(
                `Scanned ${data.owner}/${data.repo}@${data.commitSha.slice(0, 7)}: ${data.summary.controlsVerified}/${data.summary.controlsInScope} in-scope controls & ${data.summary.risksVerified} risks verified`
            );
        },
        onError: (err: any) => {
            toast.error(err?.message || "Failed to scan Git repository");
        },
    });

    const applyMutation = trpc.devProjects.applyGitVerification.useMutation({
        onSuccess: (res: any) => {
            toast.success(
                `Applied Git verification (${res.evidenceCode}): ${res.mitigatedRisksCount} risks mitigated · ${res.implementedControlsCount} controls implemented`
            );
            refetchProjects();
            if (report) {
                setReport({
                    ...report,
                    risks: report.risks.map((r) =>
                        selectedRiskIds.includes(r.riskScenarioId) ? { ...r, currentStatus: "mitigated" } : r
                    ),
                });
                setSelectedRiskIds([]);
            }
        },
        onError: (err: any) => {
            toast.error(err?.message || "Failed to apply verified mitigations");
        },
    });

    const publishSbomMutation = trpc.devProjects.ingestProjectSbom.useMutation({
        onSuccess: (res: any) => {
            toast.success(
                `Published ${res.evidenceCode} (${res.summary.totalComponents} components${res.mitigatedSupplyChainRisks > 0 ? ` · ${res.mitigatedSupplyChainRisks} supply-chain risks mitigated` : ""})`
            );
            refetchProjects();
        },
        onError: (err: any) => {
            toast.error(err?.message || "Failed to publish SBOM evidence");
        },
    });

    const handleDownloadSbom = () => {
        if (!report?.sbom) return;
        const blob = new Blob([JSON.stringify(report.sbom.cyclonedxJson, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${report.repo}-${report.commitSha.slice(0, 8)}-cyclonedx-1.5.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleDownloadAuditorReport = () => {
        if (!report) return;
        const selectedProj = projects.find((p: any) => String(p.id) === selectedProjectId);
        const lines: string[] = [
            `# Git Code & Mitigation Verification Report`,
            ``,
            `- **Application:** ${selectedProj?.name || `App #${selectedProjectId}`}`,
            `- **Repository:** ${report.repoUrl}`,
            `- **Branch / Commit:** \`${report.branch}\` @ \`${report.commitSha}\``,
            `- **Verification Standard:** ${report.verificationMode === "ai" ? `OWASP AISVS / MAESTRO (${report.asvsLevel})` : `OWASP ASVS 5.0.0 (${report.asvsLevel})`}`,
            `- **Scanned At:** ${report.scannedAt}`,
            `- **Files Inspected:** ${report.inspectedFilesCount} high-signal files across ${report.scannedTreeCount} repository blobs`,
            ``,
            `## Executive Summary`,
            `- **In-Scope Controls Verified:** ${report.summary.controlsVerified} / ${report.summary.controlsInScope} (${report.summary.controlsNotApplicable} N/A excluded)`,
            `- **Required Control Gaps:** ${report.summary.controlsNotFound + report.summary.controlsPartial}`,
            `- **Threat Model Risks Mitigated in Code:** ${report.summary.risksVerified} / ${report.risks.length}`,
            `- **SBOM Components:** ${report.sbom?.summary.totalComponents ?? 0} (${report.sbom?.summary.criticalOrHighVulnCount ?? 0} Critical/High CVEs via OSV.dev)`,
            ``,
            `## Verified In-Scope Controls`,
            ...report.controls
                .filter((c) => c.inScope && c.verdict === "verified")
                .map((c) => {
                    const links = (c.evidenceLocations || [])
                        .map((loc) => `[${loc.path}${loc.line ? `#L${loc.line}` : ""}](https://github.com/${report.owner}/${report.repo}/blob/${report.commitSha}/${loc.path}${loc.line ? `#L${loc.line}` : ""})`)
                        .join(", ");
                    return `- **${c.controlId}** (${c.title}) — ${c.requirementReasons.join(", ")} · Proof: ${links}`;
                }),
            ``,
            `## Required Control Gaps`,
            ...report.controls
                .filter((c) => c.inScope && c.verdict !== "verified")
                .map((c) => `- **${c.controlId}** (${c.title}) — ${c.requirementReasons.join(", ")}: ${c.summary}`),
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `git-verification-${report.repo}-${report.commitSha.slice(0, 8)}.md`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleCreateGapTask = (
        key: string,
        title: string,
        description: string,
        controlId?: string,
        priority: "high" | "medium" = "high"
    ) => {
        if (!clientId || !selectedProjectId) return;
        createTaskMutation.mutate(
            {
                clientId,
                devProjectId: Number(selectedProjectId),
                title,
                description,
                priority,
                controlId,
                repoUrl: report?.repoUrl || repoUrl.trim() || undefined,
                githubToken: githubToken.trim() || undefined,
                createGithubIssue: true,
            },
            {
                onSuccess: (res: any) => {
                    setCreatedTaskMeta((prev) => ({
                        ...prev,
                        [key]: {
                            githubIssueUrl: res?.dispatch?.githubIssueUrl,
                            githubIssueNumber: res?.dispatch?.githubIssueNumber,
                            githubNewIssuePrefillUrl: res?.dispatch?.githubNewIssuePrefillUrl,
                            channels: res?.dispatch?.dispatchedChannels || [],
                        },
                    }));
                },
            }
        );
    };

    const ciWorkflowYaml = useMemo(() => {
        const selectedProj = projects.find((p: any) => String(p.id) === selectedProjectId);
        const appName = selectedProj?.name || `app-${selectedProjectId || "1"}`;
        return `name: GRCompliance Continuous Verification (${appName})

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  sbom-and-security-verify:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Generate CycloneDX 1.5 SBOM
        uses: CycloneDX/gh-node-module-generatebom@v1
        with:
          output: ./sbom-cyclonedx.json

      - name: Scan SBOM & dependencies with OSV-Scanner
        uses: google/osv-scanner-action/osv-scanner-action@v1
        continue-on-error: true
        with:
          scan-args: |-
            --sbom=./sbom-cyclonedx.json

      - name: Upload CycloneDX SBOM Artifact for GRCompliance
        uses: actions/upload-artifact@v4
        with:
          name: sbom-app-${selectedProjectId || "1"}-\${{ github.sha }}
          path: ./sbom-cyclonedx.json
`;
    }, [projects, selectedProjectId]);

    const handleScan = (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId || !selectedProjectId) {
            toast.error("Select an application first");
            return;
        }
        if (!repoUrl.trim()) {
            toast.error("Enter a GitHub repository URL (e.g. https://github.com/org/repo)");
            return;
        }
        verifyMutation.mutate({
            clientId,
            devProjectId: Number(selectedProjectId),
            repoUrl: repoUrl.trim(),
            branch: branch.trim() || undefined,
            githubToken: githubToken.trim() || undefined,
            asvsLevel,
            verificationMode,
        });
    };

    const handleApply = () => {
        if (!report || !clientId || !selectedProjectId) return;
        applyMutation.mutate({
            clientId,
            devProjectId: Number(selectedProjectId),
            repoUrl: report.repoUrl,
            commitSha: report.commitSha,
            branch: report.branch,
            approvedRiskIds: selectedRiskIds,
            approvedControlCodes: selectedControlCodes,
            evidenceSummary: `Target OWASP ASVS 5.0.0 ${asvsLevel} · Inspected ${report.inspectedFilesCount} high-signal files across ${report.scannedTreeCount} repo blobs.`,
        });
    };

    const verdictBadge = (verdict: "verified" | "partial" | "not_found" | "not_applicable") => {
        if (verdict === "verified") {
            return (
                <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 gap-1 text-[11px]">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified in Code
                </Badge>
            );
        }
        if (verdict === "partial") {
            return (
                <Badge className="bg-amber-100 text-amber-800 border border-amber-200 gap-1 text-[11px]">
                    <AlertTriangle className="h-3 w-3" />
                    Partial Signal
                </Badge>
            );
        }
        if (verdict === "not_applicable") {
            return (
                <Badge className="bg-slate-100 text-slate-500 border border-slate-200 gap-1 text-[11px]">
                    Not Applicable (N/A)
                </Badge>
            );
        }
        return (
            <Badge className="bg-rose-50 text-rose-700 border border-rose-200 gap-1 text-[11px]">
                <XCircle className="h-3 w-3" />
                Required Gap
            </Badge>
        );
    };

    return (
        <DashboardLayout>
            <div className="mx-auto max-w-[1440px] space-y-6 p-6 md:p-8">
                <Breadcrumb
                    items={[
                        { label: "Audits & Assurance", href: `/clients/${clientId}/audit-hub` },
                        { label: "Git Code Verification" },
                    ]}
                />

                {/* Executive Header */}
                <div className="flex flex-col gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/50 via-white to-emerald-50/30 p-6 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 border border-indigo-200">
                                <Github className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                                        Git Code &amp; Mitigation Verification
                                    </h1>
                                    <Badge className="bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">
                                        PRO · Audits &amp; Assurance
                                    </Badge>
                                </div>
                                <p className="text-sm text-slate-600 mt-0.5">
                                    Analyze an application&apos;s live GitHub repository to verify OWASP ASVS 5.0.0, SCVS, OpenSSF, and AI guardrails — then mark mitigated risks off with commit-pinned audit evidence.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Link href={`/clients/${clientId}/assurance/asvs5`}>
                                <Button variant="outline" size="sm" className="gap-1.5 bg-white">
                                    <ShieldCheck className="h-4 w-4 text-indigo-600" />
                                    OWASP ASVS 5.0.0
                                </Button>
                            </Link>
                            <Link href={`/clients/${clientId}/evidence`}>
                                <Button variant="outline" size="sm" className="gap-1.5 bg-white">
                                    Evidence Repository
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            </Link>
                            <PageGuide
                                title="Git Code Verification Guide"
                                description="Audit-grade static verification linking Git commits directly to Risk Register mitigations and ASVS 5.0.0 controls."
                                rationale="Auditors require objective proof that threat model mitigations were actually implemented in code before risks are closed. Scanning the live Git commit pins exact file paths and commit SHAs into your Evidence Repository."
                                howToUse={[
                                    {
                                        step: "Select Application & GitHub Repository",
                                        description: "Choose a Threat Modeling application and enter its GitHub repo URL (plus an optional PAT for private repos).",
                                    },
                                    {
                                        step: "Scan Live Repository",
                                        description: "GRCompliance inspects the repo file tree and high-signal security/config files against 50+ level-scoped OWASP ASVS 5.0.0 (V1–V17), SCVS, OpenSSF, and AI static checks, while separating controls that require runtime/manual review.",
                                    },
                                    {
                                        step: "Review & Apply Verified Mitigations",
                                        description: "Review matched file proofs, adjust checkboxes, and click Apply to mark Risks as mitigated, update Controls, and publish a GIT-VERIFY-* Evidence artifact.",
                                    },
                                ]}
                            />
                        </div>
                    </div>
                </div>

                {/* Repository Scan Form */}
                <Card className="border-slate-200 bg-white shadow-xs">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">Target Application &amp; Repository</CardTitle>
                        <CardDescription>
                            Read-only GitHub API inspection. Public repositories work without a token; add a Personal Access Token (<code>repo</code> read scope) for private repositories.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleScan} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                            <div className="md:col-span-4 space-y-1.5 min-w-0">
                                <Label htmlFor="git-verify-app" className="text-xs font-semibold text-slate-700">Application Scope</Label>
                                <select
                                    id="git-verify-app"
                                    value={selectedProjectId}
                                    onChange={(e) => setSelectedProjectId(e.target.value)}
                                    className="block h-10 w-full truncate whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#1C4D8D] focus:ring-2 focus:ring-[#1C4D8D]/15"
                                >
                                    {projects.length === 0 && <option value="">No applications registered</option>}
                                    {projects.map((p: any) => (
                                        <option key={p.id} value={String(p.id)}>
                                            {p.name} ({p.openRiskCount || 0} open risks)
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="md:col-span-3 space-y-1.5 min-w-0">
                                <Label htmlFor="git-verify-asvs-level" className="text-xs font-semibold text-slate-700 flex items-center justify-between gap-1">
                                    <span className="flex items-center gap-1 truncate">
                                        {verificationMode === "ai" && <Bot className="h-3 w-3 text-purple-600 shrink-0" />}
                                        {verificationMode === "ai" ? "OWASP AISVS Level" : "ASVS 5.0.0 Level"}
                                    </span>
                                    <span className={`text-[10px] font-medium shrink-0 ${verificationMode === "ai" ? "text-purple-600" : "text-indigo-600"}`}>
                                        {asvsLevelFromApp ? "From app" : "Inferred"}
                                    </span>
                                </Label>
                                <select
                                    id="git-verify-asvs-level"
                                    value={asvsLevel}
                                    onChange={(e) => {
                                        setAsvsLevel(e.target.value as "L1" | "L2" | "L3");
                                        setAsvsLevelFromApp(false);
                                    }}
                                    className="block h-10 w-full truncate whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#1C4D8D] focus:ring-2 focus:ring-[#1C4D8D]/15"
                                >
                                    {verificationMode === "ai" ? (
                                        <>
                                            <option value="L1">AISVS L1 · Baseline AI</option>
                                            <option value="L2">AISVS L2 · Production Agent</option>
                                            <option value="L3">AISVS L3 · High-Risk AI</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value="L1">L1 · Baseline (70)</option>
                                            <option value="L2">L2 · Standard (253)</option>
                                            <option value="L3">L3 · High-Assurance (345)</option>
                                        </>
                                    )}
                                </select>
                            </div>
                            <div className="md:col-span-5 space-y-1.5 min-w-0">
                                <Label htmlFor="git-verify-url" className="text-xs font-semibold text-slate-700">GitHub Repository URL *</Label>
                                <Input
                                    id="git-verify-url"
                                    value={repoUrl}
                                    onChange={(e) => setRepoUrl(e.target.value)}
                                    placeholder="https://github.com/Sectutor/GRCompliance-Core"
                                    className="h-10 rounded-lg"
                                />
                            </div>
                            <div className="md:col-span-4 space-y-1.5 min-w-0">
                                <Label htmlFor="git-verify-branch" className="text-xs font-semibold text-slate-700">Branch (Optional)</Label>
                                <Input
                                    id="git-verify-branch"
                                    value={branch}
                                    onChange={(e) => setBranch(e.target.value)}
                                    placeholder="default (main)"
                                    className="h-10 rounded-lg"
                                />
                            </div>
                            <div className="md:col-span-5 space-y-1.5 min-w-0">
                                <Label htmlFor="git-verify-pat" className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                                    <Lock className="h-3 w-3 text-slate-400" />
                                    GitHub PAT (Private Repos &amp; Direct Issue Creation)
                                </Label>
                                <Input
                                    id="git-verify-pat"
                                    type="password"
                                    value={githubToken}
                                    onChange={(e) => setGithubToken(e.target.value)}
                                    placeholder="ghp_... (optional)"
                                    className="h-10 rounded-lg"
                                />
                            </div>
                            <div className="md:col-span-3">
                                <Button
                                    id="git-verify-scan-btn"
                                    type="submit"
                                    disabled={verifyMutation.isPending || !selectedProjectId}
                                    className="w-full h-10 rounded-lg bg-[#1C4D8D] hover:bg-[#163d70] text-white gap-2 font-semibold"
                                >
                                    {verifyMutation.isPending ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Play className="h-3.5 w-3.5" />
                                    )}
                                    {verifyMutation.isPending ? "Scanning..." : "Scan Repository"}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* Verification Report */}
                {report && (
                    <div className="space-y-5">
                        {/* Commit & Action Banner */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                    <Github className="h-4 w-4 text-slate-700" />
                                    {report.owner}/{report.repo}
                                </span>
                                <Badge variant="outline" className="bg-white font-mono text-[11px] gap-1">
                                    <GitBranch className="h-3 w-3" />
                                    {report.branch}
                                </Badge>
                                <Badge variant="outline" className="bg-white font-mono text-[11px] gap-1">
                                    <GitCommit className="h-3 w-3" />
                                    {report.commitSha.slice(0, 8)}
                                </Badge>
                                <span className="text-slate-600">
                                    Inspected <strong>{report.inspectedFilesCount}</strong> security/config files across{" "}
                                    <strong>{report.scannedTreeCount}</strong> repo files
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={handleDownloadAuditorReport}
                                    className="bg-white gap-1.5"
                                >
                                    <FileText className="h-3.5 w-3.5 text-slate-600" />
                                    Auditor Report (.md)
                                </Button>
                                <Button
                                    id="git-verify-apply-btn"
                                    type="button"
                                    size="sm"
                                    disabled={applyMutation.isPending || (selectedRiskIds.length === 0 && selectedControlCodes.length === 0)}
                                    onClick={handleApply}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                                >
                                    {applyMutation.isPending ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Sparkles className="h-3.5 w-3.5" />
                                    )}
                                    Apply {selectedRiskIds.length} Risk{selectedRiskIds.length === 1 ? "" : "s"} &amp; {selectedControlCodes.length} Control{selectedControlCodes.length === 1 ? "" : "s"} + Publish Evidence
                                </Button>
                            </div>
                        </div>

                        {/* Commit-to-Commit Drift Banner */}
                        {report.drift && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-2 text-xs text-sky-950">
                                <div className="flex flex-wrap items-center gap-2">
                                    <TrendingUp className="h-4 w-4 text-sky-700" />
                                    <span className="font-semibold">
                                        Drift vs. previous scan (<code>{report.drift.previousCommitSha.slice(0, 8)}</code>):
                                    </span>
                                    <Badge variant="outline" className="bg-white text-[11px]">
                                        Controls Verified: {report.drift.deltaControlsVerified >= 0 ? `+${report.drift.deltaControlsVerified}` : report.drift.deltaControlsVerified}
                                    </Badge>
                                    <Badge variant="outline" className="bg-white text-[11px]">
                                        Required Gaps: {report.drift.deltaControlsGaps >= 0 ? `+${report.drift.deltaControlsGaps}` : report.drift.deltaControlsGaps}
                                    </Badge>
                                    <Badge variant="outline" className="bg-white text-[11px]">
                                        Risks Mitigated: {report.drift.deltaRisksVerified >= 0 ? `+${report.drift.deltaRisksVerified}` : report.drift.deltaRisksVerified}
                                    </Badge>
                                    <Badge variant="outline" className="bg-white text-[11px]">
                                        Critical/High CVEs: {report.drift.deltaCriticalHighCves >= 0 ? `+${report.drift.deltaCriticalHighCves}` : report.drift.deltaCriticalHighCves}
                                    </Badge>
                                </div>
                            </div>
                        )}

                        {/* KPI Summary */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <Card className="border-emerald-200 bg-white">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium text-slate-500">In-Scope Controls Verified</div>
                                    <div className="text-2xl font-bold text-emerald-700 mt-0.5">
                                        {report.summary.controlsVerified} / {report.summary.controlsInScope}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                        {report.summary.controlsNotApplicable} N/A excluded
                                    </div>
                                </CardContent>
                            </Card>
                            <Card className="border-indigo-200 bg-white">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium text-slate-500">Risks Mitigated in Code</div>
                                    <div className="text-2xl font-bold text-indigo-700 mt-0.5">
                                        {report.summary.risksVerified} / {report.risks.length}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                        {report.summary.controlsRequiredByRisks} risk-driven controls
                                    </div>
                                </CardContent>
                            </Card>
                            <Card className="border-amber-200 bg-white">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium text-slate-500">Required Control Gaps</div>
                                    <div className="text-2xl font-bold text-amber-700 mt-0.5">
                                        {report.summary.controlsNotFound + report.summary.controlsPartial}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                        {report.summary.risksNotFound + report.summary.risksPartial} unverified risks
                                    </div>
                                </CardContent>
                            </Card>
                            <Card className="border-slate-200 bg-white">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium text-slate-500">Evidence Artifact Code</div>
                                    <div className="text-lg font-mono font-bold text-slate-900 mt-1">
                                        GIT-VERIFY-{selectedProjectId}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* OWASP ASVS 5.0.0 Level Coverage Breakdown (Risk & Scope-Driven) */}
                        {report.asvsCoverage && (
                            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <ShieldCheck className="h-4 w-4 text-indigo-700" />
                                        <span className="text-sm font-bold text-indigo-950">
                                            Risk- &amp; Scope-Driven ASVS 5.0.0 {report.asvsCoverage.targetLevel} Coverage ({report.asvsCoverage.totalStandardControls} Standard Controls)
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-600">
                                        <strong>{report.asvsCoverage.inScopeStaticChecks}</strong> static ASVS controls are <strong>in scope</strong> for this application&apos;s risks, mappings &amp; architecture
                                        {" "}(<strong className="text-emerald-700">{report.asvsCoverage.verifiedInCode} verified</strong>,{" "}
                                        <strong className="text-rose-700">{report.asvsCoverage.needsWorkInCode} required gaps</strong>), while{" "}
                                        <strong>{report.asvsCoverage.notApplicableChecks}</strong> conditional controls are <strong>Not Applicable (N/A)</strong>.
                                        The remaining <strong>{report.asvsCoverage.manualOrRuntimeReview}</strong> {report.asvsCoverage.targetLevel} controls are runtime/process requirements verified in the ASVS 5.0.0 workspace.
                                    </p>
                                </div>
                                <Link href={`/clients/${clientId}/assurance/asvs5?level=${encodeURIComponent(report.asvsCoverage.targetLevel)}`}>
                                    <Button variant="outline" size="sm" className="shrink-0 gap-1.5 bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100">
                                        Review All {report.asvsCoverage.totalStandardControls} {report.asvsCoverage.targetLevel} Controls
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Button>
                                </Link>
                            </div>
                        )}

                        <Tabs defaultValue="controls" className="w-full">
                            <TabsList className="flex-wrap h-auto">
                                <TabsTrigger value="controls">
                                    Required In-Scope Controls ({report.summary.controlsInScope})
                                </TabsTrigger>
                                <TabsTrigger value="risks">
                                    Threat Model Risks ({report.risks.length})
                                </TabsTrigger>
                                <TabsTrigger value="sbom">
                                    SBOM · CycloneDX 1.5 ({report.sbom?.summary.totalComponents ?? 0})
                                </TabsTrigger>
                                <TabsTrigger value="history" className="gap-1">
                                    <History className="h-3.5 w-3.5" />
                                    Scan History ({(report.scanHistory || savedHistory).length})
                                </TabsTrigger>
                                <TabsTrigger value="cicd" className="gap-1">
                                    <Terminal className="h-3.5 w-3.5" />
                                    GitHub Actions CI/CD
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="controls" className="mt-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {(["in_scope", "risk_driven", "verified", "not_found", "not_applicable"] as const).map((status) => (
                                            <Button
                                                key={status}
                                                type="button"
                                                size="sm"
                                                variant={controlVerdictFilter === status ? "default" : "outline"}
                                                onClick={() => setControlVerdictFilter(status)}
                                                className={`h-7 text-xs ${controlVerdictFilter === status ? "bg-[#1C4D8D] text-white" : "bg-white"}`}
                                            >
                                                {status === "in_scope"
                                                    ? `In-Scope (${report.summary.controlsInScope})`
                                                    : status === "risk_driven"
                                                      ? `Risk-Driven (${report.summary.controlsRequiredByRisks})`
                                                      : status === "verified"
                                                        ? `Verified (${report.summary.controlsVerified})`
                                                        : status === "not_found"
                                                          ? `Required Gaps (${report.summary.controlsNotFound + report.summary.controlsPartial})`
                                                          : `Not Applicable (${report.summary.controlsNotApplicable})`}
                                            </Button>
                                        ))}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Label htmlFor="git-chapter-filter" className="text-xs text-slate-600">Chapter:</Label>
                                        <select
                                            id="git-chapter-filter"
                                            value={controlChapterFilter}
                                            onChange={(e) => setControlChapterFilter(e.target.value)}
                                            className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs"
                                        >
                                            <option value="all">All Chapters</option>
                                            {Array.from(new Set(report.controls.map((c) => c.chapter))).map((ch) => (
                                                <option key={ch} value={ch}>{ch}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                {report.controls
                                    .filter((ctrl) => {
                                        if (controlVerdictFilter === "in_scope" && !ctrl.inScope) return false;
                                        if (controlVerdictFilter === "risk_driven" && ctrl.requirementSource !== "risk_assessment") return false;
                                        if (controlVerdictFilter === "verified" && (!ctrl.inScope || ctrl.verdict !== "verified")) return false;
                                        if (controlVerdictFilter === "not_found" && (!ctrl.inScope || ctrl.verdict === "verified")) return false;
                                        if (controlVerdictFilter === "not_applicable" && ctrl.inScope) return false;
                                        if (controlChapterFilter !== "all" && ctrl.chapter !== controlChapterFilter) return false;
                                        return true;
                                    })
                                    .map((ctrl) => {
                                    const checked = selectedControlCodes.includes(ctrl.controlId);
                                    return (
                                        <div
                                            key={ctrl.controlId}
                                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
                                                ctrl.inScope ? "border-slate-200 bg-white" : "border-slate-200/70 bg-slate-50/70 opacity-85"
                                            }`}
                                        >
                                            <div className="flex items-start gap-3 min-w-0">
                                                {ctrl.inScope ? (
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() =>
                                                            setSelectedControlCodes((prev) =>
                                                                prev.includes(ctrl.controlId)
                                                                    ? prev.filter((x) => x !== ctrl.controlId)
                                                                    : [...prev, ctrl.controlId]
                                                            )
                                                        }
                                                        className="mt-1 h-4 w-4 rounded border-slate-300"
                                                    />
                                                ) : (
                                                    <div className="mt-1 h-4 w-4 shrink-0" />
                                                )}
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Badge variant="outline" className="font-mono text-[11px] bg-slate-50">
                                                            {ctrl.controlId}
                                                        </Badge>
                                                        {ctrl.asvsLevel && (
                                                            <Badge variant="outline" className="text-[10px] font-semibold bg-purple-50 text-purple-800 border-purple-200">
                                                                {ctrl.asvsLevel}
                                                            </Badge>
                                                        )}
                                                        <span className="text-sm font-semibold text-slate-900">{ctrl.title}</span>
                                                        <Badge variant="outline" className="text-[10px] text-indigo-700 border-indigo-200 bg-indigo-50/50">
                                                            {ctrl.framework}
                                                        </Badge>
                                                        {ctrl.requirementReasons?.slice(0, 2).map((reason) => (
                                                            <Badge
                                                                key={reason}
                                                                variant="outline"
                                                                className={`text-[10px] ${
                                                                    ctrl.requirementSource === "risk_assessment"
                                                                        ? "bg-amber-50 text-amber-800 border-amber-200"
                                                                        : ctrl.requirementSource === "mapped_control"
                                                                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                                          : "bg-slate-50 text-slate-600 border-slate-200"
                                                                }`}
                                                            >
                                                                {reason}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                    <p className="text-xs text-slate-600">{ctrl.summary}</p>
                                                    {ctrl.linkedRiskTitles && ctrl.linkedRiskTitles.length > 0 && (
                                                        <p className="text-[11px] text-amber-800">
                                                            Driven by risks: {ctrl.linkedRiskTitles.join(" · ")}
                                                        </p>
                                                    )}
                                                    {(ctrl.evidenceLocations?.length || ctrl.evidenceFiles.length) > 0 && (
                                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                            {(ctrl.evidenceLocations?.length
                                                                ? ctrl.evidenceLocations
                                                                : ctrl.evidenceFiles.map((path) => ({ path, line: undefined }))
                                                            ).map((loc) => (
                                                                <a
                                                                    key={`${loc.path}:${loc.line ?? ""}`}
                                                                    href={`https://github.com/${report.owner}/${report.repo}/blob/${report.commitSha}/${loc.path}${loc.line ? `#L${loc.line}` : ""}`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1 rounded bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 px-2 py-0.5 font-mono text-[10px] text-slate-700 transition-colors"
                                                                    title={`Open ${loc.path}${loc.line ? ` at line ${loc.line}` : ""} on GitHub`}
                                                                >
                                                                    <FileCode2 className="h-3 w-3 text-slate-500" />
                                                                    {loc.path}
                                                                    {loc.line ? <span className="text-indigo-600 font-semibold">:L{loc.line}</span> : null}
                                                                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                                                                </a>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="shrink-0 flex flex-wrap items-center gap-2">
                                                {ctrl.inScope && ctrl.verdict !== "verified" && (() => {
                                                    const taskKey = `ctrl-${ctrl.controlId}`;
                                                    const meta = createdTaskMeta[taskKey];
                                                    return (
                                                        <>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={Boolean(meta) || createTaskMutation.isPending}
                                                                onClick={() =>
                                                                    handleCreateGapTask(
                                                                        taskKey,
                                                                        `Implement ${ctrl.controlId}: ${ctrl.title}`,
                                                                        `Required by ${ctrl.requirementReasons.join(", ")}. Not detected in ${report.owner}/${report.repo}@${report.commitSha.slice(0, 8)}.`,
                                                                        ctrl.controlId
                                                                    )
                                                                }
                                                                className="h-7 text-[11px] gap-1 bg-white"
                                                            >
                                                                <ListPlus className="h-3 w-3" />
                                                                {meta ? "Task Created" : "Create Task"}
                                                            </Button>
                                                            {meta?.githubIssueUrl ? (
                                                                <a
                                                                    href={meta.githubIssueUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                                                                >
                                                                    <Github className="h-3 w-3" />
                                                                    Issue #{meta.githubIssueNumber ?? ""}
                                                                    <ExternalLink className="h-2.5 w-2.5" />
                                                                </a>
                                                            ) : meta?.githubNewIssuePrefillUrl ? (
                                                                <a
                                                                    href={meta.githubNewIssuePrefillUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                                                                >
                                                                    <Github className="h-3 w-3" />
                                                                    Open GitHub Issue
                                                                    <ExternalLink className="h-2.5 w-2.5" />
                                                                </a>
                                                            ) : null}
                                                        </>
                                                    );
                                                })()}
                                                {verdictBadge(ctrl.verdict)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </TabsContent>

                            <TabsContent value="risks" className="mt-4 space-y-2.5">
                                {report.risks.length === 0 ? (
                                    <Card className="border-dashed">
                                        <CardContent className="p-8 text-center text-sm text-slate-500">
                                            No committed Threat Model risks found for this application yet. Commit risks from a Threat Model first, then re-scan to auto-verify mitigations.
                                        </CardContent>
                                    </Card>
                                ) : (
                                    report.risks.map((risk) => {
                                        const checked = selectedRiskIds.includes(risk.riskScenarioId);
                                        const alreadyClosed = ["mitigated", "closed", "accepted"].includes(risk.currentStatus.toLowerCase());
                                        return (
                                            <div
                                                key={risk.riskScenarioId}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                                            >
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <input
                                                        type="checkbox"
                                                        disabled={alreadyClosed}
                                                        checked={checked}
                                                        onChange={() =>
                                                            setSelectedRiskIds((prev) =>
                                                                prev.includes(risk.riskScenarioId)
                                                                    ? prev.filter((x) => x !== risk.riskScenarioId)
                                                                    : [...prev, risk.riskScenarioId]
                                                            )
                                                        }
                                                        className="mt-1 h-4 w-4 rounded border-slate-300"
                                                    />
                                                    <div className="min-w-0 space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-sm font-semibold text-slate-900">{risk.title}</span>
                                                            <Badge variant="outline" className="text-[10px]">
                                                                {risk.inherentRisk}
                                                            </Badge>
                                                            <Badge variant={alreadyClosed ? "default" : "secondary"} className="text-[10px]">
                                                                Status: {risk.currentStatus}
                                                            </Badge>
                                                        </div>
                                                        <p className="text-xs text-slate-600">{risk.rationale}</p>
                                                        {risk.evidenceFiles.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                                {risk.evidenceFiles.map((f) => (
                                                                    <a
                                                                        key={f}
                                                                        href={`https://github.com/${report.owner}/${report.repo}/blob/${report.commitSha}/${f}`}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="inline-flex items-center gap-1 rounded bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 px-2 py-0.5 font-mono text-[10px] text-slate-700 transition-colors"
                                                                    >
                                                                        <FileCode2 className="h-3 w-3 text-slate-500" />
                                                                        {f}
                                                                        <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                                                                    </a>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="shrink-0 flex flex-wrap items-center gap-2">
                                                    {!alreadyClosed && risk.verdict !== "verified" && (() => {
                                                        const taskKey = `risk-${risk.riskScenarioId}`;
                                                        const meta = createdTaskMeta[taskKey];
                                                        return (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    disabled={Boolean(meta) || createTaskMutation.isPending}
                                                                    onClick={() =>
                                                                        handleCreateGapTask(
                                                                            taskKey,
                                                                            `Remediate Risk: ${risk.title}`,
                                                                            `Unverified in ${report.owner}/${report.repo}@${report.commitSha.slice(0, 8)}. ${risk.rationale}`,
                                                                            `RISK-${risk.riskScenarioId}`
                                                                        )
                                                                    }
                                                                    className="h-7 text-[11px] gap-1 bg-white"
                                                                >
                                                                    <ListPlus className="h-3 w-3" />
                                                                    {meta ? "Task Created" : "Create Task"}
                                                                </Button>
                                                                {meta?.githubIssueUrl ? (
                                                                    <a
                                                                        href={meta.githubIssueUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                                                                    >
                                                                        <Github className="h-3 w-3" />
                                                                        Issue #{meta.githubIssueNumber ?? ""}
                                                                        <ExternalLink className="h-2.5 w-2.5" />
                                                                    </a>
                                                                ) : meta?.githubNewIssuePrefillUrl ? (
                                                                    <a
                                                                        href={meta.githubNewIssuePrefillUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                                                                    >
                                                                        <Github className="h-3 w-3" />
                                                                        Open GitHub Issue
                                                                        <ExternalLink className="h-2.5 w-2.5" />
                                                                    </a>
                                                                ) : null}
                                                            </>
                                                        );
                                                    })()}
                                                    {verdictBadge(risk.verdict)}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </TabsContent>

                            <TabsContent value="sbom" className="mt-4 space-y-4">
                                {!report.sbom ? (
                                    <Card className="border-dashed">
                                        <CardContent className="p-8 text-center text-sm text-slate-500">
                                            No package manifests (<code>package.json</code>, <code>requirements.txt</code>, <code>go.mod</code>, <code>Cargo.toml</code>) or committed SBOM files were detected in the inspected files.
                                        </CardContent>
                                    </Card>
                                ) : (
                                    <Card className="border-slate-200 bg-white">
                                        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                            <div>
                                                <CardTitle className="flex items-center gap-2 text-base">
                                                    <Package className="h-4 w-4 text-indigo-600" />
                                                    {report.sbom.sourceKind === "committed_sbom"
                                                        ? "Committed Repository SBOM"
                                                        : "Auto-Generated CycloneDX 1.5 SBOM"}
                                                </CardTitle>
                                                <CardDescription>
                                                    Extracted <strong>{report.sbom.summary.totalComponents}</strong> components from{" "}
                                                    <code>{report.sbom.sourceManifests.join(", ")}</code> at commit <code>{report.commitSha.slice(0, 8)}</code>.
                                                </CardDescription>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                <Button type="button" size="sm" variant="outline" onClick={handleDownloadSbom} className="gap-1.5">
                                                    <Download className="h-3.5 w-3.5" />
                                                    Download CycloneDX 1.5 JSON
                                                </Button>
                                                <Button
                                                    id="git-verify-publish-sbom-btn"
                                                    type="button"
                                                    size="sm"
                                                    disabled={publishSbomMutation.isPending}
                                                    onClick={() =>
                                                        publishSbomMutation.mutate({
                                                            clientId,
                                                            devProjectId: Number(selectedProjectId),
                                                            sbomJson: JSON.stringify(report.sbom!.cyclonedxJson),
                                                            commitSha: report.commitSha,
                                                            autoMitigateSupplyChainRisks: true,
                                                            createCveRisks: sbomCreateCveRisks,
                                                        })
                                                    }
                                                    className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5" />
                                                    {publishSbomMutation.isPending ? "Publishing..." : `Publish SBOM-APP-${selectedProjectId} Evidence`}
                                                </Button>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap gap-2 text-xs">
                                                    <Badge variant="outline">Format: {report.sbom.summary.format.toUpperCase()} {report.sbom.summary.specVersion}</Badge>
                                                    <Badge variant="outline">Components: {report.sbom.summary.totalComponents}</Badge>
                                                    <Badge variant="outline">Suppliers: {report.sbom.summary.uniqueSuppliers.length}</Badge>
                                                    <Badge
                                                        variant="outline"
                                                        className={
                                                            report.sbom.summary.criticalOrHighVulnCount > 0
                                                                ? "bg-rose-50 text-rose-800 border-rose-200 font-semibold"
                                                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                        }
                                                    >
                                                        Critical/High CVEs: {report.sbom.summary.criticalOrHighVulnCount}
                                                    </Badge>
                                                    {report.sbom.osvEnriched && (
                                                        <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-200">
                                                            OSV.dev Live CVE Enriched
                                                        </Badge>
                                                    )}
                                                </div>
                                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={sbomCreateCveRisks}
                                                        onChange={(e) => setSbomCreateCveRisks(e.target.checked)}
                                                        className="rounded border-slate-300"
                                                    />
                                                    <span>Also create open Risk Register entries for Critical/High CVEs</span>
                                                </label>
                                            </div>
                                            {report.sbom.summary.vulnerabilities.length > 0 && (
                                                <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-3 space-y-2">
                                                    <div className="text-xs font-bold text-rose-900">
                                                        Live OSV.dev Vulnerabilities Detected ({report.sbom.summary.vulnerabilities.length})
                                                    </div>
                                                    <div className="max-h-48 overflow-y-auto space-y-1.5">
                                                        {report.sbom.summary.vulnerabilities.map((v) => (
                                                            <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs border border-rose-100">
                                                                <div className="min-w-0">
                                                                    <span className="font-mono font-semibold text-rose-800">{v.id}</span>
                                                                    {v.description && <span className="ml-2 text-slate-600">{v.description}</span>}
                                                                </div>
                                                                <Badge
                                                                    variant="outline"
                                                                    className={
                                                                        v.severity === "critical" || v.severity === "high"
                                                                            ? "bg-rose-100 text-rose-800 border-rose-200 text-[10px] uppercase"
                                                                            : "bg-amber-50 text-amber-800 border-amber-200 text-[10px] uppercase"
                                                                    }
                                                                >
                                                                    {v.severity}
                                                                </Badge>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                                                {report.sbom.summary.components.slice(0, 60).map((c, idx) => (
                                                    <div key={`${c.name}-${c.version}-${idx}`} className="flex items-center justify-between px-3 py-2 text-xs">
                                                        <span className="font-mono font-medium text-slate-800">{c.name}</span>
                                                        <div className="flex items-center gap-2">
                                                            <Badge variant="outline" className="font-mono text-[10px]">{c.version}</Badge>
                                                            {c.purl && <span className="hidden md:inline font-mono text-[10px] text-slate-400">{c.purl}</span>}
                                                        </div>
                                                    </div>
                                                ))}
                                                {report.sbom.summary.components.length > 60 && (
                                                    <div className="px-3 py-2 text-center text-xs text-slate-500">
                                                        + {report.sbom.summary.components.length - 60} more components (download JSON for full SBOM)
                                                    </div>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}
                            </TabsContent>

                            <TabsContent value="history" className="mt-4 space-y-3">
                                {((report.scanHistory || savedHistory) as any[]).length === 0 ? (
                                    <Card className="border-dashed">
                                        <CardContent className="p-8 text-center text-sm text-slate-500">
                                            No historical scans recorded yet for this application.
                                        </CardContent>
                                    </Card>
                                ) : (
                                    <div className="space-y-2">
                                        {(report.scanHistory || savedHistory).map((snap, idx) => (
                                            <div
                                                key={`${snap.commitSha}-${snap.scannedAt}-${idx}`}
                                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                                            >
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Badge variant="outline" className="font-mono bg-slate-50">
                                                        {snap.commitSha.slice(0, 8)}
                                                    </Badge>
                                                    <Badge variant="outline" className="font-mono">
                                                        {snap.branch}
                                                    </Badge>
                                                    <Badge variant="outline" className="bg-indigo-50 text-indigo-800 border-indigo-200">
                                                        {snap.verificationMode === "ai" ? `AISVS ${snap.asvsLevel}` : `ASVS ${snap.asvsLevel}`}
                                                    </Badge>
                                                    <span className="text-slate-500">
                                                        {new Date(snap.scannedAt).toLocaleString()}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200">
                                                        Verified: {snap.controlsVerified}/{snap.controlsInScope}
                                                    </Badge>
                                                    <Badge className="bg-amber-50 text-amber-800 border border-amber-200">
                                                        Gaps: {snap.controlsGaps}
                                                    </Badge>
                                                    <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200">
                                                        Risks: {snap.risksVerified}/{snap.totalRisks}
                                                    </Badge>
                                                    <Badge
                                                        className={
                                                            snap.criticalHighCves > 0
                                                                ? "bg-rose-50 text-rose-800 border border-rose-200"
                                                                : "bg-slate-50 text-slate-700 border border-slate-200"
                                                        }
                                                    >
                                                        CVEs: {snap.criticalHighCves}
                                                    </Badge>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </TabsContent>

                            <TabsContent value="cicd" className="mt-4">
                                <Card className="border-slate-200 bg-white">
                                    <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <CardTitle className="text-base flex items-center gap-2">
                                                <Terminal className="h-4 w-4 text-indigo-600" />
                                                Continuous Verification via GitHub Actions
                                            </CardTitle>
                                            <CardDescription>
                                                Save as <code>.github/workflows/grcompliance-verify.yml</code> to automatically generate CycloneDX 1.5 SBOMs and run OSV vulnerability checks on every push or PR.
                                            </CardDescription>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="gap-1.5"
                                            onClick={() => {
                                                navigator.clipboard?.writeText(ciWorkflowYaml);
                                                toast.success("Copied GitHub Actions workflow YAML to clipboard");
                                            }}
                                        >
                                            <Copy className="h-3.5 w-3.5" />
                                            Copy Workflow YAML
                                        </Button>
                                    </CardHeader>
                                    <CardContent>
                                        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs font-mono text-slate-100 leading-relaxed">
                                            {ciWorkflowYaml}
                                        </pre>
                                    </CardContent>
                                </Card>
                            </TabsContent>
                        </Tabs>
                    </div>
                )}
            </div>
        </DashboardLayout>
    );
}
