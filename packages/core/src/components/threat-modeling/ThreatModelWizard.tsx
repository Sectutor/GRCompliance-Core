import { ui } from "@/i18n/ui";

import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useClientContext } from "@/contexts/ClientContext";
import { useLocation, useParams } from "wouter";
import {
    Button,
    Input,
    Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter,
    Label,
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
    Textarea,
    Checkbox,
    Badge,
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
    Tooltip, TooltipContent, TooltipProvider, TooltipTrigger
} from "@complianceos/ui";
import {
    ArrowLeft, ArrowRight, Save, Trash2, Loader2, AlertTriangle, Plus,
    ShieldAlert, Sparkles, Box, Search, ListChecks, CheckCircle2,
    ShieldCheck, Activity, Server, Database, Globe, Network, Lock, Unlock, X, User, Cylinder, Download, Upload, Target, EyeOff, ChevronDown, ChevronUp, Info, Pencil, ClipboardCheck, Bot, Building2, Link2, FileText, LayoutTemplate, Printer, Shield
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { Breadcrumb } from "@/components/Breadcrumb";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PASTAStages, PASTAData } from "./PASTAStages";
import RichTextEditor from "@/components/RichTextEditor";
import { PageGuide } from "@/components/PageGuide";
import { ThreatDragonX6Canvas, ThreatDragonX6CanvasHandle } from "./ThreatDragonX6Canvas";
import { parseComponentMeta } from "@/lib/threatDragonSync";
import {
    THREAT_MODEL_BLUEPRINTS,
    ThreatModelBlueprint,
    computeAutoLayoutPositions,
    buildThreatModelMarkdownReport,
} from "@/lib/threatModelBlueprints";
import { AI_METHODOLOGY_OPTIONS, isAiMethodology } from "@/lib/aiThreatModeling";
import {
    THREAT_METHODOLOGY_CATALOG,
    getMethodologyDescriptor,
    computeDreadMetrics,
    defaultDreadForCategory,
    AttackTreeData,
    TrikeMatrixData,
} from "@/lib/threatMethodologies";
import { AttackTreeBuilder } from "./AttackTreeBuilder";
import { TrikeCrudMatrix } from "./TrikeCrudMatrix";
import { deriveAssuranceMappingsForThreatModel } from "@/lib/assuranceThreatBridge";
import { AI_DFD_SAMPLE_SPECS, GeneratedDfdArchitecture } from "@/lib/aiDfdGenerator";

const COMPONENT_GROUPS = {
    "General": [ui("process"), ui("store"), ui("actor")],
    "Boundaries": ['Trust Boundary'],
    "Clients": [ui("webClient"), ui("mobileClient"), ui("desktopClient"), ui("iotDevice")],
    "Compute": ['API', ui("microservice"), ui("serverlessFunction"), ui("container"), ui("virtualMachine")],
    "Data": [ui("database"), ui("dataWarehouse"), ui("objectStorage"), ui("cache"), ui("messageQueue"), ui("fileStorage"), ui("vectorDb")],
    "Network": [ui("loadBalancer"), ui("apiGateway"), 'Firewall/WAF', 'CDN', 'VPN'],
    "Security": [ui("identityProvider"), ui("keyManagement"), 'HSM'],
    "AI": [
        ui("llmModel"),
        ui("aiAgent"),
        "Prompt Guardrail",
        "RAG Retriever",
        "MCP Tool Server",
        ui("trainingPipeline"),
        "Model Registry",
    ],
    "Third Party": [ui("externalService"), ui("saasProvider"), ui("legacySystem")]
};

const COMPONENT_TYPES = Object.values(COMPONENT_GROUPS).flat();

// --- PROFESSIONAL WORKFLOW DIAGRAM COMPONENT ---
const WorkflowDiagram = ({ currentStep }: { currentStep: number }) => {
    const steps = [
        { id: 1, title: ui("architecture"), subtitle: ui("whatAreWeBuilding"), icon: Box },
        { id: 2, title: ui("analysis"), subtitle: ui("whatCanGoWrong"), icon: Search },
        { id: 3, title: ui("mitigation"), subtitle: ui("whatWillWeDo"), icon: ShieldCheck },
        { id: 4, title: ui("verification"), subtitle: ui("didWeDoEnough"), icon: ListChecks },
    ];

    return (
        <div className="w-full py-8 px-4 bg-white/50 backdrop-blur-sm rounded-xl border border-blue-100 mb-8 shadow-sm">
            <div className="relative flex justify-between max-w-4xl mx-auto">
                {/* Connecting Line */}
                <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-100 -translate-y-1/2 z-0 rounded-full" />
                <div
                    className="absolute top-1/2 left-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-600 -translate-y-1/2 z-0 transition-all duration-700 ease-in-out rounded-full shadow-[0_0_10px_rgba(59,130,246,0.5)]"
                    style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
                />

                {steps.map((s, idx) => {
                    const Icon = s.icon;
                    const isActive = currentStep === s.id;
                    const isCompleted = currentStep > s.id;

                    return (
                        <div key={s.id} className="relative z-10 flex flex-col items-center group">
                            <div className={cn(
                                "h-14 w-14 rounded-2xl flex items-center justify-center border-2 transition-all duration-500 rotate-45 group-hover:rotate-0",
                                isActive ? "bg-blue-600 border-blue-600 text-white shadow-xl scale-110" :
                                    isCompleted ? "bg-white border-blue-500 text-blue-500 shadow-md" :
                                        "bg-white border-slate-200 text-slate-400 group-hover:border-blue-200"
                            )}>
                                <div className="-rotate-45 group-hover:rotate-0 transition-all duration-500">
                                    {isCompleted ? <CheckCircle2 className="h-7 w-7" /> : <Icon className="h-7 w-7" />}
                                </div>
                            </div>
                            <div className="mt-5 text-center">
                                <p className={cn("text-xs font-black uppercase tracking-widest", isActive ? "text-blue-600" : "text-slate-500")}>{s.title}</p>
                                <p className="text-[10px] text-slate-400 font-medium max-w-[100px] leading-tight mt-1">{s.subtitle}</p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export function ThreatModelWizard() {
    const { selectedClientId, isPremiumStatus } = useClientContext();
    const params = useParams();
    const [location, setLocation] = useLocation();

    const clientId = params.clientId ? parseInt(params.clientId) : selectedClientId;
    const projectId = parseInt(params?.projectId || "0");
    const modelIdParam = params?.modelId;
    const isNew = modelIdParam === 'new';

    const [step, setStep] = useState(1);
    const [archSubstep, setArchSubstep] = useState(1); // 1: Definition, 2: Components
    const [viewMode, setViewMode] = useState<'summary' | 'wizard' | null>(null); // null = decide after load

    // Working State
    const initialMethodologyParam = new URLSearchParams(window.location.search).get("methodology");
    const [modelBasic, setModelBasic] = useState({
        name: "",
        methodology: initialMethodologyParam || "STRIDE",
    });
    const [createdModelId, setCreatedModelId] = useState<number | null>(isNew ? null : parseInt(modelIdParam!));
    const [generatedRisks, setGeneratedRisks] = useState<any[]>([]);
    const [pastaData, setPastaData] = useState<PASTAData | null>(null);
    const [showPastaStages, setShowPastaStages] = useState(false);

    // Queries
    const searchParams = new URLSearchParams(window.location.search);
    const isGeneralProject = searchParams.get('source') === 'general';
    const initialAiSystemIdParam = Number(searchParams.get('aiSystemId') || "0");
    const [selectedAiSystemId, setSelectedAiSystemId] = useState<number | null>(
        Number.isFinite(initialAiSystemIdParam) && initialAiSystemIdParam > 0 ? initialAiSystemIdParam : null
    );
    const blueprintParam = searchParams.get("blueprint");
    const autoAppliedBlueprintRef = React.useRef<boolean>(false);

    // Queries
    // Queries: Try to fetch as DevProject first (default). If it fails or we have generic flag, try Generic.
    const { data: devProject, error: devError, isFetched: isDevFetched } = trpc.devProjects.get.useQuery(
        { id: projectId, clientId: clientId! },
        { enabled: !!projectId && !!clientId && !isGeneralProject, retry: false }
    );

    // If explicitly general OR if dev query returned null/error (fallback for users on wrong URL)
    const isDevNotFound = isDevFetched && !devProject;
    const enableGeneralQuery = !!projectId && !!clientId && (isGeneralProject || !!devError || isDevNotFound);

    const { data: generalProject } = trpc.projects.get.useQuery(
        { id: projectId, clientId: clientId! },
        { enabled: enableGeneralQuery }
    );

    // Determines active project based on what data we found
    const project = isGeneralProject || enableGeneralQuery ? generalProject : devProject;
    const effectiveIsGeneral = isGeneralProject || !!generalProject;
    const { data: existingModel, refetch: refetchModel } = trpc.threatModels.get.useQuery(
        { id: createdModelId!, clientId: clientId! },
        { enabled: !!createdModelId && !!clientId }
    );

    const utils = trpc.useUtils();

    const createModelMutation = trpc.threatModels.create.useMutation();
    const addComponentMutation = trpc.threatModels.addComponent.useMutation();
    const removeComponentMutation = trpc.threatModels.removeComponent.useMutation();
    const generateRisksMutation = trpc.threatModels.generateRisks.useMutation();
    const updateComponentPosMutation = trpc.threatModels.updateComponentPosition.useMutation();
    const saveFlowMutation = trpc.threatModels.saveFlow.useMutation();
    const updateFlowMutation = trpc.threatModels.updateFlow.useMutation();
    const removeFlowMutation = trpc.threatModels.removeFlow.useMutation();
    const commitRisksMutation = trpc.threatModels.commitRisks.useMutation();
    const generateMitigationPlanMutation = trpc.advisor.generateRiskMitigationPlan.useMutation();
    const importEntitiesMutation = trpc.threatModels.importWorkspaceEntities.useMutation();
    const saveSnapshotMutation = trpc.threatModels.saveSnapshotEvidence.useMutation();
    const applyBlueprintMutation = trpc.threatModels.applyBlueprint.useMutation();
    const batchUpdatePositionsMutation = trpc.threatModels.batchUpdatePositions.useMutation();
    const linkAiSystemMutation = trpc.threatModels.linkAiSystem.useMutation();
    const syncToAiImpactMutation = trpc.threatModels.syncToAiImpactAssessment.useMutation();
    const saveMethodologyDataMutation = trpc.threatModels.saveMethodologyData.useMutation();
    const generateDfdFromSpecMutation = trpc.threatModels.generateDfdFromSpec.useMutation();
    const x6Ref = React.useRef<ThreatDragonX6CanvasHandle>(null);

    const { data: ecosystem } = trpc.devProjects.getCrossModuleContext.useQuery(
        { clientId: clientId || 0, devProjectId: projectId },
        { enabled: !!clientId && !!projectId }
    );
    const [importEntitiesOpen, setImportEntitiesOpen] = useState(false);
    const [selectedImportKeys, setSelectedImportKeys] = useState<string[]>([]);
    const [blueprintsOpen, setBlueprintsOpen] = useState(false);
    const [replaceWithBlueprint, setReplaceWithBlueprint] = useState(false);
    const [aiDfdOpen, setAiDfdOpen] = useState(false);
    const [specText, setSpecText] = useState("");
    const [replaceWithSpecDfd, setReplaceWithSpecDfd] = useState(false);
    const [specPreview, setSpecPreview] = useState<(GeneratedDfdArchitecture & { engine?: string; providerModel?: string }) | null>(null);
    const [inspectorComp, setInspectorComp] = useState<any | null>(null);
    const [inspectorForm, setInspectorForm] = useState({
        name: "",
        type: "",
        description: "",
        width: 420,
        height: 260,
        zone: "",
    });

    // Canvas State
    const [connectingSource, setConnectingSource] = useState<number | null>(null);
    const [editingFlow, setEditingFlow] = useState<any>(null);
    const [draggingId, setDraggingId] = useState<number | null>(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [currentDragPos, setCurrentDragPos] = useState({ x: 0, y: 0 });
    const canvasRef = React.useRef<HTMLDivElement>(null);

    const handleUpdateFlow = async () => {
        if (!editingFlow) return;
        try {
            await updateFlowMutation.mutateAsync({
                id: editingFlow.id,
                protocol: editingFlow.protocol,
                description: editingFlow.description,
                isEncrypted: editingFlow.isEncrypted
            });
            setEditingFlow(null);
            refetchModel();
            toast.success(ui("flowUpdated"));
        } catch (error: any) {
            toast.error(ui("failedToUpdateFlow", { value1: error instanceof Error ? error.message : 'Please check your connection and try again.' }));
        }
    };

    React.useEffect(() => {
        if (isNew && project && !specText && (project as any).description && String((project as any).description).trim().length >= 20) {
            setSpecText(String((project as any).description).trim());
            setModelBasic((prev) => ({
                ...prev,
                name: prev.name.trim() ? prev.name : `${project.name} — Threat Model`,
            }));
        }
    }, [isNew, project, specText]);

    React.useEffect(() => {
        if (existingModel) {
            setModelBasic({
                name: existingModel.name,
                methodology: existingModel.methodology
            });
            if (!pastaData && (existingModel as any).methodologyData?.pastaData) {
                setPastaData((existingModel as any).methodologyData.pastaData);
            }
            if (!selectedAiSystemId && (existingModel as any).linkedAiSystems?.length > 0) {
                setSelectedAiSystemId((existingModel as any).linkedAiSystems[0].id);
            }

            // Populate generated risks from backend if available and not yet loaded
            if (existingModel.risks && existingModel.risks.length > 0 && generatedRisks.length === 0) {
                setGeneratedRisks(existingModel.risks.map((r: any) => ({
                    ...r,
                    selected: true,
                    expanded: false,
                    planExpanded: false,
                    likelihood: r.likelihood || 3,
                    impact: r.impact || 3,
                    selectedMitigations: r.mitigations || []
                })));
            }

            if (archSubstep === 1) {
                setArchSubstep(2);
            }

            if (
                blueprintParam &&
                !autoAppliedBlueprintRef.current &&
                (existingModel.components?.length || 0) === 0 &&
                (existingModel.flows?.length || 0) === 0
            ) {
                const targetBp = THREAT_MODEL_BLUEPRINTS.find((b) => b.id === blueprintParam);
                if (targetBp && createdModelId) {
                    autoAppliedBlueprintRef.current = true;
                    applyBlueprintMutation
                        .mutateAsync({
                            threatModelId: createdModelId,
                            clientId: clientId || undefined,
                            clearExisting: false,
                            components: targetBp.components,
                            flows: targetBp.flows,
                        })
                        .then(() => refetchModel())
                        .catch((err) => console.warn("Auto-apply blueprint warning:", err));
                }
            }
        }
    }, [existingModel, generatedRisks.length, archSubstep, blueprintParam, createdModelId, clientId]);

    // Decide the entry view once model data is loaded:
    // completed models open in read-only Summary; drafts go straight to the wizard.
    React.useEffect(() => {
        if (viewMode === null && createdModelId !== null) {
            const hasRisks = (existingModel?.risks?.length || 0) > 0 || generatedRisks.length > 0;
            setViewMode(
                existingModel?.status === 'completed' || (hasRisks && !isNew)
                    ? 'summary'
                    : 'wizard'
            );
        }
    }, [viewMode, createdModelId, existingModel, generatedRisks.length, isNew]);

    const handleCreateBasic = async () => {
        if (!clientId || !projectId) return;
        const hasSpec = specText.trim().length >= 10;
        try {
            const model = await createModelMutation.mutateAsync({
                clientId,
                devProjectId: effectiveIsGeneral ? undefined : projectId,
                projectId: effectiveIsGeneral ? projectId : undefined,
                aiSystemId: selectedAiSystemId || undefined,
                name: modelBasic.name.trim() || "AI Spec Threat Model",
                methodology: modelBasic.methodology
            });
            setCreatedModelId(model.id);

            if (hasSpec) {
                const dfdRes = await generateDfdFromSpecMutation.mutateAsync({
                    clientId,
                    threatModelId: model.id,
                    specText: specText.trim(),
                    modelName: modelBasic.name.trim() || undefined,
                    methodology: modelBasic.methodology,
                    applyToModel: true,
                    clearExisting: false,
                });
                await refetchModel();
                setArchSubstep(2);
                setTimeout(() => x6Ref.current?.zoomToFit(), 200);
                toast.success(
                    `Designed DFD (${dfdRes.createdComponents} components, ${dfdRes.createdFlows} flows via ${dfdRes.providerModel}) — drag or edit any node on the canvas!`
                );
                return;
            }

            // If PASTA methodology or COMBINED (which includes PASTA), show PASTA stages
            if (modelBasic.methodology === 'PASTA' || modelBasic.methodology === 'COMBINED') {
                setShowPastaStages(true);
            } else {
                setArchSubstep(2);
            }

            toast.success(ui("threatModelCreated"));
        } catch (e: any) {
            toast.error(e?.message || ui("failedToCreateThreatModelPleaseCheckYour"));
        }
    };

    const handlePreviewDfdFromSpec = async () => {
        if (!clientId || specText.trim().length < 10) return;
        try {
            const res = await generateDfdFromSpecMutation.mutateAsync({
                clientId,
                threatModelId: createdModelId || undefined,
                specText: specText.trim(),
                modelName: modelBasic.name || existingModel?.name || undefined,
                methodology: modelBasic.methodology || existingModel?.methodology || undefined,
                applyToModel: false,
            });
            setSpecPreview(res as any);
            toast.success(`Analyzed technical spec: ${res.components.length} components, ${res.flows.length} flows`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to design DFD from specification");
        }
    };

    const handleApplySpecDfdToCanvas = async () => {
        if (!createdModelId || !specPreview) return;
        try {
            const res = await applyBlueprintMutation.mutateAsync({
                threatModelId: createdModelId,
                clientId: clientId || undefined,
                clearExisting: replaceWithSpecDfd,
                components: specPreview.components,
                flows: specPreview.flows,
            });
            setAiDfdOpen(false);
            setSpecPreview(null);
            await refetchModel();
            setTimeout(() => x6Ref.current?.zoomToFit(), 150);
            toast.success(`Applied AI-designed DFD (${res.createdComponents} components, ${res.createdFlows} flows) — click or drag any element to refine!`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to apply DFD to canvas");
        }
    };

    const [newComp, setNewComp] = useState({ name: "", type: "", description: "" });
    const handleAddComponent = async () => {
        if (!createdModelId || !newComp.name || !newComp.type) return;
        try {
            // Stagger initial position so consecutive components do not overlap
            const existingCount = existingModel?.components?.length || 0;
            const canvasWidth = canvasRef.current?.getBoundingClientRect()?.width || 800;
            const cols = Math.max(2, Math.floor((canvasWidth - 120) / 230));
            const x = 90 + (existingCount % cols) * 230;
            const y = 90 + Math.floor(existingCount / cols) * 145;

            await addComponentMutation.mutateAsync({ threatModelId: createdModelId, ...newComp, x, y });
            setNewComp({ name: "", type: "", description: "" });
            refetchModel();
        } catch (error: any) {
            toast.error(error.message);
        }
    };

    const handleRemoveComponent = async (id: number) => {
        try {
            await removeComponentMutation.mutateAsync({ id });
            setInspectorComp((prev: any) => (prev?.id === id ? null : prev));
            await refetchModel();
            toast.success("Component removed");
        } catch (error: any) {
            toast.error(error?.message || "Failed to remove component");
        }
    };

    const handleCanvasMouseMove = (e: React.MouseEvent) => {
        if (draggingId !== null && canvasRef.current) {
            const canvasRect = canvasRef.current.getBoundingClientRect();
            const newX = e.clientX - canvasRect.left - dragOffset.x;
            const newY = e.clientY - canvasRect.top - dragOffset.y;
            setCurrentDragPos({ x: newX, y: newY });
        }
    };

    const handleCanvasMouseUp = async () => {
        if (draggingId !== null) {
            const id = draggingId;
            setDraggingId(null); // Clear dragging immediately to prevent stuck state
            await handleDragEnd(id, currentDragPos.x, currentDragPos.y);
        }
    };

    const handleDragEnd = async (componentId: number, x: number, y: number) => {
        try {
            await updateComponentPosMutation.mutateAsync({ id: componentId, x, y });
            refetchModel(); // Refetch to update positions in state
        } catch (error: any) {
            toast.error(ui("failedToUpdateComponentPosition", { value1: error instanceof Error ? error.message : 'Please check your connection and try again.' }));
        }
    };

    const handleMoveOrResizeComponent = async (params: {
        id: number;
        x: number;
        y: number;
        width?: number;
        height?: number;
    }) => {
        try {
            await updateComponentPosMutation.mutateAsync(params);
            refetchModel();
        } catch (error: any) {
            toast.error(ui("failedToUpdateComponentPosition", { value1: error instanceof Error ? error.message : 'Please check your connection and try again.' }));
        }
    };

    const handleDirectConnect = async (sourceComponentId: number, targetComponentId: number) => {
        if (!createdModelId || sourceComponentId === targetComponentId) return;
        try {
            await saveFlowMutation.mutateAsync({
                threatModelId: createdModelId,
                sourceComponentId,
                targetComponentId,
                protocol: "HTTPS",
                isEncrypted: true,
            });
            toast.success(ui("flowCreated"));
            refetchModel();
        } catch (error: any) {
            toast.error(ui("failedToCreateFlow", { value1: error instanceof Error ? error.message : 'Please check your connection and try again.' }));
        }
    };

    const handleAddBoundaryQuick = async () => {
        if (!createdModelId) return;
        const count = (existingModel?.components || []).filter((c: any) =>
            String(c.type || "").toLowerCase().includes("boundary")
        ).length;
        try {
            await addComponentMutation.mutateAsync({
                threatModelId: createdModelId,
                name: count === 0 ? "Production VPC" : `Trust Zone ${count + 1}`,
                type: "Trust Boundary",
                x: 60 + count * 40,
                y: 55 + count * 40,
                width: 480,
                height: 300,
                zone: count === 0 ? "Internal VPC" : `Zone ${count + 1}`,
            });
            toast.success("Added draggable & resizable Trust Boundary");
            refetchModel();
        } catch (error: any) {
            toast.error(error?.message || "Failed to add Trust Boundary");
        }
    };

    const handleRemoveFlow = async (id: number) => {
        try {
            await removeFlowMutation.mutateAsync({ id });
            refetchModel();
            toast.success("Data flow removed");
        } catch (error: any) {
            toast.error(error?.message || "Failed to remove flow");
        }
    };

    const handleSaveSnapshot = async (pngDataUrl: string) => {
        if (!createdModelId || !clientId) return;
        try {
            const res = await saveSnapshotMutation.mutateAsync({
                clientId,
                threatModelId: createdModelId,
                pngDataUrl,
            });
            await utils.devProjects.getCrossModuleContext.invalidate({ clientId, devProjectId: projectId });
            toast.success(`Saved architecture diagram snapshot (${res.evidenceCode}) to Evidence Repository`);
        } catch (error: any) {
            toast.error(error?.message || "Failed to save diagram snapshot");
        }
    };

    const riskStatsByComponent = React.useMemo(() => {
        const stats: Record<string, { open: number; mitigated: number }> = {};
        const components = existingModel?.components || [];
        const activeRisks = generatedRisks.length > 0 ? generatedRisks : existingModel?.risks || [];

        for (const comp of components) {
            const key = String(comp.name || "").trim().toLowerCase();
            if (!key) continue;
            let open = 0;
            let mitigated = 0;
            for (const r of activeRisks) {
                const cName = String(r.componentName || "").trim().toLowerCase();
                const rTitle = String(r.title || "").trim().toLowerCase();
                const matches = cName === key || cName.startsWith(`${key} ->`) || cName.endsWith(`-> ${key}`) || rTitle.includes(key);
                if (!matches) continue;
                const st = String(r.status || "").toLowerCase();
                const isMitigated =
                    ["mitigated", "closed", "treated", "accepted"].includes(st) ||
                    (Array.isArray(r.selectedMitigations) && r.selectedMitigations.length > 0 && step >= 3);
                if (isMitigated) mitigated++;
                else open++;
            }
            if (open > 0 || mitigated > 0) {
                stats[key] = { open, mitigated };
            }
        }
        return stats;
    }, [existingModel?.components, existingModel?.risks, generatedRisks, step]);

    const handleSelectInspector = (comp: any | null) => {
        if (!comp) {
            setInspectorComp(null);
            return;
        }
        const meta = parseComponentMeta(comp);
        setInspectorComp(comp);
        setInspectorForm({
            name: comp.name || "",
            type: comp.type || "Microservice",
            description: meta.cleanDescription || "",
            width: meta.width,
            height: meta.height,
            zone: meta.zone || comp.name || "",
        });
    };

    const handleSaveInspector = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inspectorComp || !inspectorForm.name.trim()) return;
        const isBoundary = parseComponentMeta({ type: inspectorForm.type }).isBoundary;
        try {
            await updateComponentPosMutation.mutateAsync({
                id: inspectorComp.id,
                x: inspectorComp.x ?? 100,
                y: inspectorComp.y ?? 100,
                name: inspectorForm.name.trim(),
                type: inspectorForm.type,
                description: inspectorForm.description.trim(),
                ...(isBoundary
                    ? {
                          width: Number(inspectorForm.width) || 420,
                          height: Number(inspectorForm.height) || 260,
                          zone: inspectorForm.zone.trim() || inspectorForm.name.trim(),
                      }
                    : {}),
            });
            toast.success(`Updated ${inspectorForm.name.trim()}`);
            setInspectorComp(null);
            refetchModel();
        } catch (err: any) {
            toast.error(err?.message || "Failed to save component details");
        }
    };

    const handleBatchUpdatePositions = async (
        updates: Array<{ id: number; x: number; y: number; width?: number; height?: number }>
    ) => {
        if (!createdModelId || updates.length === 0) return;
        try {
            await batchUpdatePositionsMutation.mutateAsync({
                threatModelId: createdModelId,
                clientId: clientId || undefined,
                updates,
            });
            await refetchModel();
        } catch (err: any) {
            toast.error(err?.message || "Failed to restore layout positions");
        }
    };

    const handleAutoArrange = async () => {
        if (!createdModelId || !existingModel?.components?.length) return;
        try {
            const updates = computeAutoLayoutPositions(
                existingModel.components,
                existingModel.flows || []
            );
            await batchUpdatePositionsMutation.mutateAsync({
                threatModelId: createdModelId,
                clientId: clientId || undefined,
                updates,
            });
            await refetchModel();
            setTimeout(() => x6Ref.current?.zoomToFit(), 120);
            toast.success("Auto-arranged architecture diagram");
        } catch (err: any) {
            toast.error(err?.message || "Failed to auto-arrange diagram");
        }
    };

    const handleApplyBlueprint = async (bp: ThreatModelBlueprint) => {
        if (!createdModelId) return;
        try {
            const res = await applyBlueprintMutation.mutateAsync({
                threatModelId: createdModelId,
                clientId: clientId || undefined,
                clearExisting: replaceWithBlueprint,
                components: bp.components,
                flows: bp.flows,
            });
            toast.success(`Applied "${bp.name}" (${res.createdComponents} components, ${res.createdFlows} flows)`);
            setBlueprintsOpen(false);
            await refetchModel();
            setTimeout(() => x6Ref.current?.zoomToFit(), 150);
        } catch (err: any) {
            toast.error(err?.message || "Failed to apply architecture blueprint");
        }
    };

    const getReportPayload = () => {
        const activeRisks = generatedRisks.length > 0 ? generatedRisks : existingModel?.risks || [];
        return {
            modelName: existingModel?.name || modelBasic.name || "Threat Model",
            projectName: project?.name,
            methodology: existingModel?.methodology || modelBasic.methodology || "STRIDE",
            status: existingModel?.status || "active",
            components: existingModel?.components || [],
            flows: existingModel?.flows || [],
            risks: activeRisks,
            evidenceCode: createdModelId ? `TM-${createdModelId}` : undefined,
        };
    };

    const handleExportMarkdownReport = () => {
        const payload = getReportPayload();
        const md = buildThreatModelMarkdownReport(payload);
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${payload.modelName.replace(/\s+/g, "_")}_threat_report.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success("Downloaded Markdown Threat Assessment Report");
    };

    const handlePrintPdfReport = async () => {
        const payload = getReportPayload();
        let pngUri = "";
        try {
            if (x6Ref.current) {
                pngUri = await x6Ref.current.exportPngDataUrl();
            }
        } catch {
            // Optional if currently outside Step 1
        }
        const win = window.open("", "_blank", "width=1024,height=768");
        if (!win) {
            toast.error("Pop-up blocked — allow pop-ups or export Markdown instead");
            return;
        }
        const esc = (s: any) =>
            String(s ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");

        const rowsHtml = payload.risks
            .map((r: any) => {
                const l = r.likelihood || 3;
                const i = r.impact || 3;
                const score = r.inherentScore || l * i;
                const mits =
                    Array.isArray(r.selectedMitigations) && r.selectedMitigations.length > 0
                        ? r.selectedMitigations.join(", ")
                        : r.customMitigationPlan || "Pending";
                return `<tr><td>${esc(r.title)}</td><td>${esc(r.componentName || "Architecture")}</td><td>${esc(r.category || r.threatCategory || "STRIDE")}</td><td>${score} (${l}×${i})</td><td>${esc(mits)}</td></tr>`;
            })
            .join("");

        win.document.write(`<!doctype html><html><head><title>${esc(payload.modelName)} — Threat Report</title>
        <style>body{font-family:Inter,system-ui,sans-serif;padding:32px;color:#0f172a;line-height:1.5}
        h1{margin:0 0 6px} .meta{color:#475569;font-size:13px;margin-bottom:20px}
        .diagram{margin:16px 0;padding:12px;border:1px solid #e2e8f0;border-radius:8px;text-align:center}
        .diagram img{max-width:100%;height:auto}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}
        th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;vertical-align:top}
        th{background:#f1f5f9;font-weight:600}</style></head><body>
        <h1>${esc(payload.modelName)} — Security Threat Assessment</h1>
        <div class="meta">Application: <strong>${esc(payload.projectName || "Workspace")}</strong> · Methodology: <strong>${esc(payload.methodology)}</strong> · Generated: ${new Date().toLocaleDateString()}</div>
        ${pngUri ? `<div class="diagram"><img src="${pngUri}" alt="Architecture Diagram"/></div>` : ""}
        <h2>Identified Risks &amp; Planned Mitigations (${payload.risks.length})</h2>
        <table><thead><tr><th>Threat</th><th>Component / Flow</th><th>Category</th><th>Score</th><th>Mitigations</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No risks recorded yet.</td></tr>'}</tbody></table>
        </body></html>`);
        win.document.close();
        setTimeout(() => win.print(), 300);
    };

    const handleConnect = async (targetComponentId: number) => {
        if (!connectingSource || connectingSource === targetComponentId) {
            setConnectingSource(null);
            return;
        }

        try {
            await saveFlowMutation.mutateAsync({
                threatModelId: createdModelId!,
                sourceComponentId: connectingSource,
                targetComponentId: targetComponentId,
                isEncrypted: false // Default to unencrypted, can be edited later
            });
            toast.success(ui("flowCreated"));
            setConnectingSource(null);
            refetchModel();
        } catch (error: any) {
            toast.error(ui("failedToCreateFlow", { value1: error instanceof Error ? error.message : 'Please check your connection and try again.' }));
        }
    };

    const handleGenerate = async () => {
        if (!createdModelId) return;
        try {
            const risks = await generateRisksMutation.mutateAsync({ threatModelId: createdModelId });
            setGeneratedRisks(risks.map((r: any) => ({
                ...r,
                selected: true,
                expanded: false,
                planExpanded: false,
                likelihood: r.likelihood ?? 3,
                impact: r.impact ?? 3,
                selectedMitigations: r.mitigations?.slice(0, 1) || []
            })));
            setStep(2); // Analysis
        } catch (error: any) {
            toast.error(ui("analysisFailed2"), { description: error.message });
        }
    };

    // --- IMPORT / EXPORT LOGIC ---
    const importMutation = trpc.threatModels.importFromThreatDragon.useMutation();
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleImportWorkspaceEntities = async () => {
        if (!createdModelId || selectedImportKeys.length === 0) return;

        const payload: Array<{
            sourceType: "asset" | "ai_system" | "vendor";
            sourceId: number;
            name: string;
            componentType: string;
            description?: string;
        }> = [];

        for (const key of selectedImportKeys) {
            const [kind, idStr] = key.split(":");
            const id = Number(idStr);
            if (kind === "asset") {
                const a = (ecosystem?.assets || []).find((x: any) => x.id === id);
                if (a) {
                    const lower = String(a.type || "").toLowerCase();
                    const compType = lower.includes("db") || lower.includes("data")
                        ? "Database"
                        : lower.includes("api")
                          ? "API"
                          : lower.includes("cloud") || lower.includes("storage")
                            ? "Object Storage"
                            : "Microservice";
                    payload.push({
                        sourceType: "asset",
                        sourceId: a.id,
                        name: a.name,
                        componentType: compType,
                        description: a.vendor ? `Vendor: ${a.vendor} · Criticality: ${a.criticality || "N/A"}` : `Criticality: ${a.criticality || "N/A"}`,
                    });
                }
            } else if (kind === "ai_system") {
                const ai = (ecosystem?.aiSystems || []).find((x: any) => x.id === id);
                if (ai) {
                    const aiTypeLower = String(ai.type || ai.name || "").toLowerCase();
                    payload.push({
                        sourceType: "ai_system",
                        sourceId: ai.id,
                        name: ai.name,
                        componentType: aiTypeLower.includes("agent") ? "AI Agent" : "LLM Model",
                        description: ai.description || `AI System (${ai.riskLevel || "assessed"})`,
                    });
                }
            } else if (kind === "vendor") {
                const v = (ecosystem?.vendors || []).find((x: any) => x.id === id);
                if (v) {
                    payload.push({
                        sourceType: "vendor",
                        sourceId: v.id,
                        name: v.name,
                        componentType: "API",
                        description: v.description || `Third-party service (${v.criticality || "vendor"})`,
                    });
                }
            }
        }

        if (payload.length === 0) return;

        try {
            const res = await importEntitiesMutation.mutateAsync({
                threatModelId: createdModelId,
                clientId: clientId || undefined,
                entities: payload,
            });
            toast.success(`Imported ${res.importedCount} workspace component(s) onto architecture canvas`);
            setSelectedImportKeys([]);
            setImportEntitiesOpen(false);
            refetchModel();
        } catch (err: any) {
            toast.error(err?.message || "Failed to import workspace entities");
        }
    };

    const handleExport = async () => {
        try {
            if (!existingModel || !createdModelId || !clientId) return;
            const tdModel = await utils.threatModels.exportToThreatDragon.fetch({
                id: createdModelId,
                clientId,
            });

            const json = JSON.stringify(tdModel, null, 2);
            const blob = new Blob([json], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${existingModel.name.replace(/\s+/g, '_')}_threat_dragon_v2.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            toast.success(ui("modelExported"));
        } catch (e) {
            toast.error(ui("exportFailed"));
        }
    };

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const json = event.target?.result as string;
            if (json && clientId && projectId) {
                try {
                    const result: any = await importMutation.mutateAsync({
                        clientId,
                        devProjectId: projectId,
                        json
                    });
                    setCreatedModelId(result.id);
                    setArchSubstep(2);
                    await refetchModel();
                    toast.success(
                        `${ui("modelImportedSuccessfully")} (${result.importedComponents ?? 0} nodes, ${result.importedFlows ?? 0} flows, ${result.importedThreatsCount ?? 0} threats)`
                    );
                } catch (err) {
                    toast.error(ui("failedToImportModel"), { description: ui("invalidThreatDragonJson") });
                }
            }
        };
        reader.readAsText(file);
    };

    const [isCommitting, setIsCommitting] = useState(false);

    const handleCommit = async () => {
        if (!createdModelId || !clientId || !projectId) return;

        setIsCommitting(true);
        const startTime = Date.now();

        const risksToCommit = generatedRisks.filter((r: any) => r.selected);
        try {
            await commitRisksMutation.mutateAsync({
                clientId,
                devProjectId: projectId,
                threatModelId: createdModelId,
                aiSystemId: selectedAiSystemId || undefined,
                risks: risksToCommit.map((r: any) => ({
                    title: r.title,
                    description: r.description,
                    likelihood: r.likelihood,
                    impact: r.impact,
                    privacyImpact: r.source?.includes('Privacy') ||
                        r.source?.includes('LINDDUN') ||
                        r.category === 'Privacy' ||
                        existingModel?.methodology?.includes('LINDDUN') ||
                        modelBasic.methodology?.includes('LINDDUN') ||
                        !!r.privacyImpact,
                    category: r.category,
                    owaspCategory: r.owaspCategory || r.owaspLlmTag || undefined,
                    csfFunction: r.csfFunction || undefined,
                    aiRmfCategory: r.aiRmfCategory || undefined,
                    asiTag: r.asiTag || undefined,
                    ai6001Tag: r.ai6001Tag || undefined,
                    tacticId: r.tacticId || undefined,
                    techniqueId: r.techniqueId || undefined,
                    capecId: r.capecId || undefined,
                    dreadScore: typeof r.dreadScore === "number" ? r.dreadScore : undefined,
                    dread: r.dread || undefined,
                    selectedMitigations: r.selectedMitigations || [],
                    customMitigationPlan: r.customMitigationPlan
                }))
            });

            // visual delay for UX
            const elapsed = Date.now() - startTime;
            if (elapsed < 1000) {
                await new Promise(resolve => setTimeout(resolve, 1000 - elapsed));
            }

            // Invalidate queries to ensure dashboard is fresh
            await Promise.all([
                utils.projects.getProjectSecurityPosture.invalidate({ projectId, clientId }),
                utils.risks.list.invalidate({ projectId, clientId }),
                utils.threatModels.list.invalidate({ projectId, clientId }),
                utils.devProjects.getCrossModuleContext.invalidate({ clientId, devProjectId: projectId }),
                utils.devProjects.getRisks.invalidate({ clientId, devProjectId: projectId }),
                utils.devProjects.get.invalidate({ id: projectId, clientId }),
                utils.devProjects.list.invalidate({ clientId }),
            ]);

            toast.success(ui("common:common.success"), { description: ui("risksCommittedToRegister") });

            // Redirect based on active project type (captured from queries above)
            const targetRoute = isGeneralProject || enableGeneralQuery
                ? `/clients/${clientId}/projects/${projectId}`
                : `/clients/${clientId}/dev/projects/${projectId}`;

            setLocation(targetRoute);
        } catch (error: any) {
            console.error(error);
            toast.error(ui("failedToCommitRisks"));
            setIsCommitting(false);
        }
    };

    if (!project && projectId) return <div className="p-8">{ui("common:common.loading")}</div>;

    return (
        <DashboardLayout>
            <div className="space-y-8 pb-24 animate-in fade-in duration-500">
                <Breadcrumb
                    items={[
                        { label: ui("compliance:chrome.dashboard"), href: "/dashboard" },
                        { label: ui("developerProjects"), href: `/clients/${clientId}/dev/projects` },
                        { label: project?.name || "Project", href: `/clients/${clientId}/dev/projects/${projectId}` },
                        { label: ui("framework", { value1: modelBasic.methodology || "STRIDE" }) }
                    ]}
                />

                <div className="flex flex-wrap justify-between items-start gap-3">
                    <PageGuide
                        title={viewMode === 'summary' ? ui("threatModelOverview") : ui("threatModelingWizard")}
                        description={viewMode === 'summary'
                            ? ui("reviewTheCompletedAnalysisOrJumpToAny")
                            : ui("identifyArchitecturalFlawsAndSecurityRisks")}
                        rationale={ui("systematicAnalysisOfYourDesignPreventsCostlySecurity")}
                        howToUse={[
                            {
                                step: "Seed Architecture (Blueprints / Inventory / Threat Dragon)",
                                description: "Apply a reference Blueprint, pull registered Assets/AI Systems/Vendors via Import Inventory, or import an OWASP Threat Dragon v2 JSON file.",
                                targetId: "wizard-blueprints-btn",
                            },
                            {
                                step: "Add Trust Boundaries & Connect Data Flows",
                                description: "Click + Trust Boundary, drag components inside/outside zones, and drag from hover edge ports to draw encrypted or unencrypted flows.",
                                targetId: "wizard-x6-canvas",
                            },
                            {
                                step: "Inspect Elements & Run STRIDE Analysis",
                                description: "Click any canvas node to edit notes or inspect live risk badges, then run Analyze to auto-detect component threats and Trust Boundary Crossings.",
                            },
                            {
                                step: "Snapshot Evidence, Export Reports & Commit",
                                description: "Save a PNG architecture snapshot directly to the Evidence Repository, download Markdown/PDF reports, and finalize risks to the Enterprise Register.",
                            },
                        ]}
                        scenarios={[
                            {
                                title: "Detecting Trust Boundary Crossing Gaps",
                                example: "Place external clients or third-party AI APIs outside a 'Production VPC' Trust Boundary and draw flows inward—crossings and unencrypted links automatically surface in Step 2.",
                                auditTip: "Use Auto-Arrange after importing large Threat Dragon models so boundaries resize cleanly around enclosed components.",
                            },
                            {
                                title: "Generating Audit-Ready Architecture Evidence",
                                example: "Use 'Snapshot to Evidence' on the canvas toolbar and 'Report (.md)' / 'Print / PDF' at the top bar to capture both visual diagrams and STRIDE tables.",
                                auditTip: "Snapshots appear automatically under Threat Modeling inside All Attached Evidence Repository.",
                            },
                        ]}
                        integrations={[
                            {
                                name: "Application Threat Hub",
                                description: "Return to the parent application hub for Risks, Tasks, and Controls.",
                                href: `/clients/${clientId}/dev/projects/${projectId}`,
                            },
                            {
                                name: "Evidence Repository",
                                description: "PNG diagram snapshots and TM-* sign-offs are stored here for audit.",
                                href: `/clients/${clientId}/evidence`,
                            },
                            {
                                name: "Enterprise Risk Register",
                                description: "Committed risks sync bidirectionally with workspace Risk Assessments.",
                                href: `/clients/${clientId}/risks/assessments`,
                            },
                        ]}
                        resources={[
                            {
                                name: "OWASP Threat Dragon v2 JSON Schema",
                                description: "Full v2.2 round-trip compatibility for diagrams, trust boundaries, and embedded threats.",
                                href: "https://owasp.org/www-project-threat-dragon/",
                            },
                        ]}
                    />
                    {createdModelId && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="gap-1.5"
                                onClick={() => setViewMode(viewMode === 'summary' ? 'wizard' : 'summary')}
                            >
                                <LayoutTemplate className="h-3.5 w-3.5" />
                                {viewMode === 'summary' ? "Open Diagram Wizard" : "Summary Overview"}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="gap-1.5"
                                onClick={handleExportMarkdownReport}
                            >
                                <FileText className="h-3.5 w-3.5" />
                                Report (.md)
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="gap-1.5"
                                onClick={handlePrintPdfReport}
                            >
                                <Printer className="h-3.5 w-3.5" />
                                Print / PDF
                            </Button>
                        </div>
                    )}
                </div>

                {/* SUMMARY VIEW — completed models open here; jump-to-step for each stage */}
                {viewMode === 'summary' && (
                    <Card className="border-emerald-100 shadow-md">
                        <CardHeader className="bg-emerald-50/30 flex flex-row items-center justify-between space-y-0">
                            <div>
                                <CardTitle className="text-xl">{modelBasic.name}</CardTitle>
                                <CardDescription>
                                    {existingModel?.methodology} {ui("status")}
                                    <Badge variant="success" className="ml-2 bg-emerald-100 text-emerald-700 border-emerald-200">
                                        {existingModel?.status}
                                    </Badge>
                                </CardDescription>
                            </div>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setViewMode('wizard');
                                    setStep(1);
                                    if (existingModel?.components?.length) setArchSubstep(2);
                                }}
                                className="bg-blue-600 hover:bg-blue-700 text-white border-none"
                            >
                                <Pencil className="w-4 h-4 mr-2" /> {ui("editInWizard")}
                            </Button>
                        </CardHeader>
                        <CardContent className="pt-6 grid md:grid-cols-4 gap-4">
                            {[
                                { stepNo: 1, icon: Network, title: ui("architecture"), desc: ui("componentsDataFlows", { value1: existingModel?.components?.length || 0, value2: existingModel?.flows?.length || 0 }), target: 1 },
                                { stepNo: 2, icon: Search, title: ui("analysis"), desc: ui("threatsIdentified", { length: (generatedRisks.length || existingModel?.risks?.length || 0) }), target: 2 },
                                { stepNo: 3, icon: ShieldCheck, title: ui("mitigation"), desc: ui("mitigationsPlanned", { value1: generatedRisks.reduce((a: number, r: any) => a + (r.selectedMitigations?.length || 0), 0) }), target: 3 },
                                { stepNo: 4, icon: ClipboardCheck, title: ui("verificationCommit"), desc: ui("risksCommittedToRegister2", { value1: (generatedRisks.filter((r: any) => r.selected).length || existingModel?.risks?.length || 0) }), target: 4 },
                            ].map(({ stepNo, icon: Icon, title, desc, target }) => (
                                <button
                                    key={stepNo}
                                    onClick={() => {
                                        setViewMode('wizard');
                                        setStep(target);
                                        if (target === 1 && existingModel?.components?.length) {
                                            setArchSubstep(2);
                                        }
                                    }}
                                    className="text-left p-4 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
                                >
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="p-2 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-100 transition-colors">
                                            <Icon className="h-4 w-4" />
                                        </div>
                                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ui("stage")} {stepNo}</span>
                                    </div>
                                    <p className="font-bold text-slate-900">{title}</p>
                                    <p className="text-sm text-slate-500 mt-1">{desc}</p>
                                    <span className="inline-flex items-center gap-1 text-blue-600 text-sm font-semibold mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {ui("goToStage")} <ArrowRight className="h-3.5 w-3.5" />
                                    </span>
                                </button>
                            ))}
                        </CardContent>
                    </Card>
                )}

                {viewMode !== 'summary' && (
                <>
                <WorkflowDiagram currentStep={step} />

                <div className={cn("mx-auto pb-20 transition-all duration-500 ease-in-out w-full max-w-[1800px] px-4")}>
                    {/* Top Step Navigation Bar — no need to scroll to the bottom */}
                    <div
                        id="wizard-top-step-nav"
                        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs"
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            {step === 1 && archSubstep === 2 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setArchSubstep(1)}
                                    className="gap-1.5"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    Back to Scope
                                </Button>
                            )}
                            {step === 2 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setStep(1)}
                                    className="gap-1.5"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    {ui("backToArchitecture")}
                                </Button>
                            )}
                            {step === 3 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setStep(2)}
                                    className="gap-1.5"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    {ui("backToAnalysis")}
                                </Button>
                            )}
                            {step === 4 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setStep(3)}
                                    className="gap-1.5"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    {ui("backToMitigation")}
                                </Button>
                            )}
                            <span className="text-xs font-medium text-slate-500">
                                {step === 1 && archSubstep === 1 && "Step 1 of 4 · Scope & Technical Specification"}
                                {step === 1 && archSubstep === 2 && `Step 1 of 4 · ${existingModel?.components?.length || 0} components · ${existingModel?.flows?.length || 0} flows`}
                                {step === 2 && `Step 2 of 4 · ${generatedRisks.filter(r => r.selected).length} of ${generatedRisks.length} threats selected`}
                                {step === 3 && `Step 3 of 4 · ${generatedRisks.filter(r => r.selected).length} selected threats ready for mitigation`}
                                {step === 4 && `Step 4 of 4 · Review & commit ${generatedRisks.filter(r => r.selected).length} risks to Risk Register`}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {step === 1 && archSubstep === 1 && (
                                <Button
                                    id="wizard-top-next-btn"
                                    type="button"
                                    size="sm"
                                    onClick={handleCreateBasic}
                                    disabled={(!modelBasic.name && specText.trim().length < 10) || createModelMutation.isPending || generateDfdFromSpecMutation.isPending}
                                    className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                                >
                                    {(createModelMutation.isPending || generateDfdFromSpecMutation.isPending) ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            Designing Architecture DFD...
                                        </>
                                    ) : (
                                        <>
                                            Next: Architecture Canvas
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </>
                                    )}
                                </Button>
                            )}
                            {step === 1 && archSubstep === 2 && (
                                <Button
                                    id="wizard-top-next-btn"
                                    type="button"
                                    size="sm"
                                    onClick={handleGenerate}
                                    disabled={!existingModel?.components?.length}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Next: {ui("analyze")} {modelBasic.methodology || "Architecture"}
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            )}
                            {step === 2 && (
                                <Button
                                    id="wizard-top-next-btn"
                                    type="button"
                                    size="sm"
                                    onClick={() => setStep(3)}
                                    disabled={!generatedRisks.some(r => r.selected)}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                                >
                                    {ui("nextRiskMitigation")}
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            )}
                            {step === 3 && (
                                <Button
                                    id="wizard-top-next-btn"
                                    type="button"
                                    size="sm"
                                    onClick={() => setStep(4)}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                                >
                                    {ui("nextVerification")}
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            )}
                            {step === 4 && (
                                <Button
                                    id="wizard-top-next-btn"
                                    type="button"
                                    size="sm"
                                    onClick={handleCommit}
                                    disabled={isCommitting}
                                    className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
                                >
                                    {isCommitting ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            {ui("committingRisks")}
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Commit Risks to Register
                                        </>
                                    )}
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* STEP 1: ARCHITECTURE */}
                    {step === 1 && (
                        <div className="space-y-6">
                            {archSubstep === 1 ? (
                                <Card className="border-blue-100 shadow-md max-w-4xl mx-auto">
                                    <CardHeader className="bg-blue-50/30">
                                        <CardTitle className="text-xl">{ui("n1ArchitectureDefinition")}</CardTitle>
                                        <CardDescription>{ui("whatAreWeBuildingDefineTheScopeOf")}</CardDescription>
                                    </CardHeader>
                                    <CardContent className="pt-6 space-y-4">
                                        <div className="space-y-2">
                                            <Label>{ui("threatModelName")}</Label>
                                            <Input value={modelBasic.name} onChange={e => setModelBasic({ ...modelBasic, name: e.target.value })} placeholder={ui("eGCoreApiAuthenticationFlow")} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>{ui("methodology")}</Label>
                                            <Select value={modelBasic.methodology} onValueChange={v => setModelBasic({ ...modelBasic, methodology: v })}>
                                                <SelectTrigger><SelectValue placeholder={ui("selectMethodology")} /></SelectTrigger>
                                                <SelectContent className="max-h-[380px]">
                                                    {(["Core", "Enterprise & Risk", "Adversarial & Attack", "Authorization & Data", "AI & Privacy"] as const).map((groupName) => (
                                                        <React.Fragment key={groupName}>
                                                            <div className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50">
                                                                {groupName}
                                                            </div>
                                                            {THREAT_METHODOLOGY_CATALOG.filter((m) => m.group === groupName).map((m) => {
                                                                const lockedAi = isAiMethodology(m.id) && !isPremiumStatus;
                                                                return (
                                                                    <SelectItem key={m.id} value={m.id} disabled={lockedAi}>
                                                                        {m.name}{lockedAi ? " (PRO)" : ""}
                                                                    </SelectItem>
                                                                );
                                                            })}
                                                        </React.Fragment>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            {(() => {
                                                const activeDesc = getMethodologyDescriptor(modelBasic.methodology);
                                                if (!activeDesc) return null;
                                                return (
                                                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs text-slate-700 space-y-1">
                                                        <p>{activeDesc.description}</p>
                                                        <div className="flex flex-wrap gap-1">
                                                            {activeDesc.complianceFrameworks.map((fw) => (
                                                                <Badge key={fw} variant="outline" className="text-[10px] bg-white">
                                                                    {fw}
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                        {(ecosystem?.aiSystems?.length || 0) > 0 && (
                                            <div className="space-y-2">
                                                <Label className="flex items-center gap-1.5">
                                                    <Bot className="h-3.5 w-3.5 text-purple-600" />
                                                    Link Registered AI System (Optional — Syncs to EU AI Act &amp; NIST AI RMF)
                                                </Label>
                                                <Select
                                                    value={selectedAiSystemId ? String(selectedAiSystemId) : "none"}
                                                    onValueChange={(v) => setSelectedAiSystemId(v === "none" ? null : Number(v))}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select workspace AI System..." />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none">No AI System bound</SelectItem>
                                                        {(ecosystem?.aiSystems || []).map((ai: any) => (
                                                            <SelectItem key={ai.id} value={String(ai.id)}>
                                                                {ai.name} ({ai.riskLevel || "medium"} risk{ai.euAiActClass ? ` · EU AI Act: ${ai.euAiActClass}` : ""})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        )}
                                        <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/50 p-4 space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <Label className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                                                        <Sparkles className="h-4 w-4 text-indigo-600" />
                                                        AI Technical Spec → Automatic DFD Designer (Optional)
                                                    </Label>
                                                    <p className="text-xs text-slate-600 mt-0.5">
                                                        Paste an architecture spec, README, or system description—AI builds the Trust Boundaries, Components, and Data Flows onto your editable AntV X6 canvas automatically.
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {AI_DFD_SAMPLE_SPECS.map((s) => (
                                                        <Button
                                                            key={s.id}
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => {
                                                                setSpecText(s.spec);
                                                                if (!modelBasic.name.trim()) {
                                                                    setModelBasic((prev) => ({ ...prev, name: `${s.label} Threat Model` }));
                                                                }
                                                            }}
                                                            className="h-7 text-[11px] bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                                        >
                                                            Use {s.label}
                                                        </Button>
                                                    ))}
                                                </div>
                                            </div>
                                            <Textarea
                                                rows={5}
                                                value={specText}
                                                onChange={(e) => setSpecText(e.target.value)}
                                                placeholder="Paste technical architecture specs here (e.g., React SPA connects via Cloudflare WAF & API Gateway to Checkout API inside Cloud VPC, using Okta OIDC, Postgres DB, Redis Cache, Kafka, and Stripe API)..."
                                                className="bg-white text-xs font-mono"
                                            />
                                        </div>

                                        <div className="pt-4 flex justify-end gap-2">
                                            <Button
                                                onClick={handleCreateBasic}
                                                disabled={(!modelBasic.name && specText.trim().length < 10) || createModelMutation.isPending || generateDfdFromSpecMutation.isPending}
                                                className="bg-blue-600 hover:bg-blue-700"
                                            >
                                                {(createModelMutation.isPending || generateDfdFromSpecMutation.isPending) ? (
                                                    <>
                                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                        Designing Architecture DFD...
                                                    </>
                                                ) : specText.trim().length >= 10 ? (
                                                    <>
                                                        <Sparkles className="mr-2 h-4 w-4" />
                                                        Generate DFD from Spec &amp; Open Canvas
                                                        <ArrowRight className="ml-2 h-4 w-4" />
                                                    </>
                                                ) : (
                                                    <>
                                                        {ui("nextComponentDecomposition")}
                                                        <ArrowRight className="ml-2 h-4 w-4" />
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            ) : showPastaStages ? (
                                <div>
                                    <Card className="border-blue-100 shadow-md mb-4">
                                        <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50">
                                            <CardTitle className="text-xl flex items-center gap-2">
                                                <Target className="w-5 h-5 text-blue-600" />
                                                {ui("pastaMethodology7StageRiskCentricAnalysis")}
                                            </CardTitle>
                                            <CardDescription>
                                                {ui("completeTheFollowingStagesToPerformAComprehensive")}
                                            </CardDescription>
                                        </CardHeader>
                                    </Card>
                                    <PASTAStages
                                        onComplete={async (data) => {
                                            setPastaData(data);
                                            if (createdModelId && clientId) {
                                                try {
                                                    await saveMethodologyDataMutation.mutateAsync({
                                                        threatModelId: createdModelId,
                                                        clientId,
                                                        patch: { pastaData: data },
                                                    });
                                                    await refetchModel();
                                                } catch (e) {
                                                    console.error("Failed to persist PASTA stages:", e);
                                                }
                                            }
                                            setShowPastaStages(false);
                                            setArchSubstep(2);
                                            toast.success(ui("pastaAnalysisCompleteProceedingToArchitectureDecomposition"));
                                        }}
                                        initialData={pastaData || undefined}
                                        components={existingModel?.components || []}
                                    />
                                </div>
                            ) : (
                                <Card className="border-blue-100 shadow-md h-full flex flex-col">
                                    <Dialog open={!!editingFlow} onOpenChange={() => setEditingFlow(null)}>
                                        <DialogContent>
                                            <DialogHeader>
                                                <DialogTitle>{ui("editFlow")}</DialogTitle>
                                                <DialogDescription>
                                                    {ui("modifyThePropertiesOfThisDataFlow")}
                                                </DialogDescription>
                                            </DialogHeader>
                                            {editingFlow && (
                                                <div className="grid gap-4 py-4">
                                                    <div className="grid grid-cols-4 items-center gap-4">
                                                        <Label htmlFor="protocol" className="text-right">
                                                            {ui("protocol")}
                                                        </Label>
                                                        <Input
                                                            id="protocol"
                                                            value={editingFlow.protocol || ""}
                                                            onChange={(e) => setEditingFlow({ ...editingFlow, protocol: e.target.value })}
                                                            className="col-span-3"
                                                        />
                                                    </div>
                                                    <div className="grid grid-cols-4 items-center gap-4">
                                                        <Label htmlFor="description" className="text-right">
                                                            {ui("common:common.description")}
                                                        </Label>
                                                        <Input
                                                            id="description"
                                                            value={editingFlow.description || ""}
                                                            onChange={(e) => setEditingFlow({ ...editingFlow, description: e.target.value })}
                                                            className="col-span-3"
                                                        />
                                                    </div>
                                                    <div className="grid grid-cols-4 items-center gap-4">
                                                        <Label htmlFor="isEncrypted" className="text-right">
                                                            {ui("encrypted")}
                                                        </Label>
                                                        <Checkbox
                                                            id="isEncrypted"
                                                            checked={editingFlow.isEncrypted}
                                                            onCheckedChange={(checked) => setEditingFlow({ ...editingFlow, isEncrypted: !!checked })}
                                                            className="col-span-3"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                            <DialogFooter>
                                                <Button variant="outline" onClick={() => setEditingFlow(null)}>{ui("common:common.cancel")}</Button>
                                                <Button onClick={handleUpdateFlow}>{ui("saveChanges")}</Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                    <CardHeader className="bg-blue-50/30 shrink-0">
                                        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
                                            <div>
                                                <CardTitle className="text-xl">{ui("systemArchitectureCanvas")}</CardTitle>
                                                <CardDescription>{ui("dragComponentsToArrangeHoverOverAComponent")}</CardDescription>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {/* Hidden File Input for Import */}
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    className="hidden"
                                                    accept=".json"
                                                    onChange={handleFileChange}
                                                />
                                                <Button size="sm" variant="outline" className="gap-2" onClick={handleImportClick}>
                                                    <Upload size={14} /> {ui("common:common.import")}
                                                </Button>
                                                <Button size="sm" variant="outline" className="gap-2" onClick={handleExport}>
                                                    <Download size={14} /> {ui("common:common.export")}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-1.5 border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                                                    onClick={() => setImportEntitiesOpen(true)}
                                                >
                                                    <Link2 size={14} />
                                                    Import Inventory
                                                </Button>
                                                <Button
                                                    id="wizard-ai-dfd-btn"
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-1.5 border-purple-300 bg-purple-50 text-purple-800 hover:bg-purple-100"
                                                    onClick={() => setAiDfdOpen(true)}
                                                >
                                                    <Sparkles size={14} />
                                                    AI Spec → DFD
                                                </Button>
                                                <Button
                                                    id="wizard-blueprints-btn"
                                                    size="sm"
                                                    variant="outline"
                                                    className="gap-1.5 border-sky-200 bg-sky-50/70 text-sky-700 hover:bg-sky-100"
                                                    onClick={() => setBlueprintsOpen(true)}
                                                >
                                                    <LayoutTemplate size={14} />
                                                    Blueprints
                                                </Button>
                                                {(modelBasic.methodology === "PASTA" || modelBasic.methodology === "COMBINED") && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="gap-1.5 border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100"
                                                        onClick={() => setShowPastaStages(true)}
                                                    >
                                                        <Target size={14} />
                                                        7-Stage PASTA
                                                    </Button>
                                                )}

                                                <Dialog open={aiDfdOpen} onOpenChange={setAiDfdOpen}>
                                                    <DialogContent className="sm:max-w-[740px] max-h-[88vh] overflow-y-auto bg-white">
                                                        <DialogHeader>
                                                            <DialogTitle className="flex items-center gap-2">
                                                                <Sparkles className="h-5 w-5 text-purple-600" />
                                                                AI Technical Spec → Editable Data Flow Diagram
                                                            </DialogTitle>
                                                            <DialogDescription>
                                                                Paste your system architecture, RFC, or README below. GRCompliance extracts Trust Boundaries, Components, and Encrypted/Unencrypted Data Flows onto the AntV X6 canvas for you to refine.
                                                            </DialogDescription>
                                                        </DialogHeader>
                                                        <div className="space-y-4 py-2">
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <span className="text-[11px] font-semibold text-slate-500 mr-1">Sample Specs:</span>
                                                                {AI_DFD_SAMPLE_SPECS.map((s) => (
                                                                    <Button
                                                                        key={s.id}
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => {
                                                                            setSpecText(s.spec);
                                                                            setSpecPreview(null);
                                                                        }}
                                                                        className="h-7 text-[11px]"
                                                                    >
                                                                        {s.label}
                                                                    </Button>
                                                                ))}
                                                            </div>
                                                            <Textarea
                                                                rows={7}
                                                                value={specText}
                                                                onChange={(e) => setSpecText(e.target.value)}
                                                                placeholder="Describe components, trust zones, authentication, APIs, databases, third-party services, or AI pipelines..."
                                                                className="text-xs font-mono"
                                                            />
                                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                                                    <Checkbox
                                                                        checked={replaceWithSpecDfd}
                                                                        onCheckedChange={(v) => setReplaceWithSpecDfd(Boolean(v))}
                                                                    />
                                                                    <span>Replace existing canvas components &amp; flows</span>
                                                                </label>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    disabled={specText.trim().length < 10 || generateDfdFromSpecMutation.isPending}
                                                                    onClick={handlePreviewDfdFromSpec}
                                                                    className="bg-purple-700 hover:bg-purple-800 text-white gap-1.5"
                                                                >
                                                                    {generateDfdFromSpecMutation.isPending ? (
                                                                        <>
                                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                                            Designing Architecture...
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Sparkles className="h-3.5 w-3.5" />
                                                                            Analyze Spec &amp; Preview DFD
                                                                        </>
                                                                    )}
                                                                </Button>
                                                            </div>

                                                            {specPreview && (
                                                                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                                        <div>
                                                                            <p className="text-sm font-bold text-slate-900">
                                                                                Architecture Preview ({specPreview.components.length} Nodes · {specPreview.flows.length} Flows)
                                                                            </p>
                                                                            <p className="text-xs text-slate-600">{specPreview.summary}</p>
                                                                        </div>
                                                                        <div className="flex items-center gap-1.5">
                                                                            <Badge variant="outline" className="bg-white text-[10px]">
                                                                                {specPreview.engine === "llm" ? `AI: ${specPreview.providerModel}` : "Architecture Spec Parser"}
                                                                            </Badge>
                                                                            <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-[10px]">
                                                                                {specPreview.suggestedMethodology}
                                                                            </Badge>
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex flex-wrap gap-1.5">
                                                                        {specPreview.components.map((c) => (
                                                                            <Badge
                                                                                key={c.tempId}
                                                                                variant="outline"
                                                                                className={
                                                                                    c.type === "Trust Boundary"
                                                                                        ? "bg-amber-50 text-amber-800 border-amber-300 text-[11px]"
                                                                                        : "bg-white text-slate-800 text-[11px]"
                                                                                }
                                                                            >
                                                                                {c.name} ({c.type})
                                                                            </Badge>
                                                                        ))}
                                                                    </div>

                                                                    <div className="space-y-1 max-h-36 overflow-y-auto">
                                                                        {specPreview.flows.map((f, fIdx) => {
                                                                            const sName = specPreview.components.find((c) => c.tempId === f.sourceTempId)?.name || f.sourceTempId;
                                                                            const tName = specPreview.components.find((c) => c.tempId === f.targetTempId)?.name || f.targetTempId;
                                                                            return (
                                                                                <div key={fIdx} className="flex items-center justify-between text-[11px] bg-white rounded border border-slate-200 px-2.5 py-1">
                                                                                    <span className="font-medium text-slate-800">
                                                                                        {sName} → {tName}
                                                                                    </span>
                                                                                    <span className={f.isEncrypted ? "text-emerald-700 font-semibold" : "text-rose-600 font-semibold"}>
                                                                                        {f.protocol} ({f.isEncrypted ? "Encrypted" : "Unencrypted!"})
                                                                                    </span>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>

                                                                    <div className="flex justify-end pt-1">
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            disabled={applyBlueprintMutation.isPending}
                                                                            onClick={handleApplySpecDfdToCanvas}
                                                                            className="bg-[#1C4D8D] hover:bg-[#163d70] text-white gap-1.5"
                                                                        >
                                                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                                                            {applyBlueprintMutation.isPending ? "Applying..." : "Apply to Editable Canvas"}
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </DialogContent>
                                                </Dialog>

                                                <Dialog open={blueprintsOpen} onOpenChange={setBlueprintsOpen}>
                                                    <DialogContent className="sm:max-w-[680px] max-h-[85vh] overflow-y-auto bg-white">
                                                        <DialogHeader>
                                                            <DialogTitle>Architecture Threat Modeling Blueprints</DialogTitle>
                                                            <DialogDescription>
                                                                Drop a production-grade reference architecture (with Trust Boundaries, typed components, and encrypted flows) directly onto your canvas.
                                                            </DialogDescription>
                                                        </DialogHeader>
                                                        <div className="space-y-3 py-2">
                                                            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                                                                <Checkbox
                                                                    checked={replaceWithBlueprint}
                                                                    onCheckedChange={(v) => setReplaceWithBlueprint(Boolean(v))}
                                                                />
                                                                <span>Replace existing diagram components &amp; flows before applying</span>
                                                            </label>
                                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                                {THREAT_MODEL_BLUEPRINTS.map((bp) => (
                                                                    <div key={bp.id} className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition-colors">
                                                                        <div className="space-y-1.5">
                                                                            <div className="flex items-center justify-between gap-2">
                                                                                <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200">
                                                                                    {bp.category}
                                                                                </Badge>
                                                                                <span className="text-[11px] text-slate-400">
                                                                                    {bp.components.length} nodes · {bp.flows.length} flows
                                                                                </span>
                                                                            </div>
                                                                            <h4 className="font-semibold text-sm text-slate-900">{bp.name}</h4>
                                                                            <p className="text-xs text-slate-500 leading-relaxed">{bp.description}</p>
                                                                        </div>
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            disabled={applyBlueprintMutation.isPending}
                                                                            onClick={() => handleApplyBlueprint(bp)}
                                                                            className="mt-3 w-full bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                                        >
                                                                            Apply Blueprint
                                                                        </Button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </DialogContent>
                                                </Dialog>

                                                <Dialog open={importEntitiesOpen} onOpenChange={setImportEntitiesOpen}>
                                                    <DialogContent className="sm:max-w-[600px] max-h-[82vh] overflow-y-auto bg-white">
                                                        <DialogHeader>
                                                            <DialogTitle>Import Workspace Inventory onto Architecture Canvas</DialogTitle>
                                                            <DialogDescription>
                                                                Select registered Enterprise Assets, AI Systems, or Vendors to place directly into your DFD architecture diagram.
                                                            </DialogDescription>
                                                        </DialogHeader>
                                                        <div className="space-y-4 py-2">
                                                            {[
                                                                { title: "Enterprise Assets", kind: "asset", icon: Server, items: ecosystem?.assets || [], sub: (x: any) => x.type || x.criticality || "Asset" },
                                                                { title: "AI Systems", kind: "ai_system", icon: Bot, items: ecosystem?.aiSystems || [], sub: (x: any) => x.riskLevel || x.type || "AI System" },
                                                                { title: "Third-Party Vendors", kind: "vendor", icon: Building2, items: ecosystem?.vendors || [], sub: (x: any) => x.criticality || "Vendor" },
                                                            ].map((group) => (
                                                                <div key={group.kind} className="space-y-2">
                                                                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                                                                        <group.icon className="h-3.5 w-3.5" />
                                                                        {group.title} ({group.items.length})
                                                                    </h4>
                                                                    {group.items.length === 0 ? (
                                                                        <p className="text-xs text-slate-400 italic pl-1">None registered in this workspace yet.</p>
                                                                    ) : (
                                                                        <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                                                                            {group.items.map((item: any) => {
                                                                                const key = `${group.kind}:${item.id}`;
                                                                                const checked = selectedImportKeys.includes(key);
                                                                                return (
                                                                                    <label key={key} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer">
                                                                                        <span className="flex items-center gap-2.5 truncate">
                                                                                            <Checkbox
                                                                                                checked={checked}
                                                                                                onCheckedChange={(v) => {
                                                                                                    setSelectedImportKeys((prev) =>
                                                                                                        v ? [...prev, key] : prev.filter((k) => k !== key)
                                                                                                    );
                                                                                                }}
                                                                                            />
                                                                                            <span className="font-medium text-slate-800 truncate">{item.name}</span>
                                                                                        </span>
                                                                                        <Badge variant="outline" className="text-[11px] shrink-0">{group.sub(item)}</Badge>
                                                                                    </label>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <DialogFooter>
                                                            <Button variant="outline" onClick={() => setImportEntitiesOpen(false)}>Cancel</Button>
                                                            <Button
                                                                disabled={selectedImportKeys.length === 0 || importEntitiesMutation.isPending}
                                                                onClick={handleImportWorkspaceEntities}
                                                                className="bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                            >
                                                                {importEntitiesMutation.isPending ? "Importing..." : `Add ${selectedImportKeys.length} to Canvas`}
                                                            </Button>
                                                        </DialogFooter>
                                                    </DialogContent>
                                                </Dialog>

                                                <div className="h-6 w-px bg-slate-200 mx-2" />

                                                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border shrink-0">
                                                    <Input
                                                        value={newComp.name}
                                                        onChange={e => setNewComp({ ...newComp, name: e.target.value })}
                                                        placeholder={ui("common:common.name")}
                                                        className="h-8 w-36 min-w-[130px] border-none bg-transparent shadow-none"
                                                    />
                                                    <Select value={newComp.type} onValueChange={v => setNewComp({ ...newComp, type: v })}>
                                                        <SelectTrigger className="h-8 w-44 border-none bg-white shadow-sm"><SelectValue placeholder={ui("common:common.type")} /></SelectTrigger>
                                                        <SelectContent className="max-h-[300px]">
                                                            {Object.entries(COMPONENT_GROUPS).map(([group, types]) => (
                                                                <React.Fragment key={group}>
                                                                    <div className="px-2 py-1.5 text-xs font-semibold text-slate-500 bg-slate-50">{group}</div>
                                                                    {types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                                                                </React.Fragment>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <Button size="sm" onClick={handleAddComponent} disabled={!newComp.name || !newComp.type}>
                                                        <Plus className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <div id="wizard-x6-canvas" className="flex flex-1 min-h-[880px]">
                                        <ThreatDragonX6Canvas
                                            ref={x6Ref}
                                            components={existingModel?.components || []}
                                            flows={existingModel?.flows || []}
                                            riskStatsByComponent={riskStatsByComponent}
                                            onMoveOrResizeComponent={handleMoveOrResizeComponent}
                                            onBatchUpdatePositions={handleBatchUpdatePositions}
                                            onConnectComponents={handleDirectConnect}
                                            onEditFlow={(flow) => setEditingFlow(flow)}
                                            onSelectComponent={handleSelectInspector}
                                            onRemoveComponent={handleRemoveComponent}
                                            onRemoveFlow={handleRemoveFlow}
                                            onAddBoundaryQuick={handleAddBoundaryQuick}
                                            onAutoArrange={handleAutoArrange}
                                            onSaveSnapshot={handleSaveSnapshot}
                                            savingSnapshot={saveSnapshotMutation.isPending}
                                        />

                                        {/* Side Inspector Drawer for selected Component / Trust Boundary */}
                                        {inspectorComp && (
                                            <aside className="w-80 shrink-0 border-l border-slate-200 bg-white p-4 flex flex-col gap-4 overflow-y-auto">
                                                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <Shield className="h-4 w-4 text-indigo-600" />
                                                        <h4 className="text-sm font-semibold text-slate-900">
                                                            Element Inspector
                                                        </h4>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-7 w-7"
                                                        onClick={() => setInspectorComp(null)}
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                </div>

                                                <form onSubmit={handleSaveInspector} className="space-y-3">
                                                    <div className="space-y-1">
                                                        <Label className="text-xs">Name</Label>
                                                        <Input
                                                            value={inspectorForm.name}
                                                            onChange={(e) => setInspectorForm({ ...inspectorForm, name: e.target.value })}
                                                            className="h-8 text-sm"
                                                            required
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <Label className="text-xs">Type</Label>
                                                        <Select
                                                            value={inspectorForm.type}
                                                            onValueChange={(v) => setInspectorForm({ ...inspectorForm, type: v })}
                                                        >
                                                            <SelectTrigger className="h-8 text-xs">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent className="max-h-[260px]">
                                                                {Object.entries(COMPONENT_GROUPS).map(([group, types]) => (
                                                                    <React.Fragment key={group}>
                                                                        <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 bg-slate-50">
                                                                            {group}
                                                                        </div>
                                                                        {types.map((t) => (
                                                                            <SelectItem key={t} value={t} className="text-xs">
                                                                                {t}
                                                                            </SelectItem>
                                                                        ))}
                                                                    </React.Fragment>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>

                                                    {parseComponentMeta({ type: inspectorForm.type }).isBoundary && (
                                                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-2.5">
                                                            <div className="space-y-1 col-span-2">
                                                                <Label className="text-[11px]">Trust Zone Label</Label>
                                                                <Input
                                                                    value={inspectorForm.zone}
                                                                    onChange={(e) => setInspectorForm({ ...inspectorForm, zone: e.target.value })}
                                                                    className="h-7 text-xs bg-white"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <Label className="text-[11px]">Width (px)</Label>
                                                                <Input
                                                                    type="number"
                                                                    min={180}
                                                                    value={inspectorForm.width}
                                                                    onChange={(e) => setInspectorForm({ ...inspectorForm, width: Number(e.target.value) })}
                                                                    className="h-7 text-xs bg-white"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <Label className="text-[11px]">Height (px)</Label>
                                                                <Input
                                                                    type="number"
                                                                    min={130}
                                                                    value={inspectorForm.height}
                                                                    onChange={(e) => setInspectorForm({ ...inspectorForm, height: Number(e.target.value) })}
                                                                    className="h-7 text-xs bg-white"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="space-y-1">
                                                        <Label className="text-xs">Architecture Notes</Label>
                                                        <Textarea
                                                            rows={3}
                                                            value={inspectorForm.description}
                                                            onChange={(e) => setInspectorForm({ ...inspectorForm, description: e.target.value })}
                                                            placeholder="Trust assumptions, auth mechanism, data stored..."
                                                            className="text-xs"
                                                        />
                                                    </div>

                                                    <div className="flex gap-2 pt-1">
                                                        <Button
                                                            type="submit"
                                                            size="sm"
                                                            disabled={updateComponentPosMutation.isPending}
                                                            className="flex-1 h-8 text-xs bg-[#1C4D8D] hover:bg-[#163d70] text-white"
                                                        >
                                                            Save Element
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs text-rose-600 hover:bg-rose-50 border-rose-200"
                                                            onClick={() => {
                                                                handleRemoveComponent(inspectorComp.id);
                                                                setInspectorComp(null);
                                                            }}
                                                        >
                                                            Delete
                                                        </Button>
                                                    </div>
                                                </form>

                                                <div className="border-t border-slate-100 pt-3 space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-xs font-semibold text-slate-700">
                                                            Associated Threats
                                                        </span>
                                                        {riskStatsByComponent[String(inspectorComp.name || "").trim().toLowerCase()] && (
                                                            <Badge variant="outline" className="text-[10px]">
                                                                {riskStatsByComponent[String(inspectorComp.name || "").trim().toLowerCase()].open} open
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                                        {(generatedRisks.length > 0 ? generatedRisks : existingModel?.risks || [])
                                                            .filter((r: any) => {
                                                                const key = String(inspectorComp.name || "").trim().toLowerCase();
                                                                const cn = String(r.componentName || "").trim().toLowerCase();
                                                                return cn === key || String(r.title || "").toLowerCase().includes(key);
                                                            })
                                                            .slice(0, 6)
                                                            .map((r: any, idx: number) => (
                                                                <div key={idx} className="rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs">
                                                                    <div className="font-medium text-slate-800">{r.title}</div>
                                                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                                                        {r.category || r.threatCategory || "STRIDE"} · {r.status || "identified"}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                    </div>
                                                </div>
                                            </aside>
                                        )}
                                    </div>
                                    <CardFooter className="pt-4 border-t bg-slate-50 flex justify-between items-center">
                                        <div className="text-xs text-slate-500">
                                            {existingModel?.components?.length || 0} {ui("components2")} {existingModel?.flows?.length || 0} {ui("flows")}
                                        </div>
                                        <Button
                                            onClick={handleGenerate}
                                            disabled={!existingModel?.components?.length}
                                            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-100"
                                        >
                                            <Sparkles className="mr-2 h-4 w-4" />
                                            {ui("analyze")} {modelBasic.methodology || "Architecture"}
                                        </Button>
                                    </CardFooter>
                                </Card>
                            )}

                            {/* Interactive Specialized Methodology Workbenches (Attack Trees & Trike CRUD) */}
                            {archSubstep === 2 && !showPastaStages && (modelBasic.methodology === "ATTACK_TREES" || modelBasic.methodology === "PASTA" || modelBasic.methodology === "COMBINED") && createdModelId && (
                                <AttackTreeBuilder
                                    modelName={modelBasic.name || existingModel?.name || "System"}
                                    components={existingModel?.components || []}
                                    initialTree={(existingModel as any)?.methodologyData?.attackTree || null}
                                    saving={saveMethodologyDataMutation.isPending}
                                    onSave={async (tree: AttackTreeData) => {
                                        if (!clientId || !createdModelId) return;
                                        await saveMethodologyDataMutation.mutateAsync({
                                            threatModelId: createdModelId,
                                            clientId,
                                            patch: { attackTree: tree },
                                        });
                                        await refetchModel();
                                        toast.success("Attack Tree saved to threat model!");
                                    }}
                                />
                            )}

                            {archSubstep === 2 && !showPastaStages && modelBasic.methodology === "TRIKE" && createdModelId && (
                                <TrikeCrudMatrix
                                    components={existingModel?.components || []}
                                    initialMatrix={(existingModel as any)?.methodologyData?.trikeMatrix || null}
                                    saving={saveMethodologyDataMutation.isPending}
                                    onSave={async (matrix: TrikeMatrixData) => {
                                        if (!clientId || !createdModelId) return;
                                        await saveMethodologyDataMutation.mutateAsync({
                                            threatModelId: createdModelId,
                                            clientId,
                                            patch: { trikeMatrix: matrix },
                                        });
                                        await refetchModel();
                                        toast.success("Trike CRUD Matrix saved!");
                                    }}
                                />
                            )}
                        </div>
                    )}

                    {/* STEP 2: ANALYSIS */}
                    {step === 2 && (
                        <Card className="border-blue-100 shadow-md">
                            <CardHeader className="bg-blue-50/30">
                                <CardTitle className="text-xl">{ui("n2ThreatAnalysis")}</CardTitle>
                                <CardDescription>{ui("whatCanGoWrongAnalysisIdentifiesPotentialThreats")}</CardDescription>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-6">
                                <div className="space-y-4">
                                    {generatedRisks.map((risk, idx) => (
                                        <div key={idx} className={cn("p-4 border rounded-xl transition-all", risk.selected ? "border-blue-200 bg-blue-50/20 ring-1 ring-blue-100" : "opacity-50 grayscale")}>
                                            <div className="flex items-start gap-4">
                                                <Checkbox checked={risk.selected} onCheckedChange={c => {
                                                    const n = [...generatedRisks];
                                                    n[idx].selected = !!c;
                                                    setGeneratedRisks(n);
                                                }} className="mt-1" />
                                                <div className="flex-1">
                                                    <div className="flex justify-between items-center">
                                                        <h4 className="font-bold text-slate-900">{risk.title}</h4>
                                                        <div className="flex items-center gap-2">
                                                            {risk.source === 'OWASP Intelligence Advisor' && (
                                                                <TooltipProvider>
                                                                    <Tooltip delayDuration={200}>
                                                                        <TooltipTrigger asChild>
                                                                            <Badge className="bg-amber-100 text-amber-700 border-amber-200 cursor-help">
                                                                                <Sparkles className="w-3 h-3 mr-1" />
                                                                                {ui("owaspIntelligence")}
                                                                            </Badge>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent
                                                                            side="top"
                                                                            align="start"
                                                                            sideOffset={8}
                                                                            className="max-w-[400px] p-4 bg-amber-50 border-amber-200 text-amber-900 shadow-xl z-[100]"
                                                                        >
                                                                            <div className="space-y-2">
                                                                                <p className="font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider">
                                                                                    <Sparkles className="w-3 h-3" />
                                                                                    {ui("advisorIntelligenceDetails")}
                                                                                </p>
                                                                                <div className="text-sm leading-relaxed whitespace-pre-wrap mt-2 text-amber-900/90">
                                                                                    {risk.mitigations?.[0] || ui("detailedSecurityGuidanceFromOwaspFrameworkIntelligence")}
                                                                                </div>
                                                                            </div>
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                </TooltipProvider>
                                                            )}
                                                            {risk.source?.includes('LINDDUN') && (
                                                                <Badge className="bg-teal-100 text-teal-700 border-teal-200">
                                                                    <EyeOff className="w-3 h-3 mr-1" />
                                                                    {ui("linddunPrivacy2")}
                                                                </Badge>
                                                            )}
                                                            {(risk.owaspLlmTag || risk.asiTag || risk.atlasTechnique) && (
                                                                <Badge className="bg-purple-100 text-purple-800 border-purple-200">
                                                                    <Bot className="w-3 h-3 mr-1" />
                                                                    {risk.asiTag || risk.owaspLlmTag || risk.atlasTechnique}
                                                                </Badge>
                                                            )}
                                                            {risk.aiRmfCategory && (
                                                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                                                                    AI RMF: {risk.aiRmfCategory}
                                                                </Badge>
                                                            )}
                                                            {(risk.techniqueId || risk.capecId) && (
                                                                <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-[10px]">
                                                                    {[risk.techniqueId, risk.capecId].filter(Boolean).join(" / ")}
                                                                </Badge>
                                                            )}
                                                            {typeof risk.dreadScore === "number" && (
                                                                <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-200 text-[10px]">
                                                                    DREAD {risk.dreadScore}/10
                                                                </Badge>
                                                            )}
                                                            <Badge variant="outline" className="bg-white">{risk.category}</Badge>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 w-7 p-0 ml-1 rounded-full hover:bg-slate-100"
                                                                onClick={() => {
                                                                    const n = [...generatedRisks];
                                                                    n[idx].expanded = !n[idx].expanded;
                                                                    setGeneratedRisks(n);
                                                                }}
                                                            >
                                                                {risk.expanded ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                    <p className="text-sm text-slate-600 mt-2">{risk.description}</p>

                                                    {risk.expanded && (
                                                        <div className="mt-3 p-4 bg-slate-50 border border-slate-200/60 rounded-xl text-sm text-slate-700 leading-relaxed animate-in slide-in-from-top-2 shadow-sm">
                                                            <div className="font-bold mb-2 flex items-center gap-2 text-slate-800 text-xs uppercase tracking-wide">
                                                                <Info size={14} className="text-blue-600" />
                                                                {ui("detailedThreatExplanation")}
                                                            </div>
                                                            {risk.explanation || risk.description || ui("noAdditionalDetailedExplanationIsAvailableForThis")}
                                                        </div>
                                                    )}

                                                    {risk.selected && (
                                                        <div className="flex gap-6 mt-4 p-3 bg-white/50 rounded-lg border border-white/50 shadow-inner">
                                                            <div className="space-y-1">
                                                                <Label className="text-[10px] uppercase font-bold text-slate-400">{ui("risk:likelihood.title")}</Label>
                                                                <div className="flex gap-1">
                                                                    {[1, 2, 3, 4, 5].map(v => (
                                                                        <button
                                                                            key={v}
                                                                            onClick={() => {
                                                                                const n = [...generatedRisks];
                                                                                n[idx].likelihood = v;
                                                                                setGeneratedRisks(n);
                                                                            }}
                                                                            className={cn("h-6 w-8 rounded flex items-center justify-center text-[10px] font-bold transition-all", risk.likelihood === v ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-400 hover:bg-slate-200")}
                                                                        >{v}</button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <Label className="text-[10px] uppercase font-bold text-slate-400">{ui("risk:impact.title")}</Label>
                                                                <div className="flex gap-1">
                                                                    {[1, 2, 3, 4, 5].map(v => (
                                                                        <button
                                                                            key={v}
                                                                            onClick={() => {
                                                                                const n = [...generatedRisks];
                                                                                n[idx].impact = v;
                                                                                setGeneratedRisks(n);
                                                                            }}
                                                                            className={cn("h-6 w-8 rounded flex items-center justify-center text-[10px] font-bold transition-all", risk.impact === v ? "bg-red-500 text-white" : "bg-slate-100 text-slate-400 hover:bg-slate-200")}
                                                                        >{v}</button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                            <div className="ml-auto text-right">
                                                                <div className="text-[10px] uppercase font-bold text-slate-400">{ui("initialScore")}</div>
                                                                <div className="text-xl font-black text-slate-900">{risk.likelihood * risk.impact}</div>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {risk.selected && (risk.dread || modelBasic.methodology === "STRIDE_DREAD") && (() => {
                                                        const d = risk.dread || defaultDreadForCategory(risk.category, risk.likelihood, risk.impact);
                                                        const metrics = computeDreadMetrics(d);
                                                        const updateDreadField = (field: "damage" | "reproducibility" | "exploitability" | "affectedUsers" | "discoverability", val: number) => {
                                                            const nextDread = { ...d, [field]: Math.max(1, Math.min(10, val)) };
                                                            const nextMetrics = computeDreadMetrics(nextDread);
                                                            const n = [...generatedRisks];
                                                            n[idx].dread = nextDread;
                                                            n[idx].dreadScore = nextMetrics.average;
                                                            n[idx].likelihood = nextMetrics.likelihood;
                                                            n[idx].impact = nextMetrics.impact;
                                                            setGeneratedRisks(n);
                                                        };
                                                        return (
                                                            <div className="mt-2 p-3 rounded-lg border border-sky-100 bg-sky-50/40 grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                                                                {([
                                                                    ["damage", "Damage"],
                                                                    ["reproducibility", "Reprod."],
                                                                    ["exploitability", "Exploit."],
                                                                    ["affectedUsers", "Affected"],
                                                                    ["discoverability", "Discover."],
                                                                ] as const).map(([key, label]) => (
                                                                    <div key={key} className="space-y-1">
                                                                        <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                                                                            <span>{label}</span>
                                                                            <span>{d[key]}/10</span>
                                                                        </div>
                                                                        <input
                                                                            type="range"
                                                                            min={1}
                                                                            max={10}
                                                                            value={d[key]}
                                                                            onChange={(e) => updateDreadField(key, Number(e.target.value))}
                                                                            className="w-full accent-sky-600 cursor-pointer"
                                                                        />
                                                                    </div>
                                                                ))}
                                                                <div className="text-right">
                                                                    <div className="text-[10px] font-bold uppercase text-sky-700">DREAD Avg</div>
                                                                    <div className="text-sm font-black text-sky-900">{metrics.average} ({metrics.band})</div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="pt-6 border-t flex justify-between">
                                    <Button variant="outline" onClick={() => setStep(1)}>{ui("backToArchitecture")}</Button>
                                    <Button onClick={() => setStep(3)} disabled={!generatedRisks.some(r => r.selected)}>{ui("nextRiskMitigation")} <ArrowRight className="ml-2 h-4 w-4" /></Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* STEP 3: MITIGATION */}
                    {step === 3 && (
                        <Card className="border-blue-100 shadow-md">
                            <CardHeader className="bg-blue-50/30">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <CardTitle className="text-xl">{ui("n3RiskMitigation")}</CardTitle>
                                        <CardDescription>{ui("whatCanWeDoAboutItSelectSpecific")}</CardDescription>
                                    </div>
                                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 flex items-center gap-1.5 py-1 px-2.5">
                                        <Database className="h-3.5 w-3.5" />
                                        {ui("asvsV50DatabaseConnected")}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-6">
                                <div className="space-y-6">
                                    {generatedRisks.filter(r => r.selected).map((risk, idx) => (
                                        <div key={idx} className="p-6 border rounded-2xl bg-white shadow-sm hover:shadow-md transition-all border-slate-100">
                                            <div className="flex justify-between items-start mb-6">
                                                <div>
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <ShieldAlert className="h-4 w-4 text-amber-500" />
                                                        <h4 className="font-extrabold text-slate-900">{risk.title}</h4>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2">
                                                        <Badge variant="secondary" className="bg-blue-50 text-blue-700 rounded-md py-0">{risk.category}</Badge>
                                                        <Badge variant="outline" className="text-[10px] uppercase tracking-tighter">{risk.componentName}</Badge>
                                                        {risk.aiRmfCategory && (
                                                            <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-[10px]">
                                                                NIST AI RMF: {risk.aiRmfCategory}
                                                            </Badge>
                                                        )}
                                                        {(risk.asiTag || risk.owaspLlmTag || risk.atlasTechnique) && (
                                                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                                                                {risk.asiTag || risk.owaspLlmTag || risk.atlasTechnique}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{ui("severity")}</div>
                                                    <div className={cn("text-2xl font-black", (risk.likelihood * risk.impact) >= 15 ? "text-red-500" : "text-amber-500")}>
                                                        {risk.likelihood * risk.impact}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                                                <Label className="text-xs font-black text-slate-500 uppercase flex items-center gap-2">
                                                    <ShieldCheck className="h-3 w-3" /> {ui("recommendedStrategies")}
                                                </Label>
                                                <div className="flex flex-wrap gap-2">
                                                    {risk.mitigations?.map((m: string) => {
                                                        const isSelected = risk.selectedMitigations?.includes(m);
                                                        return (
                                                            <button
                                                                key={m}
                                                                onClick={() => {
                                                                    const n = [...generatedRisks];
                                                                    const current = n[n.indexOf(risk)].selectedMitigations || [];
                                                                    if (current.includes(m)) {
                                                                        n[n.indexOf(risk)].selectedMitigations = current.filter((x: string) => x !== m);
                                                                    } else {
                                                                        n[n.indexOf(risk)].selectedMitigations = [...current, m];
                                                                    }
                                                                    setGeneratedRisks(n);
                                                                }}
                                                                className={cn(
                                                                    "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-2",
                                                                    isSelected ? "bg-blue-600 border-blue-600 text-white shadow-md scale-105" : "bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50"
                                                                )}
                                                            >
                                                                {isSelected && <CheckCircle2 className="h-3 w-3" />}
                                                                {m}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <div className="mt-4 space-y-3">
                                                    <div className="flex justify-between items-center bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                                                        <div
                                                            className="flex items-center gap-2 cursor-pointer group"
                                                            onClick={() => {
                                                                const n = [...generatedRisks];
                                                                n[idx].planExpanded = !n[idx].planExpanded;
                                                                setGeneratedRisks(n);
                                                            }}
                                                        >
                                                            <div className="bg-white p-1 rounded-md border border-slate-200 group-hover:border-indigo-300 transition-colors">
                                                                {risk.planExpanded ? <ChevronUp className="h-3 w-3 text-indigo-600" /> : <ChevronDown className="h-3 w-3 text-slate-400" />}
                                                            </div>
                                                            <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest cursor-pointer group-hover:text-indigo-600 transition-colors">
                                                                {risk.customMitigationPlan ? ui("aiMitigationPlan") : ui("generateCustomPlan")}
                                                            </Label>
                                                            {risk.customMitigationPlan && (
                                                                <Badge variant="outline" className="text-[8px] h-4 bg-white text-indigo-600 border-indigo-100">{ui("aiGenerated")}</Badge>
                                                            )}
                                                        </div>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-[10px] gap-1.5 border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 shadow-sm"
                                                            onClick={async (e) => {
                                                                e.stopPropagation();
                                                                if (!clientId) return;
                                                                toast.promise(
                                                                    generateMitigationPlanMutation.mutateAsync({
                                                                        clientId,
                                                                        riskTitle: risk.title,
                                                                        riskDescription: risk.description,
                                                                        riskContext: `${risk.componentName} (${risk.componentType})`,
                                                                        currentMitigations: risk.selectedMitigations
                                                                    }),
                                                                    {
                                                                        loading: ui("generatingComprehensiveMitigationPlan"),
                                                                        success: (data) => {
                                                                            const n = [...generatedRisks];
                                                                            n[idx].customMitigationPlan = data.mitigationPlan;
                                                                            n[idx].planExpanded = true;
                                                                            setGeneratedRisks(n);
                                                                            return ui("mitigationPlanGenerated");
                                                                        },
                                                                        error: ui("failedToGeneratePlan")
                                                                    }
                                                                );
                                                            }}
                                                        >
                                                            <Sparkles className="w-3 h-3" />
                                                            {risk.customMitigationPlan ? ui("regenerate") : ui("generateWithAi")}
                                                        </Button>
                                                    </div>

                                                    {risk.planExpanded && (
                                                        <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                                                            <RichTextEditor
                                                                value={risk.customMitigationPlan || ""}
                                                                onChange={(val) => {
                                                                    const n = [...generatedRisks];
                                                                    n[idx].customMitigationPlan = val;
                                                                    setGeneratedRisks(n);
                                                                }}
                                                                minHeight="200px"
                                                                className="bg-white border-slate-200 rounded-xl shadow-inner"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="pt-6 border-t flex justify-between">
                                    <Button variant="outline" onClick={() => setStep(2)}>{ui("backToAnalysis")}</Button>
                                    <Button onClick={() => setStep(4)} className="bg-indigo-600 hover:bg-indigo-700">{ui("nextVerification")} <ArrowRight className="ml-2 h-4 w-4" /></Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* STEP 4: VERIFICATION */}
                    {step === 4 && (
                        <Card className="border-green-100 shadow-md">
                            <CardHeader className="bg-green-50/30">
                                <CardTitle className="text-xl">{ui("n4FinalVerification")}</CardTitle>
                                <CardDescription>{ui("didWeDoEnoughReviewTheSummaryAnd")}</CardDescription>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-8">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 text-center">
                                        <div className="text-3xl font-black text-blue-700">{existingModel?.components?.length || 0}</div>
                                        <div className="text-[10px] text-blue-500 uppercase font-bold tracking-widest mt-1">{ui("components")}</div>
                                    </div>
                                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-100 text-center">
                                        <div className="text-3xl font-black text-amber-700">{generatedRisks.filter(r => r.selected).length}</div>
                                        <div className="text-[10px] text-amber-500 uppercase font-bold tracking-widest mt-1">{ui("identifiedRisks")}</div>
                                    </div>
                                    <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-100 text-center">
                                        <div className="text-3xl font-black text-indigo-700">
                                            {generatedRisks.filter(r => r.selected).reduce((acc, r) => acc + (r.selectedMitigations?.length || 0), 0)}
                                        </div>
                                        <div className="text-[10px] text-indigo-500 uppercase font-bold tracking-widest mt-1">{ui("plannedMitigations")}</div>
                                    </div>
                                </div>

                                <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-2.5">
                                    {(() => {
                                        const assuranceRecs = deriveAssuranceMappingsForThreatModel({
                                            methodology: existingModel?.methodology || modelBasic.methodology,
                                            components: existingModel?.components || [],
                                            risks: generatedRisks.filter((r) => r.selected),
                                        });
                                        return (
                                            <>
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div>
                                                        <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                                            <ShieldCheck className="h-4 w-4 text-sky-700" />
                                                            AppSec Assurance Controls Auto-Mapping (SCVS · OpenSSF · MASVS)
                                                        </p>
                                                        <p className="text-xs text-slate-600">
                                                            Committing risks automatically maps {assuranceRecs.length} assurance controls to this project and attaches TM-{createdModelId} verification evidence to matching controls.
                                                        </p>
                                                    </div>
                                                    <Badge variant="outline" className="bg-white text-sky-800 border-sky-200">
                                                        {assuranceRecs.length} Controls Matched
                                                    </Badge>
                                                </div>
                                                {assuranceRecs.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                                        {assuranceRecs.map((rec) => (
                                                            <Badge
                                                                key={`${rec.frameworkSlug}-${rec.requirementId}`}
                                                                variant="outline"
                                                                className="bg-white text-[11px] border-sky-200 text-slate-800"
                                                                title={rec.reason}
                                                            >
                                                                {rec.requirementId}: {rec.title}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                )}
                                            </>
                                        );
                                    })()}
                                </div>

                                <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                                <Bot className="h-4 w-4 text-purple-600" />
                                                AI System &amp; EU AI Act Sync
                                            </p>
                                            <p className="text-xs text-slate-600">
                                                Bind committed risks directly to a workspace AI System (NIST AI RMF, Agentic ASI, &amp; AI Impact Assessment).
                                            </p>
                                        </div>
                                        {selectedAiSystemId && createdModelId && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={syncToAiImpactMutation.isPending}
                                                onClick={async () => {
                                                    if (!clientId || !createdModelId || !selectedAiSystemId) return;
                                                    try {
                                                        await syncToAiImpactMutation.mutateAsync({
                                                            clientId,
                                                            threatModelId: createdModelId,
                                                            aiSystemId: selectedAiSystemId,
                                                        });
                                                        toast.success("Synced AI Threat Model findings to AI Impact Assessment!");
                                                    } catch (e: any) {
                                                        toast.error(e?.message || "Failed to sync AI Impact Assessment");
                                                    }
                                                }}
                                                className="gap-1.5 border-purple-300 bg-white text-purple-700 hover:bg-purple-100"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                {syncToAiImpactMutation.isPending ? "Syncing..." : "Push to AI Impact Assessment"}
                                            </Button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Select
                                            value={selectedAiSystemId ? String(selectedAiSystemId) : "none"}
                                            onValueChange={async (v) => {
                                                const nextId = v === "none" ? null : Number(v);
                                                setSelectedAiSystemId(nextId);
                                                if (nextId && clientId && createdModelId) {
                                                    try {
                                                        await linkAiSystemMutation.mutateAsync({
                                                            clientId,
                                                            threatModelId: createdModelId,
                                                            aiSystemId: nextId,
                                                        });
                                                        toast.success("Bound threat model to AI System");
                                                    } catch (e: any) {
                                                        toast.error(e?.message || "Failed to bind AI System");
                                                    }
                                                }
                                            }}
                                        >
                                            <SelectTrigger className="w-80 bg-white">
                                                <SelectValue placeholder="Bind workspace AI System..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">No AI System bound</SelectItem>
                                                {(ecosystem?.aiSystems || []).map((ai: any) => (
                                                    <SelectItem key={ai.id} value={String(ai.id)}>
                                                        {ai.name} ({ai.riskLevel || "medium"})
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <Label className="text-xs font-black text-slate-500 uppercase flex items-center gap-2">
                                        <ListChecks className="h-4 w-4" /> {ui("complianceCheck")}
                                    </Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {[
                                            ui("architectureDefinitionComplete"),
                                            ui("strideThreatsAnalyzedPrioritized"),
                                            ui("owaspAsvsMitigationsMapped"),
                                            ui("trustBoundariesVerified")
                                        ].map((item, i) => (
                                            <div key={i} className="flex items-center gap-3 p-4 border rounded-xl bg-white shadow-sm border-slate-100">
                                                <div className="h-6 w-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                                                    <CheckCircle2 className="h-4 w-4" />
                                                </div>
                                                <span className="text-sm font-medium text-slate-700">{item}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
                                        <Sparkles className="h-4 w-4 text-indigo-600" />
                                        Cross-Platform GRC Synchronization
                                    </div>
                                    <p className="text-xs text-indigo-900/80">
                                        Finalizing and committing will synchronize selected threats into the{" "}
                                        <strong>Enterprise Risk Register</strong>, register unique threats in the{" "}
                                        <strong>Threat Catalog</strong>, and publish a verified sign-off artifact (
                                        <code className="font-mono">TM-{createdModelId}</code>) to the{" "}
                                        <strong>Evidence Repository</strong>.
                                    </p>
                                </div>

                                <div className="pt-8 border-t flex flex-wrap justify-between items-center gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button variant="outline" onClick={() => setStep(3)}>{ui("backToMitigation")}</Button>
                                        <Button type="button" variant="outline" className="gap-1.5" onClick={handleExportMarkdownReport}>
                                            <FileText className="h-4 w-4" />
                                            Export Report (.md)
                                        </Button>
                                        <Button type="button" variant="outline" className="gap-1.5" onClick={handlePrintPdfReport}>
                                            <Printer className="h-4 w-4" />
                                            Print / PDF
                                        </Button>
                                    </div>
                                    <Button onClick={handleCommit} disabled={isCommitting} className="bg-green-600 hover:bg-green-700 text-white min-w-[200px] shadow-lg shadow-green-200">
                                        {isCommitting ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                {ui("committingRisks")}
                                            </>
                                        ) : (
                                            <>
                                                <Save className="mr-2 h-4 w-4" />
                                                {ui("finalizeCommitRisks")}
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>
                </>
                )}
            </div>
        </DashboardLayout>
    );
}


