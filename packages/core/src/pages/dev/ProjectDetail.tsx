import { ui } from "@/i18n/ui";

import { toast } from "sonner";
import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { THREAT_METHODOLOGY_CATALOG } from "@/lib/threatMethodologies";
import { useClientContext } from "@/contexts/ClientContext";
import { useLocation, useParams, Link } from "wouter";
import { Button } from "@complianceos/ui/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { AlertTriangle, ArrowLeft, ArrowRight, Bot, Building2, CheckCircle2, ExternalLink, FileCheck2, FileCode2, FileText, FolderKanban, Github, Layers, Link2, ListChecks, ListTodo, Package, Pencil, Plus, Rocket, Server, Shield, ShieldAlert, Sparkles, Trash2, Upload } from "lucide-react";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@complianceos/ui/ui/dialog";
import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { PageGuide } from "@/components/PageGuide";
import { ThreatModelWizard } from "../../components/threat-modeling/ThreatModelWizard";
import { RiskTreatmentDialog } from "../../components/risk/RiskTreatmentDialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@complianceos/ui/ui/table";
import { TreatmentEditDialog } from "../../components/risk/TreatmentEditDialog";
import { RiskEditDialog } from "../../components/risk/RiskEditDialog";

import { format } from "date-fns";

export const ProjectDetail = () => {
    const { selectedClientId } = useClientContext();
    const params = useParams();
    const [location, setLocation] = useLocation();

    // Prioritize URL parameter for consistency, fallback to context
    const clientId = params.clientId ? parseInt(params.clientId) : selectedClientId;
    const projectId = parseInt(params.projectId || "0");

    const { data: project, isLoading, error, refetch: refetchProject } = trpc.devProjects.get.useQuery(
        { id: projectId, clientId: clientId! },
        { enabled: !!clientId && !!projectId, retry: false }
    );

    // Fallback: Check if this is a Generic Project and redirect if so
    const { data: genericProject } = trpc.projects.get.useQuery(
        { id: projectId, clientId: clientId! },
        { enabled: !!clientId && !!projectId && !isLoading && (!!error || !project), retry: false }
    );

    React.useEffect(() => {
        if (genericProject) {
            setLocation(`/clients/${clientId}/projects/${projectId}`);
        }
    }, [genericProject, clientId, projectId, setLocation]);

    const [activeTab, setActiveTab] = useState("threat-models");

    // Fetch Risks & Treatments
    const { data: risks, refetch: refetchRisks } = trpc.devProjects.getRisks.useQuery(
        { clientId: clientId!, devProjectId: projectId },
        { enabled: !!clientId && !!projectId }
    );

    const { data: treatments, refetch: refetchTreatments } = trpc.devProjects.getTreatments.useQuery(
        { clientId: clientId!, devProjectId: projectId },
        { enabled: !!clientId && !!projectId }
    );

    // Fetch OWASP Intelligence based on tech stack
    const { data: owaspIntelligence } = trpc.advisor.getOwaspIntelligence.useQuery(
        { tags: project?.techStack || [], limit: 20 },
        { enabled: !!project?.techStack && project.techStack.length > 0 }
    );

    const { data: complianceMappings, refetch: refetchMappings } = trpc.devProjects.getComplianceMappings.useQuery(
        { devProjectId: projectId },
        { enabled: !!projectId }
    );

    const mapRequirementMutation = trpc.devProjects.mapRequirement.useMutation();
    const createTaskMutation = trpc.devProjects.createTask.useMutation();
    const updateTaskStatusMutation = trpc.devProjects.updateTaskStatus.useMutation();
    const linkControlMutation = trpc.devProjects.linkControl.useMutation();
    const createThreatModelMutation = trpc.threatModels.create.useMutation();
    const generateDfdFromSpecMutation = trpc.threatModels.generateDfdFromSpec.useMutation();
    const bulkUpdateRiskStatusMutation = trpc.devProjects.bulkUpdateRiskStatus.useMutation();
    const completeLaunchSignOffMutation = trpc.devProjects.completeLaunchSignOff.useMutation();
    const ingestProjectSbomMutation = trpc.devProjects.ingestProjectSbom.useMutation();

    const { data: ecosystem, refetch: refetchEcosystem } = trpc.devProjects.getCrossModuleContext.useQuery(
        { clientId: clientId || 0, devProjectId: projectId },
        { enabled: !!clientId && !!projectId }
    );

    const [newTaskTitle, setNewTaskTitle] = useState("");
    const [newTaskPriority, setNewTaskPriority] = useState<"low" | "medium" | "high" | "critical">("medium");
    const [specExpanded, setSpecExpanded] = useState(false);
    const [quickMethodology, setQuickMethodology] = useState<string>("STRIDE");
    const [selectedRiskIds, setSelectedRiskIds] = useState<number[]>([]);
    const [launchDialogOpen, setLaunchDialogOpen] = useState(false);
    const [launchApprover, setLaunchApprover] = useState("");
    const [launchVersion, setLaunchVersion] = useState("v1.0.0");
    const [launchOpenRiskAction, setLaunchOpenRiskAction] = useState<"keep_open" | "mark_mitigated" | "mark_accepted">("keep_open");
    const [launchAcceptanceRationale, setLaunchAcceptanceRationale] = useState("");
    const [launchNotes, setLaunchNotes] = useState("");
    const [launchCompleteModels, setLaunchCompleteModels] = useState(true);
    const [sbomJsonInput, setSbomJsonInput] = useState("");
    const [sbomAutoMitigate, setSbomAutoMitigate] = useState(true);
    const [sbomCreateCveRisks, setSbomCreateCveRisks] = useState(false);
    const [lastSbomResult, setLastSbomResult] = useState<any | null>(null);

    const launchSignOffEvidence = React.useMemo(
        () => (ecosystem?.projectEvidence || []).find((ev: any) => ev.evidenceId === `LAUNCH-APP-${projectId}`),
        [ecosystem?.projectEvidence, projectId]
    );

    const projectSbomEvidence = React.useMemo(
        () => (ecosystem?.projectEvidence || []).find((ev: any) => ev.evidenceId === `SBOM-APP-${projectId}`),
        [ecosystem?.projectEvidence, projectId]
    );

    const handleSbomFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setSbomJsonInput(String(reader.result || ""));
            toast.success(`Loaded ${file.name}`);
        };
        reader.readAsText(file);
    };

    const handleIngestProjectSbom = async () => {
        if (!clientId || !projectId || !sbomJsonInput.trim()) {
            toast.error("Paste or upload a CycloneDX / SPDX JSON SBOM first");
            return;
        }
        try {
            const res = await ingestProjectSbomMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                sbomJson: sbomJsonInput.trim(),
                autoMitigateSupplyChainRisks: sbomAutoMitigate,
                createCveRisks: sbomCreateCveRisks,
            });
            setLastSbomResult(res);
            await Promise.all([refetchRisks(), refetchEcosystem(), refetchMappings()]);
            toast.success(
                `Recorded ${res.evidenceCode} (${res.summary.totalComponents} components${res.mitigatedSupplyChainRisks > 0 ? ` · ${res.mitigatedSupplyChainRisks} risks mitigated` : ""}${res.createdCveRisksCount > 0 ? ` · ${res.createdCveRisksCount} CVE risks created` : ""})`
            );
        } catch (err: any) {
            toast.error(err?.message || "Failed to parse SBOM JSON");
        }
    };

    const riskPosture = React.useMemo(() => {
        const list = risks || [];
        const closedStatuses = new Set(["mitigated", "closed", "treated", "accepted", "transferred"]);
        const openRisks = list.filter((r: any) => !closedStatuses.has(String(r.status || "").toLowerCase()));
        const criticalHighOpen = openRisks.filter((r: any) => Number(r.inherentScore || 0) >= 12 || ["critical", "high"].includes(String(r.inherentRisk || "").toLowerCase()));
        const mitigatedCount = list.filter((r: any) => ["mitigated", "closed", "treated"].includes(String(r.status || "").toLowerCase())).length;
        const acceptedCount = list.filter((r: any) => ["accepted", "transferred"].includes(String(r.status || "").toLowerCase())).length;
        const tasks = ecosystem?.tasks || [];
        const doneTasks = tasks.filter((t: any) => t.status === "done").length;
        return {
            total: list.length,
            openCount: openRisks.length,
            criticalHighOpenCount: criticalHighOpen.length,
            mitigatedCount,
            acceptedCount,
            totalTasks: tasks.length,
            doneTasks,
        };
    }, [risks, ecosystem?.tasks]);

    const toggleRiskSelection = (id: number) => {
        setSelectedRiskIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleAllRisksSelection = () => {
        const allIds = (risks || []).map((r: any) => r.id);
        if (allIds.length === 0) return;
        setSelectedRiskIds((prev) => (prev.length === allIds.length ? [] : allIds));
    };

    const handleBulkRiskStatus = async (status: "mitigated" | "accepted" | "transferred" | "closed" | "open") => {
        if (!clientId || !projectId || selectedRiskIds.length === 0) return;
        try {
            const res = await bulkUpdateRiskStatusMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                riskScenarioIds: selectedRiskIds,
                status,
            });
            setSelectedRiskIds([]);
            await Promise.all([refetchRisks(), refetchEcosystem()]);
            toast.success(`Updated ${res.updatedCount} risk${res.updatedCount === 1 ? "" : "s"} to "${status}" (synced to Risk Register)`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to update risk statuses");
        }
    };

    const handleCompleteLaunchSignOff = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId || !projectId) return;
        if (!launchApprover.trim()) {
            toast.error("Please enter the approver / sign-off owner name");
            return;
        }
        if (launchOpenRiskAction === "mark_accepted" && !launchAcceptanceRationale.trim()) {
            toast.error("Please enter a risk acceptance rationale for accepting remaining open risks");
            return;
        }
        try {
            const res = await completeLaunchSignOffMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                approverName: launchApprover.trim(),
                releaseVersion: launchVersion.trim() || undefined,
                signOffNotes: launchNotes.trim() || undefined,
                openRiskAction: launchOpenRiskAction,
                acceptanceRationale: launchAcceptanceRationale.trim() || undefined,
                markThreatModelsCompleted: launchCompleteModels,
            });
            setLaunchDialogOpen(false);
            await Promise.all([refetchProject(), refetchRisks(), refetchEcosystem()]);
            toast.success(
                `Launch Sign-Off recorded (${res.evidenceCode})${res.transitionedRisks > 0 ? ` · ${res.transitionedRisks} risks updated` : ""}${res.completedModels > 0 ? ` · ${res.completedModels} models completed` : ""}`
            );
        } catch (err: any) {
            toast.error(err?.message || "Failed to complete launch sign-off");
        }
    };

    const hasTechnicalSpec = Boolean(project?.description && String(project.description).trim().length >= 20);

    const handleAutoDesignDfdFromSpec = async (methodologyOverride?: string) => {
        if (!clientId || !projectId || !project?.description) return;
        const chosenMethod = methodologyOverride || quickMethodology || "STRIDE";
        try {
            const tm = await createThreatModelMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                name: `${project.name} — ${chosenMethod} DFD`,
                methodology: chosenMethod,
            });
            const dfd = await generateDfdFromSpecMutation.mutateAsync({
                clientId,
                threatModelId: tm.id,
                specText: String(project.description).trim(),
                modelName: tm.name,
                methodology: chosenMethod,
                applyToModel: true,
                clearExisting: false,
            });
            toast.success(`Designed DFD (${dfd.createdComponents} components, ${dfd.createdFlows} flows) — drag or edit any node!`);
            setLocation(`/clients/${clientId}/dev/projects/${projectId}/threat-model/${tm.id}`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to generate DFD from technical specification");
        }
    };

    const handleMapRequirement = async (req: any) => {
        try {
            await mapRequirementMutation.mutateAsync({
                clientId: clientId!,
                devProjectId: projectId,
                framework: "OWASP",
                requirementId: req.identifier,
                notes: `Automatically suggested requirement based on tech stack (${project?.techStack?.join(", ")})`,
            });
            toast.success(ui("mappedToProject", { identifier: req.identifier }));
            refetchMappings();
        } catch (error) {
            console.error("Failed to map requirement", error);
            toast.error(ui("failedToMapRequirement"));
        }
    };

    const handleCreateTask = async (req: any) => {
        try {
            await createTaskMutation.mutateAsync({
                clientId: clientId!,
                devProjectId: projectId,
                title: `Implement ${req.identifier}: ${req.title}`,
                description: `Implementation guidance: ${req.guidance || req.description}`,
                priority: "medium",
            });
            refetchEcosystem();
            toast.success(`Created implementation task for ${req.identifier}.`);
        } catch (error) {
            console.error("Failed to create task", error);
            toast.error(ui("failedToCreateTask3"));
        }
    };

    const [isMitigationOpen, setIsMitigationOpen] = useState(false);
    const [selectedRiskId, setSelectedRiskId] = useState<number | null>(null);
    const [editingTreatment, setEditingTreatment] = useState<any | null>(null);
    const [editingRisk, setEditingRisk] = useState<any | null>(null);

    const deleteTreatmentMutation = trpc.risks.deleteRiskTreatment.useMutation();
    const deleteRiskMutation = trpc.devProjects.deleteRisk.useMutation();

    const handleAddMitigation = (riskId: number) => {
        setSelectedRiskId(riskId);
        setIsMitigationOpen(true);
    };

    const handleEditTreatment = (treatment: any) => {
        setEditingTreatment(treatment);
    };

    const handleEditRisk = (risk: any) => {
        setEditingRisk(risk);
    };

    const handleDeleteTreatment = async (treatmentId: number) => {
        if (!confirm('Are you sure you want to delete this mitigation?')) return;
        try {
            await deleteTreatmentMutation.mutateAsync({ id: treatmentId });
            refetchTreatments();
            refetchRisks();
            refetchEcosystem();
        } catch (error) {
            console.error('Failed to delete treatment', error);
        }
    };

    const handleCreateRiskTask = async (risk: any) => {
        try {
            await createTaskMutation.mutateAsync({
                clientId: clientId!,
                devProjectId: projectId,
                title: `Remediate Threat Risk: ${risk.title}`,
                description: risk.description || `Address threat risk scenario #${risk.id} (${risk.inherentRisk || "Medium"} severity).`,
                priority: (risk.inherentRisk || "").toLowerCase().includes("crit")
                    ? "critical"
                    : (risk.inherentRisk || "").toLowerCase().includes("high")
                      ? "high"
                      : "medium",
            });
            refetchEcosystem();
            toast.success(`Created remediation task for "${risk.title}"`);
        } catch (error: any) {
            toast.error(error?.message || "Failed to create remediation task");
        }
    };

    const handleCreateManualTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTaskTitle.trim() || !clientId) return;
        try {
            await createTaskMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                title: newTaskTitle.trim(),
                priority: newTaskPriority,
            });
            setNewTaskTitle("");
            refetchEcosystem();
            toast.success("Remediation task added and synced to Security Projects");
        } catch (error: any) {
            toast.error(error?.message || "Failed to create task");
        }
    };

    const handleUpdateTaskStatus = async (taskId: number, status: "backlog" | "todo" | "in_progress" | "review" | "done") => {
        try {
            await updateTaskStatusMutation.mutateAsync({ clientId: clientId!, taskId, status });
            refetchEcosystem();
            toast.success("Task status updated");
        } catch (error: any) {
            toast.error(error?.message || "Failed to update task");
        }
    };

    const handleLinkWorkspaceControl = async (ctrl: any) => {
        try {
            await linkControlMutation.mutateAsync({
                clientId: clientId!,
                devProjectId: projectId,
                clientControlId: ctrl.id,
                controlCode: ctrl.code,
                controlName: ctrl.name,
                framework: ctrl.framework,
                status: "implemented",
            });
            refetchMappings();
            toast.success(`Linked control ${ctrl.code} to ${project?.name}`);
        } catch (error: any) {
            toast.error(error?.message || "Failed to link control");
        }
    };

    const handleDeleteRisk = async (riskId: number) => {
        if (!confirm('Are you sure you want to delete this risk?')) return;
        try {
            await deleteRiskMutation.mutateAsync({ id: riskId, clientId: clientId! });
            refetchRisks();
            refetchTreatments(); // Deleted risk might have treatments
        } catch (error) {
            console.error('Failed to delete risk', error);
        }
    };

    if (isLoading) return <div className="p-8">{ui("loadingProjectDetails")}</div>;
    if (!project) return (
        <div className="p-8">
            <h1 className="text-xl font-bold text-red-600">{ui("projectNotFound")}</h1>
            <div className="mt-4 p-4 border rounded bg-slate-50 text-sm font-mono">
                <p>{ui("debugInformation")}</p>
                <ul className="list-disc ml-5 mt-2">
                    <li>clientId: {String(clientId)} {ui("type")} {typeof clientId})</li>
                    <li>projectId: {String(projectId)} {ui("type")} {typeof projectId})</li>
                    <li>params.clientId: {params.clientId}</li>
                    <li>{ui("paramsIdLegacy")} {params.id}</li>
                    <li>params.projectId: {params.projectId}</li>
                    <li>{ui("selectedclientidContext")} {String(selectedClientId)}</li>
                </ul>
            </div>
            <Button className="mt-4" onClick={() => setLocation(`/clients/${clientId}/dev/projects`)}>
                {ui("backToThreatModeling")}
            </Button>
        </div>
    );

    return (
        <DashboardLayout>
            <div className="space-y-6 page-transition">
                <Breadcrumb
                    items={[
                        { label: ui("compliance:chrome.dashboard"), href: "/dashboard" },
                        { label: ui("navigation:threatmodeling"), href: `/clients/${clientId}/dev/projects` },
                        { label: project.name },
                    ]}
                />
                {/* Executive Application Header (never overflows on long specs) */}
                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <Button
                                variant="outline"
                                size="icon"
                                onClick={() => setLocation(`/clients/${clientId}/dev/projects`)}
                                className="rounded-xl shrink-0 border-slate-200"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <h1 className="text-2xl font-bold tracking-tight text-slate-900">{project.name}</h1>
                                {launchSignOffEvidence && (
                                    <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 gap-1 text-xs">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Live · Signed Off
                                    </Badge>
                                )}
                                {project.repositoryUrl && (
                                    <a href={project.repositoryUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                                        <Github className="h-3.5 w-3.5" />
                                        Repository
                                        <ExternalLink className="h-3 w-3" />
                                    </a>
                                )}
                                {(() => {
                                    const aisvsTag = (project.techStack || []).find((t: string) => String(t).startsWith("AISVS:"));
                                    const aisvsLvl = aisvsTag ? String(aisvsTag).replace("AISVS:", "").trim().toUpperCase() : null;
                                    const asvsTag = (project.techStack || []).find((t: string) => String(t).startsWith("ASVS:"));
                                    const asvsLvl = asvsTag ? String(asvsTag).replace("ASVS:", "").trim().toUpperCase() : null;
                                    if (aisvsLvl) {
                                        return (
                                            <Badge className="bg-purple-100 text-purple-800 border border-purple-200 text-xs font-semibold">
                                                OWASP AISVS: {aisvsLvl}
                                            </Badge>
                                        );
                                    }
                                    if (!asvsLvl) return null;
                                    return (
                                        <Link href={`/clients/${clientId}/assurance/asvs5?level=${encodeURIComponent(asvsLvl)}`}>
                                            <Badge className="bg-indigo-100 text-indigo-800 border border-indigo-200 hover:bg-indigo-200 cursor-pointer text-xs font-semibold">
                                                ASVS 5.0.0: {asvsLvl}
                                            </Badge>
                                        </Link>
                                    );
                                })()}
                                {(project.techStack || [])
                                    .filter((tag: string) => !tag.startsWith("SEC_PROJ:") && !tag.startsWith("AI_SYS:") && !tag.startsWith("ASVS:") && !tag.startsWith("AISVS:") && !tag.startsWith("AI_SCOPE:"))
                                    .map((tag: string, i: number) => (
                                        <Badge key={i} variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 text-xs">
                                            {tag.replace("ENV:", "Env: ").replace("CRIT:", "Criticality: ").replace("DATA:", "Data: ").replace("AI_TYPE:", "AI Type: ")}
                                        </Badge>
                                    ))}
                                <Badge variant="outline" className="text-xs bg-sky-50 text-[#1C4D8D] border-sky-200">
                                    {project.owner || ui("noOwner")}
                                </Badge>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2 items-center shrink-0">
                            <Link href={`/clients/${clientId}/audit-git-verification?projectId=${projectId}`}>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5 border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100"
                                >
                                    <Github className="h-4 w-4" />
                                    Verify from Git
                                    <Badge className="ml-0.5 px-1 py-0 text-[9px] bg-amber-100 text-amber-800 border border-amber-200">
                                        PRO
                                    </Badge>
                                </Button>
                            </Link>
                            <Button
                                id="hub-launch-signoff-btn"
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    if (!launchApprover && project.owner) setLaunchApprover(project.owner);
                                    setLaunchDialogOpen(true);
                                }}
                                className="gap-1.5 border-emerald-300 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100"
                            >
                                <Rocket className="h-4 w-4" />
                                {launchSignOffEvidence ? "Update Launch Sign-Off" : "Launch Sign-Off"}
                            </Button>
                            {hasTechnicalSpec && (!project.threatModels || project.threatModels.length === 0) && (
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending}
                                    onClick={() => handleAutoDesignDfdFromSpec()}
                                    className="gap-1.5 bg-purple-700 hover:bg-purple-800 text-white"
                                >
                                    <Sparkles className="h-4 w-4" />
                                    {createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending
                                        ? "Designing DFD..."
                                        : "Generate DFD from Spec"}
                                </Button>
                            )}
                            <Button
                                id="hub-create-model-btn"
                                size="sm"
                                className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                onClick={() => setLocation(`/clients/${clientId}/dev/projects/${projectId}/threat-model/new`)}
                            >
                                <Plus className="h-4 w-4" />
                                {ui("createThreatModel")}
                            </Button>
                            <PageGuide
                                title={ui("projectSecurityHub")}
                                description={ui("centralViewForAllSecurityAspectsOfThis")}
                                rationale={ui("consolidatesThreatModelsRisksAndComplianceRequirements")}
                                howToUse={[
                                    {
                                        step: "Auto-Generate or Launch a Threat Model",
                                        description: "Paste your technical spec into Architecture Scope to generate an editable AntV X6 DFD in 1 click, or draw Trust Boundaries manually.",
                                        targetId: "hub-create-model-btn",
                                    },
                                    {
                                        step: "Monitor Synchronized Telemetry",
                                        description: "Track live Risk Register syncs, open Remediation Tasks, linked Controls, and verified Evidence artifacts from the header strip.",
                                        targetId: "hub-telemetry-strip",
                                    },
                                    {
                                        step: "Manage Tasks & Workspace Controls",
                                        description: "Switch to the Tasks tab to track remediation engineering work or Ecosystem & Controls to link active ISO/SOC 2/SCVS/MASVS controls.",
                                    },
                                    {
                                        step: "Verify Audit Trail Downstream",
                                        description: "Use Connected Modules below to jump directly into Enterprise Risk Assessments, Threat Catalog, or Evidence Repository.",
                                    },
                                ]}
                                scenarios={[
                                    {
                                        title: "Turning Threat Findings into Tracked Engineering Tasks",
                                        example: "After committing STRIDE findings in Step 4, open the Risk Register tab and click the Task icon on High/Critical findings—tasks sync straight into Security Projects.",
                                        auditTip: "Keep task statuses updated through In Progress → Done and link implemented controls under Ecosystem & Controls to raise your Mitigation Readiness score.",
                                    },
                                    {
                                        title: "Multi-Model Coverage for Complex Applications",
                                        example: "Keep Edge/Auth, Storage/Uploads, and AI/Connector threat models separate inside this single Application Hub so every risk rolls up into one unified Risk Register.",
                                        auditTip: "Ensure each model has a verified TM-* snapshot artifact in Evidence Repository before audit freeze.",
                                    },
                                ]}
                                integrations={[
                                    {
                                        name: "Enterprise Risk Register",
                                        description: `${ecosystem?.linkedRiskAssessments?.length ?? 0} risk assessments synchronized with workspace risk reporting.`,
                                        href: `/clients/${clientId}/risks/assessments`,
                                    },
                                    {
                                        name: "Threat Catalog",
                                        description: `${ecosystem?.threats?.length ?? 0} active threats tracked in workspace Threat Intelligence.`,
                                        href: `/clients/${clientId}/risks/threats`,
                                    },
                                    {
                                        name: "Evidence Repository",
                                        description: `${ecosystem?.projectEvidence?.length ?? 0} verified threat model sign-off artifacts stored for audit.`,
                                        href: `/clients/${clientId}/evidence`,
                                    },
                                    {
                                        name: "Security Projects",
                                        description: `${ecosystem?.tasks?.length ?? 0} remediation tasks synced to workspace project tracking.`,
                                        href: `/clients/${clientId}/projects`,
                                    },
                                ]}
                            />
                        </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5">
                        <p className={`text-sm text-slate-600 whitespace-pre-line ${specExpanded ? "" : "line-clamp-2"}`}>
                            {project.description || "Security architecture and threat modeling hub."}
                        </p>
                        {project.description && String(project.description).length > 180 && (
                            <button
                                type="button"
                                onClick={() => setSpecExpanded((v) => !v)}
                                className="mt-1 text-xs font-semibold text-[#1C4D8D] hover:underline"
                            >
                                {specExpanded ? "Collapse technical specification" : "Show full technical specification"}
                            </button>
                        )}
                    </div>
                </div>

                {/* Cross-Module Telemetry Strip */}
                <div id="hub-telemetry-strip" className="grid grid-cols-2 gap-3 mb-6 lg:grid-cols-5">
                    <Card className="border-slate-200 bg-white shadow-xs">
                        <CardContent className="p-3.5 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-medium text-slate-500">Threat Models</p>
                                <p className="text-xl font-bold text-slate-900">{project.threatModels?.length || 0}</p>
                            </div>
                            <ShieldAlert className="h-5 w-5 text-indigo-600" />
                        </CardContent>
                    </Card>
                    <Link href={`/clients/${clientId}/risks/assessments`}>
                        <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                            <CardContent className="p-3.5 flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-medium text-slate-500">Risk Register Sync</p>
                                    <p className="text-xl font-bold text-amber-700">{ecosystem?.linkedRiskAssessments?.length ?? risks?.length ?? 0}</p>
                                </div>
                                <Shield className="h-5 w-5 text-amber-600" />
                            </CardContent>
                        </Card>
                    </Link>
                    <button type="button" onClick={() => setActiveTab("tasks")} className="text-left">
                        <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                            <CardContent className="p-3.5 flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-medium text-slate-500">Remediation Tasks</p>
                                    <p className="text-xl font-bold text-sky-700">{ecosystem?.tasks?.length ?? 0}</p>
                                </div>
                                <ListChecks className="h-5 w-5 text-sky-600" />
                            </CardContent>
                        </Card>
                    </button>
                    <button type="button" onClick={() => setActiveTab("ecosystem")} className="text-left">
                        <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                            <CardContent className="p-3.5 flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-medium text-slate-500">Controls Mapped</p>
                                    <p className="text-xl font-bold text-emerald-700">{complianceMappings?.length ?? 0}</p>
                                </div>
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            </CardContent>
                        </Card>
                    </button>
                    <Link href={`/clients/${clientId}/evidence`}>
                        <Card className="border-slate-200 bg-white shadow-xs hover:border-indigo-300 transition-colors cursor-pointer">
                            <CardContent className="p-3.5 flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-medium text-slate-500">Verified Evidence</p>
                                    <p className="text-xl font-bold text-indigo-700">{ecosystem?.projectEvidence?.length ?? 0}</p>
                                </div>
                                <FileCheck2 className="h-5 w-5 text-indigo-600" />
                            </CardContent>
                        </Card>
                    </Link>
                </div>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="bg-transparent border-b rounded-none w-full justify-start h-auto p-0 mb-6 flex-wrap">

                        <TabsTrigger value="threat-models" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">{ui("threatModels")}</TabsTrigger>
                        <TabsTrigger value="risks" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">{ui("common:documentChrome.riskRegister")}</TabsTrigger>
                        <TabsTrigger value="mitigations" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">{ui("mitigations2")}</TabsTrigger>
                        <TabsTrigger value="tasks" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">
                            Tasks ({ecosystem?.tasks?.length ?? 0})
                        </TabsTrigger>
                        <TabsTrigger value="ecosystem" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">
                            Ecosystem &amp; Controls
                        </TabsTrigger>
                        <TabsTrigger value="sbom" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">
                            SBOM &amp; Supply Chain
                        </TabsTrigger>
                        <TabsTrigger value="compliance" className="border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:shadow-none rounded-none px-3 py-2 text-sm">OWASP Architecture</TabsTrigger>
                    </TabsList>



                    <TabsContent value="threat-models">
                        <div className="space-y-6">
                            <div className="flex flex-wrap justify-between items-center gap-3">
                                <h2 className="text-xl font-semibold">{ui("threatModels")}</h2>
                                <div className="flex flex-wrap gap-2 items-center">
                                    <label className="text-xs font-medium text-slate-500">Methodology:</label>
                                    <select
                                        aria-label="Methodology for new threat model"
                                        className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                                        value={quickMethodology}
                                        onChange={(e) => setQuickMethodology(e.target.value)}
                                    >
                                        {THREAT_METHODOLOGY_CATALOG.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.shortLabel}
                                            </option>
                                        ))}
                                    </select>
                                    {hasTechnicalSpec && (project.threatModels?.length || 0) > 0 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending}
                                            onClick={() => handleAutoDesignDfdFromSpec(quickMethodology)}
                                            title="Create an additional threat model using the saved technical specification and selected methodology"
                                            className="border-slate-200 text-slate-700 hover:bg-slate-50 gap-1.5"
                                        >
                                            <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                                            {createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending
                                                ? "Designing..."
                                                : "New Model from Spec"}
                                        </Button>
                                    )}
                                    <Button
                                        size="sm"
                                        onClick={() => setLocation(`/clients/${clientId}/dev/projects/${projectId}/threat-model/new?methodology=${encodeURIComponent(quickMethodology)}`)}
                                    >
                                        {ui("createThreatModel")}
                                    </Button>
                                </div>
                            </div>

                            {project.threatModels && project.threatModels.length > 0 ? (
                                <div className="grid gap-4">
                                    {project.threatModels.map((tm: any) => (
                                        <div
                                            key={tm.id}
                                            className="cursor-pointer transition-all hover:scale-[1.01]"
                                            onClick={() => {
                                                console.log("Navigating to threat model:", tm.id);
                                                setLocation(`/clients/${clientId}/dev/projects/${projectId}/threat-model/${tm.id}`);
                                            }}
                                        >
                                            <Card className="hover:bg-slate-50 border-blue-100/50 hover:border-blue-300 transition-colors">
                                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                                    <div className="flex items-center gap-3">
                                                        <ShieldAlert className="h-5 w-5 text-blue-500" />
                                                        <div>
                                                            <CardTitle className="text-base text-blue-950">{tm.name}</CardTitle>
                                                            <CardDescription>{tm.methodology} • {format(new Date(tm.updatedAt), 'MMM d, yyyy')}</CardDescription>
                                                        </div>
                                                    </div>
                                                    <Badge variant={tm.status === 'active' ? 'default' : 'secondary'} className={tm.status === 'active' ? "bg-blue-100 text-blue-700 hover:bg-blue-200" : ""}>
                                                        {tm.status}
                                                    </Badge>
                                                </CardHeader>
                                            </Card>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/40 p-8 text-center space-y-4">
                                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
                                        <Sparkles className="h-6 w-6" />
                                    </div>
                                    <div className="max-w-lg mx-auto space-y-1">
                                        <h3 className="text-base font-bold text-slate-900">
                                            {hasTechnicalSpec
                                                ? "Technical Specification Detected — Ready to Design Your DFD"
                                                : "Start Your First Threat Model"}
                                        </h3>
                                        <p className="text-sm text-slate-600">
                                            {hasTechnicalSpec
                                                ? "Generate an editable AntV X6 Data Flow Diagram (Trust Boundaries, Components & Data Flows) directly from the technical specification you entered—no manual drag-and-drop required."
                                                : "Paste a technical specification to auto-design an editable DFD, or open a blank AntV X6 canvas."}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap justify-center gap-3 pt-1">
                                        {hasTechnicalSpec && (
                                            <Button
                                                type="button"
                                                disabled={createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending}
                                                onClick={() => handleAutoDesignDfdFromSpec(quickMethodology)}
                                                className="bg-purple-700 hover:bg-purple-800 text-white gap-2"
                                            >
                                                <Sparkles className="h-4 w-4" />
                                                {createThreatModelMutation.isPending || generateDfdFromSpecMutation.isPending
                                                    ? "Designing Editable DFD..."
                                                    : `Auto-Generate ${quickMethodology} DFD Now`}
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            variant={hasTechnicalSpec ? "outline" : "default"}
                                            onClick={() => setLocation(`/clients/${clientId}/dev/projects/${projectId}/threat-model/new?methodology=${encodeURIComponent(quickMethodology)}`)}
                                            className="gap-1.5"
                                        >
                                            <Plus className="h-4 w-4" />
                                            {hasTechnicalSpec ? "Open Threat Model Wizard" : ui("createThreatModel")}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </TabsContent>

                    <TabsContent value="risks">
                        <Card>
                            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle>{ui("common:documentChrome.riskRegister")}</CardTitle>
                                    <CardDescription>
                                        {ui("identifiedSecurityRisksFor")} {project.name} · {riskPosture.mitigatedCount} mitigated, {riskPosture.acceptedCount} accepted, {riskPosture.openCount} open
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {selectedRiskIds.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1">
                                            <span className="text-xs font-semibold text-indigo-800 mr-1">
                                                {selectedRiskIds.length} selected:
                                            </span>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={bulkUpdateRiskStatusMutation.isPending}
                                                onClick={() => handleBulkRiskStatus("mitigated")}
                                                className="h-7 text-xs bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                                            >
                                                Mark Mitigated
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={bulkUpdateRiskStatusMutation.isPending}
                                                onClick={() => handleBulkRiskStatus("accepted")}
                                                className="h-7 text-xs bg-white border-amber-300 text-amber-800 hover:bg-amber-50"
                                            >
                                                Accept Risk
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={bulkUpdateRiskStatusMutation.isPending}
                                                onClick={() => handleBulkRiskStatus("transferred")}
                                                className="h-7 text-xs bg-white border-sky-300 text-sky-800 hover:bg-sky-50"
                                            >
                                                Transferred
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={bulkUpdateRiskStatusMutation.isPending}
                                                onClick={() => handleBulkRiskStatus("open")}
                                                className="h-7 text-xs text-slate-600"
                                            >
                                                Reopen
                                            </Button>
                                        </div>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            if (!launchApprover && project.owner) setLaunchApprover(project.owner);
                                            setLaunchDialogOpen(true);
                                        }}
                                        className="gap-1.5 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                    >
                                        <Rocket className="h-3.5 w-3.5" />
                                        Launch Sign-Off
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-10">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select all risks"
                                                    className="h-4 w-4 rounded border-slate-300"
                                                    checked={(risks?.length || 0) > 0 && selectedRiskIds.length === (risks?.length || 0)}
                                                    onChange={toggleAllRisksSelection}
                                                />
                                            </TableHead>
                                            <TableHead>{ui("riskTitle")}</TableHead>
                                            <TableHead>{ui("common:common.category")}</TableHead>
                                            <TableHead className="text-center">{ui("risk:likelihood.title")}</TableHead>
                                            <TableHead className="text-center">{ui("risk:impact.title")}</TableHead>
                                            <TableHead>{ui("risk:inherentRisk")}</TableHead>
                                            <TableHead>{ui("risk:residualRisk")}</TableHead>
                                            <TableHead>{ui("common:common.status")}</TableHead>
                                            <TableHead className="text-right">{ui("common:common.actions")}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {risks?.map((risk: any) => (
                                            <TableRow key={risk.id}>
                                                <TableCell>
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Select risk ${risk.title}`}
                                                        className="h-4 w-4 rounded border-slate-300"
                                                        checked={selectedRiskIds.includes(risk.id)}
                                                        onChange={() => toggleRiskSelection(risk.id)}
                                                    />
                                                </TableCell>
                                                <TableCell className="font-medium">
                                                    <div>{risk.title}</div>
                                                    <div className="text-xs text-slate-500 line-clamp-1">{risk.description}</div>
                                                </TableCell>
                                                <TableCell><Badge variant="outline">{risk.threatCategory || 'General'}</Badge></TableCell>
                                                <TableCell className="text-center">
                                                    {risk.likelihood ? (
                                                        <div className={`inline-flex items-center justify-center w-8 h-8 rounded-md text-white font-bold text-sm shadow-sm ${Number(risk.likelihood) >= 5 ? 'bg-red-600' :
                                                            Number(risk.likelihood) >= 4 ? 'bg-orange-500' :
                                                                Number(risk.likelihood) >= 3 ? 'bg-amber-500' : 'bg-emerald-600'
                                                            }`}>
                                                            {risk.likelihood}
                                                        </div>
                                                    ) : <span className="text-muted-foreground">-</span>}
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    {risk.impact ? (
                                                        <div className={`inline-flex items-center justify-center w-8 h-8 rounded-md text-white font-bold text-sm shadow-sm ${Number(risk.impact) >= 5 ? 'bg-red-600' :
                                                            Number(risk.impact) >= 4 ? 'bg-orange-500' :
                                                                Number(risk.impact) >= 3 ? 'bg-amber-500' : 'bg-emerald-600'
                                                            }`}>
                                                            {risk.impact}
                                                        </div>
                                                    ) : <span className="text-muted-foreground">-</span>}
                                                </TableCell>
                                                <TableCell>
                                                    <div className={`font-bold ${Number(risk.inherentScore) >= 15 ? 'text-red-600' : Number(risk.inherentScore) >= 9 ? 'text-amber-600' : 'text-green-600'}`}>
                                                        {risk.inherentScore} <span className="text-xs font-normal text-muted-foreground">({risk.inherentRisk})</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {risk.residualScore ? (
                                                        <div className={`font-bold ${Number(risk.residualScore) >= 15 ? 'text-red-600' : Number(risk.residualScore) >= 9 ? 'text-amber-600' : 'text-green-600'}`}>
                                                            {risk.residualScore} <span className="text-xs font-normal text-muted-foreground">({risk.residualRisk || '-'})</span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-muted-foreground">-</span>
                                                    )}
                                                </TableCell>
                                                <TableCell><Badge variant={risk.status === 'mitigated' ? 'default' : 'secondary'}>{risk.status}</Badge></TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex justify-end gap-2">
                                                        <Button size="sm" variant="outline" onClick={() => handleAddMitigation(risk.id)}>{ui("risk:treatment.mitigate")}</Button>
                                                        <Button size="sm" variant="ghost" title="Create remediation task" onClick={() => handleCreateRiskTask(risk)}>
                                                            <ListTodo className="h-4 w-4 text-sky-600" />
                                                        </Button>
                                                        <Button size="icon" variant="ghost" onClick={() => handleEditRisk(risk)}>
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button size="icon" variant="ghost" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => handleDeleteRisk(risk.id)}>
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {(!risks || risks.length === 0) && (
                                            <TableRow>
                                                <TableCell colSpan={9} className="text-center py-10 text-slate-500 italic">
                                                    {ui("noRisksIdentifiedYetRunAThreatModel")}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="mitigations">
                        <Card>
                            <CardHeader>
                                <CardTitle>{ui("mitigations2")}</CardTitle>
                                <CardDescription>{ui("riskTreatmentStrategyAndStatus")}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>{ui("risk")}</TableHead>
                                            <TableHead>{ui("strategy")}</TableHead>
                                            <TableHead>{ui("common:common.status")}</TableHead>
                                            <TableHead>{ui("evidence:dueDate")}</TableHead>
                                            <TableHead className="text-right">{ui("common:common.actions")}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {treatments?.map((t: any) => (
                                            <TableRow key={t.treatment.id}>
                                                <TableCell className="font-medium">{t.riskTitle}</TableCell>
                                                <TableCell>
                                                    <div className="capitalize font-semibold">{t.treatment.treatmentType}</div>
                                                    <div className="text-xs text-slate-500">{t.treatment.strategy || t.treatment.justification}</div>
                                                </TableCell>
                                                <TableCell><Badge variant="secondary">{t.treatment.status}</Badge></TableCell>
                                                <TableCell className="text-slate-500">
                                                    {t.treatment.dueDate ? format(new Date(t.treatment.dueDate), 'MMM d, yyyy') : ui("noDate")}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex gap-2 justify-end">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => handleEditTreatment(t.treatment)}
                                                        >
                                                            <Pencil className="h-3 w-3" />
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="text-red-600 hover:bg-red-50 hover:border-red-300"
                                                            onClick={() => handleDeleteTreatment(t.treatment.id)}
                                                        >
                                                            <Trash2 className="h-3 w-3" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {(!treatments || treatments.length === 0) && (
                                            <TableRow>
                                                <TableCell colSpan={5} className="text-center py-10 text-slate-500 italic">
                                                    {ui("noMitigationsPlannedYet")}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="sbom" className="space-y-5">
                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-lg">
                                        <Package className="h-5 w-5 text-indigo-600" />
                                        SBOM &amp; Software Supply Chain Verification
                                    </CardTitle>
                                    <CardDescription>
                                        Upload or paste a <strong>CycloneDX (1.4–1.6)</strong> or <strong>SPDX (2.3)</strong> SBOM to verify dependencies, license risk, and CVEs — linked directly to OWASP SCVS, ASVS 5.0.0 V15.2, and your Risk Register.
                                    </CardDescription>
                                </div>
                                <Link href={`/clients/${clientId}/audit-git-verification?projectId=${projectId}`}>
                                    <Button type="button" size="sm" variant="outline" className="gap-1.5 border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100 shrink-0">
                                        <Github className="h-4 w-4" />
                                        Auto-Generate from Git
                                        <Badge className="ml-0.5 px-1 py-0 text-[9px] bg-amber-100 text-amber-800 border border-amber-200">PRO</Badge>
                                    </Button>
                                </Link>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {projectSbomEvidence && (
                                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                {projectSbomEvidence.title || `SBOM-APP-${projectId}`}
                                            </div>
                                            <Badge className={projectSbomEvidence.status === "verified" ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-amber-100 text-amber-800 border border-amber-200"}>
                                                {projectSbomEvidence.evidenceId} · {projectSbomEvidence.status}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-emerald-900/80 whitespace-pre-line">{projectSbomEvidence.description}</p>
                                    </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                            <Upload className="h-3.5 w-3.5" />
                                            Upload SBOM (.json)
                                            <input type="file" accept=".json,application/json" onChange={handleSbomFileUpload} className="hidden" />
                                        </label>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="text-xs text-indigo-700"
                                            onClick={() =>
                                                setSbomJsonInput(
                                                    JSON.stringify(
                                                        {
                                                            bomFormat: "CycloneDX",
                                                            specVersion: "1.5",
                                                            metadata: { component: { name: project.name, version: "1.0.0", type: "application" } },
                                                            components: [
                                                                { type: "library", name: "express", version: "4.21.2", purl: "pkg:npm/express@4.21.2", licenses: [{ license: { id: "MIT" } }] },
                                                                { type: "library", name: "drizzle-orm", version: "0.39.0", purl: "pkg:npm/drizzle-orm@0.39.0", licenses: [{ license: { id: "Apache-2.0" } }] },
                                                                { type: "library", name: "zod", version: "3.24.1", purl: "pkg:npm/zod@3.24.1", licenses: [{ license: { id: "MIT" } }] },
                                                            ],
                                                            vulnerabilities: [],
                                                        },
                                                        null,
                                                        2
                                                    )
                                                )
                                            }
                                        >
                                            Load Sample CycloneDX 1.5
                                        </Button>
                                    </div>
                                </div>

                                <Textarea
                                    id="project-sbom-json-input"
                                    rows={7}
                                    value={sbomJsonInput}
                                    onChange={(e) => setSbomJsonInput(e.target.value)}
                                    placeholder='Paste CycloneDX 1.4–1.6 or SPDX 2.3 JSON here (e.g. {"bomFormat":"CycloneDX","specVersion":"1.5","components":[...]})'
                                    className="font-mono text-xs bg-slate-50"
                                />

                                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                                    <label className="flex items-start gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={sbomAutoMitigate}
                                            onChange={(e) => setSbomAutoMitigate(e.target.checked)}
                                            className="mt-0.5 h-4 w-4 rounded border-slate-300"
                                        />
                                        <span>
                                            <strong>Auto-mitigate open supply-chain risks &amp; mark SCVS / ASVS 5.0.0 V15.2 implemented</strong> when SBOM has 0 Critical/High CVEs.
                                        </span>
                                    </label>
                                    <label className="flex items-start gap-2 cursor-pointer">
                                        <input
                                            id="project-sbom-create-cve-risks"
                                            type="checkbox"
                                            checked={sbomCreateCveRisks}
                                            onChange={(e) => setSbomCreateCveRisks(e.target.checked)}
                                            className="mt-0.5 h-4 w-4 rounded border-slate-300"
                                        />
                                        <span>
                                            <strong>Auto-create open Risk Register entries</strong> for any Critical or High CVEs found in this SBOM.
                                        </span>
                                    </label>
                                </div>

                                <div className="flex justify-end">
                                    <Button
                                        id="project-sbom-submit-btn"
                                        type="button"
                                        disabled={ingestProjectSbomMutation.isPending || !sbomJsonInput.trim()}
                                        onClick={handleIngestProjectSbom}
                                        className="gap-1.5 bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                    >
                                        <FileCode2 className="h-4 w-4" />
                                        {ingestProjectSbomMutation.isPending ? "Analyzing SBOM..." : "Analyze SBOM & Record Evidence"}
                                    </Button>
                                </div>

                                {lastSbomResult && (
                                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-2 text-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-bold text-indigo-950">
                                                Latest Ingestion: {lastSbomResult.evidenceCode} ({lastSbomResult.summary.format.toUpperCase()} {lastSbomResult.summary.specVersion})
                                            </span>
                                            <Badge variant="outline" className="bg-white">
                                                {lastSbomResult.summary.totalComponents} components · {lastSbomResult.summary.criticalOrHighVulnCount} Critical/High CVEs
                                            </Badge>
                                        </div>
                                        <p className="text-slate-700">{lastSbomResult.controlCheck?.reason}</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="compliance">
                        <Card>
                            <CardHeader>
                                <CardTitle>{ui("owaspSecurityRequirements")}</CardTitle>
                                <CardDescription>{ui("recommendedSecurityControlsBasedOnYourTechStack")} {project.techStack?.join(", ")}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    {owaspIntelligence?.map((req: any) => (
                                        <div key={req.id} className="p-4 border rounded-lg bg-slate-50 hover:bg-white transition-colors group">
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <Badge className="bg-blue-600">{req.identifier}</Badge>
                                                        <Badge variant="outline" className="text-[10px] uppercase">OWASP</Badge>
                                                        {complianceMappings?.some(m => m.requirementId === req.identifier) && (
                                                            <Badge className="bg-green-100 text-green-700 border-green-200">
                                                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                                                {ui("mappedToControls")}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <h3 className="font-bold text-lg text-blue-950 group-hover:text-blue-600 transition-colors">{req.title}</h3>
                                                </div>
                                                <Button size="sm" variant="ghost" className="opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <FileText className="h-4 w-4 mr-2" />
                                                    {ui("viewGuidelines")}
                                                </Button>
                                            </div>
                                            <p className="text-sm text-slate-600 mt-2 line-clamp-2">{req.description}</p>
                                            {req.guidance && (
                                                <div className="mt-3 p-3 bg-white/50 rounded border border-blue-100/50 italic text-xs text-blue-800">
                                                    <Sparkles className="w-3 h-3 inline mr-1 text-blue-500" />
                                                    <strong>{ui("pavedRoad")}</strong> {req.guidance}
                                                </div>
                                            )}
                                            <div className="flex gap-2 mt-4 pt-4 border-t border-slate-200/50">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8"
                                                    onClick={() => handleMapRequirement(req)}
                                                    disabled={complianceMappings?.some(m => m.requirementId === req.identifier)}
                                                >
                                                    <CheckCircle2 className="h-4 w-4 mr-2" />
                                                    {complianceMappings?.some(m => m.requirementId === req.identifier) ? ui("mapped") : ui("mapToControl")}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-8"
                                                    onClick={() => handleCreateTask(req)}
                                                >
                                                    <ListTodo className="h-4 w-4 mr-2" />
                                                    {ui("createImplementationTask")}
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                    {(!owaspIntelligence || owaspIntelligence.length === 0) && (
                                        <div className="text-center py-10 text-slate-500 italic flex flex-col items-center">
                                            <Layers className="h-10 w-10 mb-4 opacity-20" />
                                            <p>{ui("noExplicitOwaspRequirementsFoundForThisTech")}</p>
                                            <p className="text-xs mt-1">{ui("addTechnologiesLikeReactApiOrPythonTo")}</p>
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="tasks">
                        <div className="space-y-6">
                            <Card className="border-slate-200 bg-white">
                                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <CardTitle>Remediation &amp; Engineering Tasks</CardTitle>
                                        <CardDescription>
                                            Security implementation and risk-remediation tasks synchronized with Security Projects &amp; Workspace Action queues.
                                        </CardDescription>
                                    </div>
                                    <Link href={`/clients/${clientId}/projects`}>
                                        <Button variant="outline" size="sm" className="gap-1.5">
                                            <FolderKanban className="h-4 w-4" />
                                            Open Security Projects
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Button>
                                    </Link>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <form onSubmit={handleCreateManualTask} className="flex flex-col gap-2 sm:flex-row">
                                        <Input
                                            placeholder="Add security remediation task (e.g., Enforce mTLS between Billing API and Ledger DB)..."
                                            value={newTaskTitle}
                                            onChange={(e) => setNewTaskTitle(e.target.value)}
                                            className="flex-1"
                                        />
                                        <select
                                            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                                            value={newTaskPriority}
                                            onChange={(e) => setNewTaskPriority(e.target.value as any)}
                                        >
                                            <option value="low">Low Priority</option>
                                            <option value="medium">Medium Priority</option>
                                            <option value="high">High Priority</option>
                                            <option value="critical">Critical Priority</option>
                                        </select>
                                        <Button type="submit" disabled={createTaskMutation.isPending || !newTaskTitle.trim()} className="bg-[#1C4D8D] hover:bg-[#163d70] text-white">
                                            Add Task
                                        </Button>
                                    </form>

                                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                        {(ecosystem?.tasks || []).map((task: any) => (
                                            <div key={task.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`font-medium text-sm ${task.status === "done" ? "line-through text-slate-400" : "text-slate-900"}`}>
                                                            {task.title}
                                                        </span>
                                                        <Badge variant="outline" className="text-[11px] capitalize">
                                                            {task.priority || "medium"}
                                                        </Badge>
                                                    </div>
                                                    {task.description && (
                                                        <p className="text-xs text-slate-500 line-clamp-2">{task.description}</p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <select
                                                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                                                        value={task.status || "todo"}
                                                        onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value as any)}
                                                    >
                                                        <option value="todo">To Do</option>
                                                        <option value="in_progress">In Progress</option>
                                                        <option value="review">In Review</option>
                                                        <option value="done">Done</option>
                                                    </select>
                                                </div>
                                            </div>
                                        ))}
                                        {(!ecosystem?.tasks || ecosystem.tasks.length === 0) && (
                                            <div className="py-10 text-center text-sm text-slate-500">
                                                No remediation tasks created for this application yet. Add one above or spawn tasks directly from any Risk Register finding or OWASP requirement.
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>

                    <TabsContent value="ecosystem" className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                { slug: "asvs5", title: "OWASP ASVS 5.0.0 (V1–V17)", href: `/clients/${clientId}/assurance/asvs5` },
                                { slug: "scvs", title: "Software Supply Chain (SCVS)", href: `/clients/${clientId}/assurance/scvs` },
                                { slug: "openssf", title: "OpenSSF Security Hygiene", href: `/clients/${clientId}/assurance/openssf` },
                                { slug: "masvs", title: "Mobile AppSec (MASVS)", href: `/clients/${clientId}/assurance/masvs` },
                            ].map((fw) => {
                                const stat = (ecosystem as any)?.assurancePosture?.[fw.slug] || { total: 0, implemented: 0, pct: 0 };
                                const mappedCount = ((ecosystem as any)?.assuranceMappings || []).filter((m: any) =>
                                    String(m.framework || "").toLowerCase().includes(fw.slug)
                                ).length;
                                return (
                                    <Link key={fw.slug} href={fw.href}>
                                        <Card className="border-slate-200 bg-white hover:border-indigo-300 transition-colors cursor-pointer">
                                            <CardContent className="p-4 space-y-1.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-slate-900">{fw.title}</span>
                                                    <Badge variant="outline" className="text-[10px]">{stat.total > 0 ? `${stat.pct}%` : "Initialize"}</Badge>
                                                </div>
                                                <p className="text-[11px] text-slate-500">
                                                    {stat.implemented}/{stat.total} workspace controls · {mappedCount} project-mapped
                                                </p>
                                            </CardContent>
                                        </Card>
                                    </Link>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                            {/* Workspace Controls Mapping */}
                            <Card className="border-slate-200 bg-white">
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base">Compliance Controls Linkage</CardTitle>
                                        <CardDescription>Link active workspace controls directly to this application&apos;s security architecture.</CardDescription>
                                    </div>
                                    <Link href={`/clients/${clientId}/controls`}>
                                        <Button variant="outline" size="sm">View All Controls</Button>
                                    </Link>
                                </CardHeader>
                                <CardContent className="space-y-2 max-h-80 overflow-y-auto">
                                    {(ecosystem?.workspaceControls || []).slice(0, 20).map((ctrl: any) => {
                                        const isMapped = (complianceMappings || []).some(
                                            (m: any) => m.requirementId === ctrl.code && m.framework === ctrl.framework
                                        );
                                        return (
                                            <div key={ctrl.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <Badge variant="outline" className="font-mono text-[11px]">{ctrl.code}</Badge>
                                                        <span className="truncate text-sm font-medium text-slate-800">{ctrl.name}</span>
                                                    </div>
                                                    <p className="text-[11px] text-slate-500 mt-0.5">{ctrl.framework} · {ctrl.status}</p>
                                                </div>
                                                <Button
                                                    size="sm"
                                                    variant={isMapped ? "secondary" : "outline"}
                                                    disabled={isMapped || linkControlMutation.isPending}
                                                    onClick={() => handleLinkWorkspaceControl(ctrl)}
                                                    className="shrink-0 h-7 text-xs"
                                                >
                                                    {isMapped ? "Linked" : "Link"}
                                                </Button>
                                            </div>
                                        );
                                    })}
                                    {(!ecosystem?.workspaceControls || ecosystem.workspaceControls.length === 0) && (
                                        <p className="text-sm text-slate-500 py-6 text-center">No active controls configured in this workspace yet.</p>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Synchronized Risk Assessments, Threat Catalog & Evidence */}
                            <Card className="border-slate-200 bg-white">
                                <CardHeader>
                                    <CardTitle className="text-base">Synchronized GRC Outputs</CardTitle>
                                    <CardDescription>Live verification artifacts, Enterprise Risk Assessments, and Threat Catalog entries generated from this hub.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        <Link href={`/clients/${clientId}/risks/assessments`}>
                                            <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                <p className="text-lg font-bold text-slate-900">{ecosystem?.linkedRiskAssessments?.length ?? 0}</p>
                                                <p className="text-[11px] text-slate-500">Risk Assessments</p>
                                            </div>
                                        </Link>
                                        <Link href={`/clients/${clientId}/risks/threats`}>
                                            <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                <p className="text-lg font-bold text-slate-900">{ecosystem?.threats?.length ?? 0}</p>
                                                <p className="text-[11px] text-slate-500">Catalog Threats</p>
                                            </div>
                                        </Link>
                                        <Link href={`/clients/${clientId}/evidence`}>
                                            <div className="rounded-lg border border-slate-200 p-3 hover:border-indigo-300 cursor-pointer">
                                                <p className="text-lg font-bold text-slate-900">{ecosystem?.projectEvidence?.length ?? 0}</p>
                                                <p className="text-[11px] text-slate-500">Evidence Records</p>
                                            </div>
                                        </Link>
                                    </div>

                                    <div className="space-y-2">
                                        <p className="text-xs font-semibold text-slate-700">Generated Evidence Artifacts</p>
                                        {(ecosystem?.projectEvidence || []).map((ev: any) => (
                                            <div key={ev.id} className="flex items-center justify-between rounded-lg border border-emerald-100 bg-emerald-50/40 p-2.5 text-xs">
                                                <div className="min-w-0 pr-2">
                                                    <span className="font-mono font-semibold text-emerald-800 mr-2">{ev.evidenceId}</span>
                                                    <span className="text-slate-700">{ev.description}</span>
                                                </div>
                                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 shrink-0">{ev.status}</Badge>
                                            </div>
                                        ))}
                                        {(!ecosystem?.projectEvidence || ecosystem.projectEvidence.length === 0) && (
                                            <p className="text-xs text-slate-500">Complete Step 4 verification in a Threat Model to generate a signed evidence artifact.</p>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                                        <Link href={`/clients/${clientId}/assurance/scvs`}>
                                            <Button variant="outline" size="sm" className="text-xs">OWASP SCVS Assurance</Button>
                                        </Link>
                                        <Link href={`/clients/${clientId}/assurance/openssf`}>
                                            <Button variant="outline" size="sm" className="text-xs">OpenSSF Scorecard</Button>
                                        </Link>
                                        <Link href={`/clients/${clientId}/integrations`}>
                                            <Button variant="outline" size="sm" className="text-xs gap-1">
                                                <Link2 className="h-3.5 w-3.5" />
                                                GitHub / Jira ({ecosystem?.integrations?.length ?? 0} active)
                                            </Button>
                                        </Link>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Workspace Assets, AI Systems & Vendors Inventory */}
                            <Card className="border-slate-200 bg-white lg:col-span-2">
                                <CardHeader className="flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-base">Workspace Assets, AI Systems &amp; Vendors Available for Diagrams</CardTitle>
                                        <CardDescription>Open any Threat Model and click &quot;Import Inventory&quot; to pull these live workspace entities onto the DFD canvas.</CardDescription>
                                    </div>
                                </CardHeader>
                                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"><Server className="h-3.5 w-3.5 text-sky-600" /> Enterprise Assets ({ecosystem?.assets?.length ?? 0})</span>
                                            <Link href={`/clients/${clientId}/assets`} className="text-[11px] text-[#1C4D8D] hover:underline">Manage</Link>
                                        </div>
                                        {(ecosystem?.assets || []).slice(0, 5).map((a: any) => (
                                            <div key={a.id} className="text-xs text-slate-600 truncate">• {a.name} ({a.type || "Asset"})</div>
                                        ))}
                                    </div>
                                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"><Bot className="h-3.5 w-3.5 text-purple-600" /> AI Systems ({ecosystem?.aiSystems?.length ?? 0})</span>
                                            <Link href={`/clients/${clientId}/ai-governance`} className="text-[11px] text-[#1C4D8D] hover:underline">Manage</Link>
                                        </div>
                                        {(ecosystem?.aiSystems || []).slice(0, 5).map((ai: any) => (
                                            <div key={ai.id} className="text-xs text-slate-600 truncate">• {ai.name} ({ai.riskLevel || "AI"})</div>
                                        ))}
                                    </div>
                                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-amber-600" /> Third-Party Vendors ({ecosystem?.vendors?.length ?? 0})</span>
                                            <Link href={`/clients/${clientId}/vendors`} className="text-[11px] text-[#1C4D8D] hover:underline">Manage</Link>
                                        </div>
                                        {(ecosystem?.vendors || []).slice(0, 5).map((v: any) => (
                                            <div key={v.id} className="text-xs text-slate-600 truncate">• {v.name} ({v.criticality || "Vendor"})</div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>
                </Tabs>

                {isMitigationOpen && selectedRiskId && (
                    <RiskTreatmentDialog
                        open={isMitigationOpen}
                        onOpenChange={setIsMitigationOpen}
                        riskId={selectedRiskId}
                        clientId={clientId!}
                        onSuccess={() => {
                            refetchTreatments();
                            refetchRisks();
                        }}
                    />
                )}

                {editingTreatment && (
                    <TreatmentEditDialog
                        open={!!editingTreatment}
                        onOpenChange={(open) => !open && setEditingTreatment(null)}
                        treatment={editingTreatment}
                        clientId={clientId!}
                        onSuccess={() => {
                            refetchTreatments();
                            refetchRisks();
                            setEditingTreatment(null);
                        }}
                    />
                )}

                {editingRisk && (
                    <RiskEditDialog
                        open={!!editingRisk}
                        onOpenChange={(open) => !open && setEditingRisk(null)}
                        risk={editingRisk}
                        clientId={clientId!}
                        onSuccess={() => {
                            refetchRisks();
                            setEditingRisk(null);
                        }}
                    />
                )}

                {/* Launch Readiness & Risk Sign-Off Dialog */}
                <Dialog open={launchDialogOpen} onOpenChange={setLaunchDialogOpen}>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-lg">
                                <Rocket className="h-5 w-5 text-emerald-600" />
                                Launch Readiness &amp; Risk Sign-Off — {project.name}
                            </DialogTitle>
                            <DialogDescription>
                                Review security posture before go-live, transition remaining open risks, and generate an auditable <code>LAUNCH-APP-{projectId}</code> sign-off record in the Evidence Repository.
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={handleCompleteLaunchSignOff} className="space-y-5 pt-2">
                            {/* Pre-Launch Gate Summary */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                    <div className="text-[11px] font-medium text-slate-500">Threat Models</div>
                                    <div className="text-lg font-bold text-slate-900">{project.threatModels?.length || 0}</div>
                                </div>
                                <div className={`rounded-xl border p-3 ${riskPosture.criticalHighOpenCount > 0 ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50"}`}>
                                    <div className="text-[11px] font-medium text-slate-600">Critical/High Open</div>
                                    <div className={`text-lg font-bold ${riskPosture.criticalHighOpenCount > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                                        {riskPosture.criticalHighOpenCount}
                                    </div>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                    <div className="text-[11px] font-medium text-slate-500">Total Open Risks</div>
                                    <div className="text-lg font-bold text-amber-700">{riskPosture.openCount} / {riskPosture.total}</div>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                    <div className="text-[11px] font-medium text-slate-500">Tasks Completed</div>
                                    <div className="text-lg font-bold text-sky-700">{riskPosture.doneTasks} / {riskPosture.totalTasks}</div>
                                </div>
                            </div>

                            <div className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${projectSbomEvidence?.status === "verified" ? "border-emerald-200 bg-emerald-50/70 text-emerald-900" : "border-amber-200 bg-amber-50/70 text-amber-900"}`}>
                                <span className="flex items-center gap-2 font-medium">
                                    <Package className="h-4 w-4 shrink-0" />
                                    {projectSbomEvidence
                                        ? `SBOM Attached (${projectSbomEvidence.evidenceId} · ${projectSbomEvidence.status})`
                                        : "No SBOM uploaded yet — upload a CycloneDX/SPDX SBOM or run Git Code Verification before release."}
                                </span>
                                <Badge variant="outline" className="bg-white text-[10px]">
                                    {projectSbomEvidence?.status === "verified" ? "Verified" : "Pending"}
                                </Badge>
                            </div>

                            {riskPosture.criticalHighOpenCount > 0 && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800">
                                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                                    <div>
                                        <span className="font-semibold">{riskPosture.criticalHighOpenCount} Critical/High risk{riskPosture.criticalHighOpenCount === 1 ? "" : "s"} still open.</span>{" "}
                                        Mitigate them first or record explicit management risk acceptance below before launching to production.
                                    </div>
                                </div>
                            )}

                            {riskPosture.openCount > 0 && (
                                <div className="space-y-2">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Disposition for {riskPosture.openCount} Remaining Open Risk{riskPosture.openCount === 1 ? "" : "s"}
                                    </Label>
                                    <div className="grid gap-2">
                                        <label className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${launchOpenRiskAction === "keep_open" ? "border-indigo-400 bg-indigo-50/50" : "border-slate-200 hover:bg-slate-50"}`}>
                                            <input
                                                type="radio"
                                                name="launchOpenRiskAction"
                                                checked={launchOpenRiskAction === "keep_open"}
                                                onChange={() => setLaunchOpenRiskAction("keep_open")}
                                                className="mt-0.5"
                                            />
                                            <div className="text-xs">
                                                <div className="font-semibold text-slate-900">Keep Open for Post-Launch Tracking</div>
                                                <div className="text-slate-500">Leave open risks active in the Risk Register while recording this release sign-off.</div>
                                            </div>
                                        </label>
                                        <label className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${launchOpenRiskAction === "mark_mitigated" ? "border-emerald-400 bg-emerald-50/50" : "border-slate-200 hover:bg-slate-50"}`}>
                                            <input
                                                type="radio"
                                                name="launchOpenRiskAction"
                                                checked={launchOpenRiskAction === "mark_mitigated"}
                                                onChange={() => setLaunchOpenRiskAction("mark_mitigated")}
                                                className="mt-0.5"
                                            />
                                            <div className="text-xs">
                                                <div className="font-semibold text-slate-900">Mark All Open Risks as Mitigated</div>
                                                <div className="text-slate-500">Updates residual risk scores and syncs status to <code>mitigated</code> in the Enterprise Risk Register.</div>
                                            </div>
                                        </label>
                                        <label className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${launchOpenRiskAction === "mark_accepted" ? "border-amber-400 bg-amber-50/50" : "border-slate-200 hover:bg-slate-50"}`}>
                                            <input
                                                type="radio"
                                                name="launchOpenRiskAction"
                                                checked={launchOpenRiskAction === "mark_accepted"}
                                                onChange={() => setLaunchOpenRiskAction("mark_accepted")}
                                                className="mt-0.5"
                                            />
                                            <div className="text-xs">
                                                <div className="font-semibold text-slate-900">Formally Accept Remaining Open Risks</div>
                                                <div className="text-slate-500">Marks open risks as <code>accepted</code> with your business rationale recorded in both the Risk Register and audit evidence.</div>
                                            </div>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {launchOpenRiskAction === "mark_accepted" && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="launch-acceptance-rationale" className="text-xs font-semibold">
                                        Risk Acceptance Rationale *
                                    </Label>
                                    <Textarea
                                        id="launch-acceptance-rationale"
                                        rows={2}
                                        value={launchAcceptanceRationale}
                                        onChange={(e) => setLaunchAcceptanceRationale(e.target.value)}
                                        placeholder="e.g., Compensating WAF and rate-limiting controls are active; residual risk accepted by CISO until Q3 hardening sprint."
                                    />
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="launch-approver" className="text-xs font-semibold">
                                        Approver / Sign-Off Owner *
                                    </Label>
                                    <Input
                                        id="launch-approver"
                                        value={launchApprover}
                                        onChange={(e) => setLaunchApprover(e.target.value)}
                                        placeholder="e.g., Jane Doe (CISO / App Owner)"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="launch-version" className="text-xs font-semibold">
                                        Release / Version Tag
                                    </Label>
                                    <Input
                                        id="launch-version"
                                        value={launchVersion}
                                        onChange={(e) => setLaunchVersion(e.target.value)}
                                        placeholder="e.g., v1.0.0"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="launch-notes" className="text-xs font-semibold">
                                    Go-Live Verification Notes
                                </Label>
                                <Textarea
                                    id="launch-notes"
                                    rows={2}
                                    value={launchNotes}
                                    onChange={(e) => setLaunchNotes(e.target.value)}
                                    placeholder="Pen-test passed, SAST/DAST clean, production monitoring & incident runbook verified..."
                                />
                            </div>

                            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={launchCompleteModels}
                                    onChange={(e) => setLaunchCompleteModels(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300"
                                />
                                Mark all Threat Models for this application as <strong>Completed</strong>
                            </label>

                            <DialogFooter className="pt-2">
                                <Button type="button" variant="outline" onClick={() => setLaunchDialogOpen(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={completeLaunchSignOffMutation.isPending}
                                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    <Rocket className="h-4 w-4" />
                                    {completeLaunchSignOffMutation.isPending ? "Recording Sign-Off..." : "Approve & Mark App Live"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </DashboardLayout>
    );
};
