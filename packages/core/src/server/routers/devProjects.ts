import { uiText, chromeLocale } from "../../i18n/chromeLocale";

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../../db";
import {
    devProjects,
    threatModels,
    threatModelComponents,
    riskScenarios,
    riskTreatments,
    riskAssessments,
    projectTasks,
    projectComplianceMappings,
    threats,
    assets,
    aiSystems,
    vendors,
    projects as governanceProjects,
    evidence,
    clientControls,
    controls,
    integrations,
    auditLogs,
} from "../../schema";
import { eq, desc, and, sql, inArray, or, like } from "drizzle-orm";
import { logActivity } from "../../lib/audit";
import { getMatrixScoreLevel } from "../../lib/riskCalculations";
import { assertSameWorkspace, authorizeWorkspace, canEditWorkspace } from "../workspaceAccess";
import { checkClientEditor } from "../trpc";
import { ensureThreatModelMethodologyColumn } from "./threatModels";
import { computeAssurancePostureFromControls } from "../../lib/assuranceThreatBridge";
import { evaluateGitEvidence, fetchGitHubRepoSnapshot, type GitScanDrift, type GitScanSnapshot } from "../../lib/gitMitigationVerifier";
import { parseSbomDocument } from "../../lib/interchange/sbomParser";
import { enrichSbomWithOsvCves, isSbomSatisfyingSupplyChainControls } from "../../lib/interchange/sbomFromRepo";
import { dispatchDeveloperRemediationTask } from "../../lib/integrations/remediationNotifier";
import { AUTOMATED_MONITORS_CATALOG } from "../../data/automatedMonitorsCatalog";

const mapScenarioStatusToAssessmentEnum = (
    status?: string | null
): "draft" | "reviewed" | "approved" | "treated" | "accepted" => {
    const normalized = String(status || "").toLowerCase();
    if (normalized === "mitigated" || normalized === "closed" || normalized === "treated") return "treated";
    if (normalized === "accepted") return "accepted";
    if (normalized === "approved") return "approved";
    if (normalized === "identified" || normalized === "open" || normalized === "draft" || !normalized) return "draft";
    return "reviewed";
};

export const createDevProjectsRouter = (t: any, clientProcedure: any) => {
    return t.router({
        list: clientProcedure
            .input(z.object({
                clientId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                await ensureThreatModelMethodologyColumn(db);
                const devProjectRows = await db.select()
                    .from(devProjects)
                    .where(eq(devProjects.clientId, input.clientId))
                    .orderBy(desc(devProjects.updatedAt));

                if (devProjectRows.length === 0) return [];

                const projectIds = devProjectRows.map((p: any) => p.id);

                const [modelRows, scenarioRows, mappingRows, taskRows, treatmentRows] = await Promise.all([
                    db.select().from(threatModels).where(
                        and(eq(threatModels.clientId, input.clientId), inArray(threatModels.devProjectId, projectIds))
                    ),
                    db.select().from(riskScenarios).where(
                        and(eq(riskScenarios.clientId, input.clientId), inArray(riskScenarios.devProjectId, projectIds))
                    ),
                    db.select().from(projectComplianceMappings).where(
                        inArray(projectComplianceMappings.devProjectId, projectIds)
                    ),
                    db.select().from(projectTasks).where(
                        and(
                            eq(projectTasks.clientId, input.clientId),
                            eq(projectTasks.sourceType, "dev_project"),
                            inArray(projectTasks.sourceId, projectIds)
                        )
                    ),
                    db.select().from(riskTreatments).where(eq(riskTreatments.clientId, input.clientId)),
                ]);

                const scenarioIdsByProject = new Map<number, Set<number>>();
                for (const s of scenarioRows) {
                    if (!s.devProjectId) continue;
                    if (!scenarioIdsByProject.has(s.devProjectId)) {
                        scenarioIdsByProject.set(s.devProjectId, new Set());
                    }
                    scenarioIdsByProject.get(s.devProjectId)!.add(s.id);
                }

                return devProjectRows.map((proj: any) => {
                    const models = modelRows.filter((m: any) => m.devProjectId === proj.id);
                    const risks = scenarioRows.filter((r: any) => r.devProjectId === proj.id);
                    const mappings = mappingRows.filter((m: any) => m.devProjectId === proj.id);
                    const tasks = taskRows.filter((t: any) => t.sourceId === proj.id);
                    const scenarioIds = scenarioIdsByProject.get(proj.id) || new Set<number>();
                    const treatments = treatmentRows.filter((tr: any) => tr.riskScenarioId && scenarioIds.has(tr.riskScenarioId));

                    const threatModelCount = models.length;
                    const completedModelCount = models.filter((m: any) => m.status === "completed").length;
                    const riskCount = risks.length;
                    const mitigatedStatuses = new Set(["mitigated", "closed", "treated", "accepted"]);
                    const mitigatedRiskCount = risks.filter((r: any) => mitigatedStatuses.has((r.status || "").toLowerCase())).length;
                    const openRiskCount = riskCount - mitigatedRiskCount;
                    const openTaskCount = tasks.filter((t: any) => t.status !== "done").length;
                    const completedTaskCount = tasks.filter((t: any) => t.status === "done").length;

                    // Compute grounded health score when project has security activity, else null
                    let healthScore: number | null = null;
                    if (riskCount > 0 || threatModelCount > 0 || mappings.length > 0) {
                        const riskRatio = riskCount > 0 ? mitigatedRiskCount / riskCount : 1;
                        const modelRatio = threatModelCount > 0 ? completedModelCount / threatModelCount : 0;
                        const taskRatio = tasks.length > 0 ? completedTaskCount / tasks.length : 1;
                        healthScore = Math.round((riskRatio * 0.55 + modelRatio * 0.25 + taskRatio * 0.20) * 100);
                    }

                    const timestamps: number[] = [];
                    if (proj.updatedAt) timestamps.push(new Date(proj.updatedAt).getTime());
                    for (const m of models) if (m.updatedAt) timestamps.push(new Date(m.updatedAt).getTime());
                    for (const r of risks) if (r.updatedAt) timestamps.push(new Date(r.updatedAt).getTime());
                    const lastActivityAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;

                    return {
                        ...proj,
                        threatModelCount,
                        completedModelCount,
                        riskCount,
                        openRiskCount,
                        mitigatedRiskCount,
                        treatmentCount: treatments.length,
                        openTaskCount,
                        completedTaskCount,
                        controlMappingCount: mappings.length,
                        healthScore,
                        lastActivityAt,
                    };
                });
            }),

        getCrossModuleContext: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number().optional(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();

                const [
                    assetRows,
                    aiRows,
                    vendorRows,
                    secProjects,
                    threatRows,
                    assessmentRows,
                    controlRows,
                    devMappingRows,
                    integrationRows,
                    projectScenarioRows,
                    projectModelRows,
                    taskRows,
                    evidenceRows,
                ] = await Promise.all([
                    db.select({
                        id: assets.id,
                        name: assets.name,
                        type: assets.type,
                        owner: assets.owner,
                        vendor: assets.vendor,
                        technologies: assets.technologies,
                        valuationC: assets.valuationC,
                        valuationI: assets.valuationI,
                        valuationA: assets.valuationA,
                    }).from(assets).where(eq(assets.clientId, input.clientId)).orderBy(desc(assets.id)).limit(100),

                    db.select({
                        id: aiSystems.id,
                        name: aiSystems.name,
                        description: aiSystems.description,
                        type: aiSystems.type,
                        riskLevel: aiSystems.riskLevel,
                        status: aiSystems.status,
                        owner: aiSystems.owner,
                        dataSensitivity: aiSystems.dataSensitivity,
                    }).from(aiSystems).where(eq(aiSystems.clientId, input.clientId)).orderBy(desc(aiSystems.id)).limit(100),

                    db.select({
                        id: vendors.id,
                        name: vendors.name,
                        description: vendors.description,
                        website: vendors.website,
                        criticality: vendors.criticality,
                    }).from(vendors).where(eq(vendors.clientId, input.clientId)).orderBy(desc(vendors.id)).limit(100),

                    db.select({
                        id: governanceProjects.id,
                        name: governanceProjects.name,
                        description: governanceProjects.description,
                        status: governanceProjects.status,
                        endDate: governanceProjects.endDate,
                    }).from(governanceProjects).where(eq(governanceProjects.clientId, input.clientId)).orderBy(desc(governanceProjects.id)).limit(50),

                    db.select({
                        id: threats.id,
                        threatId: threats.threatId,
                        name: threats.name,
                        description: threats.description,
                        category: threats.category,
                        source: threats.source,
                        likelihood: threats.likelihood,
                        status: threats.status,
                    }).from(threats).where(eq(threats.clientId, input.clientId)).orderBy(desc(threats.id)).limit(100),

                    db.select({
                        id: riskAssessments.id,
                        assessmentId: riskAssessments.assessmentId,
                        title: riskAssessments.title,
                        riskId: riskAssessments.riskId,
                        inherentRisk: riskAssessments.inherentRisk,
                        residualRisk: riskAssessments.residualRisk,
                        status: riskAssessments.status,
                        owaspCategory: riskAssessments.owaspCategory,
                        updatedAt: riskAssessments.updatedAt,
                    }).from(riskAssessments).where(eq(riskAssessments.clientId, input.clientId)).orderBy(desc(riskAssessments.updatedAt)).limit(200),

                    db.select({
                        id: clientControls.id,
                        controlId: clientControls.controlId,
                        status: clientControls.status,
                        owner: clientControls.owner,
                        code: controls.controlId,
                        name: controls.name,
                        framework: controls.framework,
                    }).from(clientControls)
                        .innerJoin(controls, eq(clientControls.controlId, controls.id))
                        .where(eq(clientControls.clientId, input.clientId))
                        .limit(500),
                    input.devProjectId
                        ? db.select().from(projectComplianceMappings).where(eq(projectComplianceMappings.devProjectId, input.devProjectId))
                        : Promise.resolve([]),

                    db.select({
                        id: integrations.id,
                        provider: integrations.provider,
                        externalAccountId: integrations.externalAccountId,
                    }).from(integrations).where(eq(integrations.clientId, input.clientId)),

                    input.devProjectId
                        ? db.select({ id: riskScenarios.id }).from(riskScenarios).where(and(eq(riskScenarios.clientId, input.clientId), eq(riskScenarios.devProjectId, input.devProjectId)))
                        : Promise.resolve([]),

                    input.devProjectId
                        ? db.select({ id: threatModels.id }).from(threatModels).where(and(eq(threatModels.clientId, input.clientId), eq(threatModels.devProjectId, input.devProjectId)))
                        : Promise.resolve([]),

                    input.devProjectId
                        ? db.select().from(projectTasks).where(and(
                            eq(projectTasks.clientId, input.clientId),
                            eq(projectTasks.sourceType, "dev_project"),
                            eq(projectTasks.sourceId, input.devProjectId)
                        )).orderBy(desc(projectTasks.createdAt))
                        : Promise.resolve([]),

                    input.devProjectId
                        ? db.select().from(evidence).where(and(
                            eq(evidence.clientId, input.clientId),
                            or(
                                eq(evidence.systemId, `dev-project-${input.devProjectId}`),
                                like(evidence.evidenceId, `TM-%`)
                            )
                        )).orderBy(desc(evidence.updatedAt)).limit(50)
                        : Promise.resolve([]),
                ]);

                const projectScenarioIdSet = new Set((projectScenarioRows as any[]).map((r) => r.id));
                const linkedRiskAssessments = input.devProjectId
                    ? assessmentRows.filter((a: any) => a.riskId && projectScenarioIdSet.has(a.riskId))
                    : assessmentRows;

                const modelIdPrefixes = new Set((projectModelRows as any[]).map((m) => `TM-${m.id}`));
                const filteredEvidence = input.devProjectId
                    ? (evidenceRows as any[]).filter((ev) =>
                        ev.systemId === `dev-project-${input.devProjectId}` || modelIdPrefixes.has(ev.evidenceId)
                    )
                    : evidenceRows;

                return {
                    assets: (assetRows as any[]).map((a) => {
                        const maxVal = Math.max(a.valuationC || 0, a.valuationI || 0, a.valuationA || 0);
                        const criticality = maxVal >= 5 ? "Critical" : maxVal >= 4 ? "High" : maxVal >= 3 ? "Medium" : "Low";
                        return { ...a, criticality };
                    }),
                    aiSystems: aiRows,
                    vendors: vendorRows,
                    securityProjects: (secProjects as any[]).map((p) => ({
                        ...p,
                        targetEndDate: p.endDate,
                    })),
                    threats: threatRows,
                    linkedRiskAssessments,
                    tasks: taskRows,
                    workspaceControls: controlRows,
                    assurancePosture: computeAssurancePostureFromControls(controlRows as any),
                    assuranceMappings: devMappingRows,
                    scvsMonitors: AUTOMATED_MONITORS_CATALOG.filter((m) => m.frameworks.includes("SCVS")).map((m) => ({
                        id: m.id,
                        name: m.name,
                        provider: m.provider,
                        severity: m.severity,
                        controlCodes: m.controlCodes || [],
                    })),
                    projectEvidence: filteredEvidence,
                    integrations: integrationRows.map((i: any) => ({
                        id: i.id,
                        provider: i.provider,
                        connected: true,
                        externalAccountId: i.externalAccountId,
                    })),
                };
            }),

        updateTaskStatus: clientProcedure
            .input(z.object({
                clientId: z.number(),
                taskId: z.number(),
                status: z.enum(["backlog", "todo", "in_progress", "review", "done"]),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();
                const [updated] = await db.update(projectTasks)
                    .set({
                        status: input.status,
                        completedAt: input.status === "done" ? new Date() : null,
                        updatedAt: new Date(),
                    } as any)
                    .where(and(eq(projectTasks.id, input.taskId), eq(projectTasks.clientId, input.clientId)))
                    .returning();
                if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
                return updated;
            }),

        linkControl: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                clientControlId: z.number(),
                controlCode: z.string(),
                controlName: z.string(),
                framework: z.string(),
                status: z.enum(["implemented", "in_progress", "planned", "not_applicable"]).default("implemented"),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();

                const existing = await db.select()
                    .from(projectComplianceMappings)
                    .where(and(
                        eq(projectComplianceMappings.devProjectId, input.devProjectId),
                        eq(projectComplianceMappings.framework, input.framework),
                        eq(projectComplianceMappings.requirementId, input.controlCode)
                    ));

                const noteText = input.notes || `Linked workspace control #${input.clientControlId}: ${input.controlName}`;

                if (existing.length > 0) {
                    const [updated] = await db.update(projectComplianceMappings)
                        .set({ status: input.status, notes: noteText, updatedAt: new Date() })
                        .where(eq(projectComplianceMappings.id, existing[0].id))
                        .returning();
                    return updated;
                }

                const [inserted] = await db.insert(projectComplianceMappings).values({
                    devProjectId: input.devProjectId,
                    framework: input.framework,
                    requirementId: input.controlCode,
                    status: input.status,
                    notes: noteText,
                }).returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "update",
                    entityType: "dev_project",
                    entityId: input.devProjectId,
                    details: { action: "linked_control", controlCode: input.controlCode, framework: input.framework },
                });

                return inserted;
            }),

        get: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                await ensureThreatModelMethodologyColumn(db);
                const [project] = await db.select()
                    .from(devProjects)
                    .where(and(eq(devProjects.id, input.id), eq(devProjects.clientId, input.clientId)));

                if (!project) {
                    return null;
                }

                const models = await db.select()
                    .from(threatModels)
                    .where(eq(threatModels.devProjectId, input.id))
                    .orderBy(desc(threatModels.updatedAt));

                return { ...project, threatModels: models };
            }),

        create: clientProcedure
            .input(z.object({
                clientId: z.number(),
                name: z.string().min(1),
                description: z.string().optional(),
                repositoryUrl: z.string().url().optional().or(z.literal("")),
                techStack: z.array(z.string()).optional(),
                owner: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [newProject] = await db.insert(devProjects)
                    .values({
                        ...input,
                        techStack: input.techStack || [],
                    } as any)
                    .returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "create",
                    entityType: "dev_project",
                    entityId: newProject.id,
                    details: { name: newProject.name }
                });

                return newProject;
            }),

        update: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
                name: z.string().optional(),
                description: z.string().optional(),
                repositoryUrl: z.string().url().optional().or(z.literal("")),
                techStack: z.array(z.string()).optional(),
                owner: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const { id, clientId, ...updates } = input;

                const [updated] = await db.update(devProjects)
                    .set({ ...updates, updatedAt: new Date() } as any)
                    .where(and(eq(devProjects.id, id), eq(devProjects.clientId, clientId)))
                    .returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: clientId,
                    action: "update",
                    entityType: "dev_project",
                    entityId: id,
                    details: { changes: updates }
                });

                return updated;
            }),

        delete: clientProcedure.use(checkClientEditor)
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();

                // Check permissions?

                await db.delete(devProjects)
                    .where(and(eq(devProjects.id, input.id), eq(devProjects.clientId, input.clientId)));

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "delete",
                    entityType: "dev_project",
                    entityId: input.id,
                    details: {}
                });

                return { success: true };
            }),

        getRisks: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                return await db.select()
                    .from(riskScenarios)
                    .where(and(
                        eq(riskScenarios.clientId, input.clientId),
                        eq(riskScenarios.devProjectId, input.devProjectId)
                    ))
                    .orderBy(desc(riskScenarios.createdAt));
            }),

        getTreatments: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                // Join treatments with scenarios to filter by devProjectId
                return await db.select({
                    treatment: riskTreatments,
                    riskTitle: riskScenarios.title,
                })
                    .from(riskTreatments)
                    .innerJoin(riskScenarios, eq(riskTreatments.riskScenarioId, riskScenarios.id))
                    .where(and(
                        eq(riskScenarios.clientId, input.clientId),
                        eq(riskScenarios.devProjectId, input.devProjectId)
                    ))
                    .orderBy(desc(riskTreatments.updatedAt));
            }),

        updateRisk: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
                title: z.string().optional(),
                description: z.string().optional(),
                status: z.string().optional(),
                threatCategory: z.string().optional(),
                owner: z.string().optional(),
                // Add scoring fields if allowed to edit manually
                inherentScore: z.number().optional(),
                inherentRisk: z.string().optional(),
                likelihood: z.number().optional(),
                impact: z.number().optional(),
                residualLikelihood: z.number().optional(),
                residualImpact: z.number().optional(),
                residualScore: z.number().optional(),
                residualRisk: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const { id, clientId, ...updates } = input;
                console.log(`[updateRisk] Input:`, { id, clientId, updates });

                // Calculate Inherent Risk based on Likelihood/Impact
                if (updates.likelihood !== undefined && updates.impact !== undefined) {
                    const score = updates.likelihood * updates.impact;
                    updates.inherentScore = score;
                    updates.inherentRisk = getMatrixScoreLevel(score);
                }
                console.log(`[updateRisk] Calculated updates:`, updates);

                // Calculate Residual Risk based on Likelihood/Impact
                if (updates.residualLikelihood !== undefined && updates.residualImpact !== undefined) {
                    const score = updates.residualLikelihood * updates.residualImpact;
                    updates.residualScore = score;
                    updates.residualRisk = getMatrixScoreLevel(score);
                } else if (updates.residualScore !== undefined) {
                    updates.residualRisk = getMatrixScoreLevel(updates.residualScore);
                }

                const [updated] = await db.update(riskScenarios)
                    .set({
                        title: updates.title,
                        description: updates.description,
                        status: updates.status,
                        threatCategory: updates.threatCategory,
                        owner: updates.owner,
                        likelihood: updates.likelihood,
                        impact: updates.impact,
                        inherentScore: updates.inherentScore,
                        inherentRisk: updates.inherentRisk,
                        inherentRiskScore: updates.inherentScore, // For backward compatibility
                        residualLikelihood: updates.residualLikelihood,
                        residualImpact: updates.residualImpact,
                        residualScore: updates.residualScore,
                        residualRisk: updates.residualRisk,
                        updatedAt: new Date()
                    } as any)
                    .where(and(
                        eq(riskScenarios.id, id),
                        eq(riskScenarios.clientId, clientId)
                    ))
                    .returning();

                if (updated) {
                    const normalizedStatus = (updates.status || "").toLowerCase();
                    const mappedAssessmentStatus =
                        normalizedStatus === "mitigated" || normalizedStatus === "closed" || normalizedStatus === "treated"
                            ? "treated"
                            : normalizedStatus === "accepted"
                                ? "accepted"
                                : normalizedStatus === "identified" || normalizedStatus === "open"
                                    ? "draft"
                                    : "reviewed";

                    await db.update(riskAssessments)
                        .set({
                            ...(updates.title ? { title: updates.title } : {}),
                            ...(updates.description !== undefined ? { threatDescription: updates.description } : {}),
                            ...(updates.owner !== undefined ? { riskOwner: updates.owner } : {}),
                            ...(updates.likelihood !== undefined ? { likelihood: String(updates.likelihood) } : {}),
                            ...(updates.impact !== undefined ? { impact: String(updates.impact) } : {}),
                            ...(updates.inherentScore !== undefined ? { inherentScore: updates.inherentScore } : {}),
                            ...(updates.inherentRisk !== undefined ? { inherentRisk: updates.inherentRisk } : {}),
                            ...(updates.residualScore !== undefined ? { residualScore: updates.residualScore } : {}),
                            ...(updates.residualRisk !== undefined ? { residualRisk: updates.residualRisk } : {}),
                            ...(updates.status !== undefined ? { status: mappedAssessmentStatus } : {}),
                            updatedAt: new Date(),
                        } as any)
                        .where(and(
                            eq(riskAssessments.clientId, clientId),
                            eq(riskAssessments.riskId, id)
                        ));
                }

                if (!updated) {
                    console.error(`[updateRisk] Update failed - no record found for id=${id}, clientId=${clientId}`);
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: uiText(chromeLocale(), "riskRecordNotFoundOrUpdateFailed")
                    });
                }

                console.log(`[updateRisk] Successfully updated risk ${id}. Result:`, JSON.stringify({
                    id: updated.id,
                    likelihood: updated.likelihood,
                    impact: updated.impact,
                    inherentScore: updated.inherentScore,
                    inherentRisk: updated.inherentRisk,
                }, null, 2));

                await logActivity({
                    userId: ctx.user.id,
                    clientId: clientId,
                    action: "update",
                    entityType: "risk",
                    entityId: id,
                    details: { changes: updates }
                });
                return updated;
            }),

        deleteRisk: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [scenario] = await db.select({ clientId: riskScenarios.clientId })
                    .from(riskScenarios)
                    .where(eq(riskScenarios.id, input.id))
                    .limit(1);
                if (!scenario) {
                    throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "recordNotFound") });
                }
                assertSameWorkspace(scenario.clientId, input.clientId);
                const access = await authorizeWorkspace(ctx, scenario.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: uiText(chromeLocale(), "readOnlyAccess") });
                }

                await db.delete(riskTreatments)
                    .where(eq(riskTreatments.riskScenarioId, input.id));

                await db.delete(riskAssessments)
                    .where(and(eq(riskAssessments.riskId, input.id), eq(riskAssessments.clientId, scenario.clientId)));

                await db.delete(riskScenarios)
                    .where(and(eq(riskScenarios.id, input.id), eq(riskScenarios.clientId, scenario.clientId)));

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "delete",
                    entityType: "risk",
                    entityId: input.id,
                    details: {}
                });
                return { success: true };
            }),

        createTask: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                title: z.string(),
                description: z.string().optional(),
                priority: z.string().optional(),
                dueDate: z.string().optional(),
                controlId: z.string().optional(),
                repoUrl: z.string().optional(),
                githubToken: z.string().optional(),
                createGithubIssue: z.boolean().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [[proj], workspaceIntegrations] = await Promise.all([
                    db.select()
                        .from(devProjects)
                        .where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId)))
                        .limit(1),
                    db.select({
                        provider: integrations.provider,
                        accessToken: integrations.accessToken,
                        metadata: integrations.metadata,
                    })
                        .from(integrations)
                        .where(eq(integrations.clientId, input.clientId)),
                ]);

                const dispatch = await dispatchDeveloperRemediationTask({
                    clientId: input.clientId,
                    title: input.title,
                    description: input.description || input.title,
                    priority: input.priority || "medium",
                    controlId: input.controlId,
                    repoUrl: input.repoUrl || proj?.repositoryUrl || undefined,
                    githubToken: input.githubToken,
                    createGithubIssue: input.createGithubIssue ?? true,
                    assignedOwner: proj?.owner || undefined,
                    workspaceIntegrations: workspaceIntegrations as any[],
                });

                const trackerNotes: string[] = [];
                if (dispatch.githubIssueUrl) trackerNotes.push(`GitHub Issue: ${dispatch.githubIssueUrl}`);
                if (dispatch.jiraIssueKey) trackerNotes.push(`Jira Ticket: ${dispatch.jiraIssueKey}`);
                if (dispatch.linearIssueUrl || dispatch.linearIssueId) {
                    trackerNotes.push(`Linear Issue: ${dispatch.linearIssueUrl || dispatch.linearIssueId}`);
                }
                if (dispatch.slackSent) trackerNotes.push("Slack alert dispatched");

                const fullDescription = [
                    input.description || "",
                    ...(trackerNotes.length > 0 ? ["", ...trackerNotes] : []),
                ].filter(Boolean).join("\n");

                const [newTask] = await db.insert(projectTasks)
                    .values({
                        clientId: input.clientId,
                        title: input.title,
                        description: fullDescription || input.description,
                        status: "todo",
                        priority: input.priority || "medium",
                        dueDate: input.dueDate ? new Date(input.dueDate) : null,
                        sourceType: "dev_project",
                        sourceId: input.devProjectId,
                    } as any)
                    .returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "create",
                    entityType: "task",
                    entityId: newTask.id,
                    details: {
                        title: input.title,
                        devProjectId: input.devProjectId,
                        dispatchedChannels: dispatch.dispatchedChannels,
                        githubIssueUrl: dispatch.githubIssueUrl,
                        jiraIssueKey: dispatch.jiraIssueKey,
                        linearIssueId: dispatch.linearIssueId,
                    },
                });

                return {
                    ...newTask,
                    dispatch,
                };
            }),

        mapRequirement: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                framework: z.string(),
                requirementId: z.string(),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [newMapping] = await db.insert(projectComplianceMappings)
                    .values({
                        devProjectId: input.devProjectId,
                        framework: input.framework,
                        requirementId: input.requirementId,
                        status: "pending",
                        notes: input.notes,
                    } as any)
                    .returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "create",
                    entityType: "compliance_mapping",
                    entityId: newMapping.id,
                    details: { requirementId: input.requirementId, devProjectId: input.devProjectId }
                });

                return newMapping;
            }),

        getComplianceMappings: clientProcedure
            .input(z.object({
                devProjectId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                return await db.select()
                    .from(projectComplianceMappings)
                    .where(eq(projectComplianceMappings.devProjectId, input.devProjectId));
            }),

        bulkUpdateRiskStatus: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                riskScenarioIds: z.array(z.number()).min(1),
                status: z.enum(["mitigated", "accepted", "transferred", "closed", "open"]),
                rationale: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();

                const scenarios = await db.select()
                    .from(riskScenarios)
                    .where(and(
                        eq(riskScenarios.clientId, input.clientId),
                        eq(riskScenarios.devProjectId, input.devProjectId),
                        inArray(riskScenarios.id, input.riskScenarioIds)
                    ));

                if (scenarios.length === 0) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "No matching project risks found" });
                }

                const now = new Date();
                for (const sc of scenarios) {
                    const inherentScore = Number(sc.inherentScore || (Number(sc.likelihood || 3) * Number(sc.impact || 3)));
                    const isMitigated = input.status === "mitigated" || input.status === "closed";
                    const computedResidualScore = isMitigated
                        ? Math.max(1, Math.min(inherentScore, Math.round(inherentScore / 3)))
                        : (sc.residualScore ?? inherentScore);
                    const computedResidualRisk = getMatrixScoreLevel(computedResidualScore);

                    const scenarioPatch: Record<string, any> = {
                        status: input.status,
                        residualScore: computedResidualScore,
                        residualRisk: computedResidualRisk,
                        updatedAt: now,
                    };
                    if (input.rationale?.trim()) {
                        const prefix = input.status === "accepted" ? "[Risk Acceptance]" : `[${input.status.toUpperCase()}]`;
                        scenarioPatch.customMitigationPlan = sc.customMitigationPlan
                            ? `${sc.customMitigationPlan}\n${prefix} ${input.rationale.trim()}`
                            : `${prefix} ${input.rationale.trim()}`;
                    }

                    await db.update(riskScenarios)
                        .set(scenarioPatch as any)
                        .where(and(eq(riskScenarios.id, sc.id), eq(riskScenarios.clientId, input.clientId)));

                    await db.update(riskAssessments)
                        .set({
                            status: mapScenarioStatusToAssessmentEnum(input.status),
                            residualScore: computedResidualScore,
                            residualRisk: computedResidualRisk,
                            updatedAt: now,
                        } as any)
                        .where(and(eq(riskAssessments.riskId, sc.id), eq(riskAssessments.clientId, input.clientId)));
                }

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "update",
                    entityType: "dev_project_risks",
                    entityId: input.devProjectId,
                    details: {
                        status: input.status,
                        updatedCount: scenarios.length,
                        riskScenarioIds: scenarios.map((s: any) => s.id),
                    },
                });

                return {
                    updatedCount: scenarios.length,
                    status: input.status,
                };
            }),

        completeLaunchSignOff: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                approverName: z.string().min(1),
                releaseVersion: z.string().optional(),
                signOffNotes: z.string().optional(),
                openRiskAction: z.enum(["keep_open", "mark_mitigated", "mark_accepted"]).default("keep_open"),
                acceptanceRationale: z.string().optional(),
                markThreatModelsCompleted: z.boolean().default(true),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();

                const [proj] = await db.select()
                    .from(devProjects)
                    .where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId)))
                    .limit(1);

                if (!proj) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Application project not found" });
                }

                const [scenarios, models, tasks, mappings] = await Promise.all([
                    db.select().from(riskScenarios).where(and(
                        eq(riskScenarios.clientId, input.clientId),
                        eq(riskScenarios.devProjectId, input.devProjectId)
                    )),
                    db.select().from(threatModels).where(and(
                        eq(threatModels.clientId, input.clientId),
                        eq(threatModels.devProjectId, input.devProjectId)
                    )),
                    db.select().from(projectTasks).where(and(
                        eq(projectTasks.clientId, input.clientId),
                        eq(projectTasks.sourceType, "dev_project"),
                        eq(projectTasks.sourceId, input.devProjectId)
                    )),
                    db.select().from(projectComplianceMappings).where(
                        eq(projectComplianceMappings.devProjectId, input.devProjectId)
                    ),
                ]);

                const closedStatuses = new Set(["mitigated", "closed", "treated", "accepted", "transferred"]);
                const openScenarios = scenarios.filter((s: any) => !closedStatuses.has(String(s.status || "").toLowerCase()));
                const now = new Date();
                let transitionedRisks = 0;

                if (input.openRiskAction !== "keep_open" && openScenarios.length > 0) {
                    const targetStatus = input.openRiskAction === "mark_mitigated" ? "mitigated" : "accepted";
                    for (const sc of openScenarios) {
                        const inherentScore = Number(sc.inherentScore || (Number(sc.likelihood || 3) * Number(sc.impact || 3)));
                        const nextResidualScore = targetStatus === "mitigated"
                            ? Math.max(1, Math.min(inherentScore, Math.round(inherentScore / 3)))
                            : (sc.residualScore ?? inherentScore);
                        const nextResidualRisk = getMatrixScoreLevel(nextResidualScore);

                        const noteLine = targetStatus === "accepted" && input.acceptanceRationale?.trim()
                            ? `[Launch Risk Acceptance by ${input.approverName.trim()}]: ${input.acceptanceRationale.trim()}`
                            : `[Launch Sign-Off Mitigated by ${input.approverName.trim()}]`;

                        await db.update(riskScenarios)
                            .set({
                                status: targetStatus,
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                customMitigationPlan: sc.customMitigationPlan
                                    ? `${sc.customMitigationPlan}\n${noteLine}`
                                    : noteLine,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskScenarios.id, sc.id), eq(riskScenarios.clientId, input.clientId)));

                        await db.update(riskAssessments)
                            .set({
                                status: mapScenarioStatusToAssessmentEnum(targetStatus),
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskAssessments.riskId, sc.id), eq(riskAssessments.clientId, input.clientId)));

                        transitionedRisks++;
                    }
                }

                let completedModels = 0;
                if (input.markThreatModelsCompleted && models.length > 0) {
                    const activeModels = models.filter((m: any) => m.status !== "completed");
                    if (activeModels.length > 0) {
                        await db.update(threatModels)
                            .set({ status: "completed", updatedAt: now } as any)
                            .where(and(
                                eq(threatModels.clientId, input.clientId),
                                eq(threatModels.devProjectId, input.devProjectId)
                            ));
                        completedModels = activeModels.length;
                    }
                }

                const remainingOpenCount = input.openRiskAction === "keep_open" ? openScenarios.length : 0;
                const mitigatedOrAcceptedCount = scenarios.length - remainingOpenCount;
                const doneTasksCount = tasks.filter((t: any) => t.status === "done").length;

                const evidenceCode = `LAUNCH-APP-${input.devProjectId}`;
                const [existingSbomEv] = await db.select({ status: evidence.status, title: evidence.title })
                    .from(evidence)
                    .where(and(eq(evidence.clientId, input.clientId), eq(evidence.evidenceId, `SBOM-APP-${input.devProjectId}`)))
                    .limit(1);
                const summaryLines = [
                    `Application: ${proj.name}${input.releaseVersion ? ` (${input.releaseVersion.trim()})` : ""}`,
                    `Approved By: ${input.approverName.trim()}`,
                    `Sign-Off Date: ${now.toISOString()}`,
                    `Threat Models: ${models.length} (${input.markThreatModelsCompleted ? models.length : models.filter((m: any) => m.status === "completed").length} completed)`,
                    `Risks: ${scenarios.length} total · ${mitigatedOrAcceptedCount} mitigated/accepted · ${remainingOpenCount} open`,
                    `Remediation Tasks: ${doneTasksCount}/${tasks.length} completed`,
                    `Mapped Controls: ${mappings.length}`,
                    `SBOM Status: ${existingSbomEv ? `${existingSbomEv.status} (${existingSbomEv.title})` : "Not uploaded"}`,
                    ...(input.acceptanceRationale?.trim() ? [`Risk Acceptance Rationale: ${input.acceptanceRationale.trim()}`] : []),
                    ...(input.signOffNotes?.trim() ? [`Notes: ${input.signOffNotes.trim()}`] : []),
                ].join("\n");

                const [existingSignOff] = await db.select()
                    .from(evidence)
                    .where(and(eq(evidence.clientId, input.clientId), eq(evidence.evidenceId, evidenceCode)))
                    .limit(1);

                const [preferredControl] = await db.select({ id: clientControls.id })
                    .from(clientControls)
                    .where(eq(clientControls.clientId, input.clientId))
                    .limit(1);

                if (existingSignOff) {
                    await db.update(evidence)
                        .set({
                            title: `Launch Security Sign-Off: ${proj.name}${input.releaseVersion ? ` (${input.releaseVersion.trim()})` : ""}`,
                            description: summaryLines,
                            status: "verified",
                            systemId: `dev-project-${input.devProjectId}`,
                            lastVerified: now,
                            updatedAt: now,
                        } as any)
                        .where(eq(evidence.id, existingSignOff.id));
                } else if (preferredControl?.id) {
                    await db.insert(evidence).values({
                        clientId: input.clientId,
                        clientControlId: preferredControl.id,
                        evidenceId: evidenceCode,
                        title: `Launch Security Sign-Off: ${proj.name}${input.releaseVersion ? ` (${input.releaseVersion.trim()})` : ""}`,
                        description: summaryLines,
                        type: "Launch Security Sign-Off",
                        framework: "AppSec",
                        status: "verified",
                        systemId: `dev-project-${input.devProjectId}`,
                        owner: input.approverName.trim(),
                        lastVerified: now,
                        createdAt: now,
                        updatedAt: now,
                    } as any);
                }

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "approve",
                    entityType: "dev_project_launch_signoff",
                    entityId: input.devProjectId,
                    details: {
                        evidenceCode,
                        approverName: input.approverName.trim(),
                        releaseVersion: input.releaseVersion?.trim() || null,
                        openRiskAction: input.openRiskAction,
                        transitionedRisks,
                        completedModels,
                    },
                });

                return {
                    success: true,
                    evidenceCode,
                    transitionedRisks,
                    completedModels,
                    signedOffAt: now.toISOString(),
                };
            }),

        getGitVerificationHistory: clientProcedure
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                const rows = await db.select({
                    id: auditLogs.id,
                    details: auditLogs.details,
                    createdAt: auditLogs.createdAt,
                })
                    .from(auditLogs)
                    .where(and(
                        eq(auditLogs.clientId, input.clientId),
                        eq(auditLogs.entityType, "git_verification_scan"),
                        eq(auditLogs.entityId, input.devProjectId)
                    ))
                    .orderBy(desc(auditLogs.id))
                    .limit(15);

                const history: GitScanSnapshot[] = [];
                for (const row of rows) {
                    if (!row.details) continue;
                    try {
                        const parsed = typeof row.details === "string" ? JSON.parse(row.details) : row.details;
                        if (parsed && typeof parsed.commitSha === "string") {
                            history.push(parsed as GitScanSnapshot);
                        }
                    } catch {
                        // Skip malformed log entries
                    }
                }
                return history;
            }),

        verifyGitMitigations: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                repoUrl: z.string().optional(),
                branch: z.string().optional(),
                githubToken: z.string().optional(),
                asvsLevel: z.enum(["L1", "L2", "L3"]).optional(),
                verificationMode: z.enum(["asvs", "ai"]).optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [proj] = await db.select()
                    .from(devProjects)
                    .where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId)))
                    .limit(1);

                if (!proj) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Application project not found" });
                }

                const effectiveUrl = (input.repoUrl || proj.repositoryUrl || "").trim();
                if (!effectiveUrl) {
                    throw new TRPCError({
                        code: "BAD_REQUEST",
                        message: "Please enter a GitHub Repository URL (e.g. https://github.com/org/repo).",
                    });
                }

                // Persist repo URL back on the project if it was empty
                if (!proj.repositoryUrl && effectiveUrl) {
                    await db.update(devProjects)
                        .set({ repositoryUrl: effectiveUrl, updatedAt: new Date() } as any)
                        .where(eq(devProjects.id, proj.id));
                }

                const [projectRisks, projectMappings, prevLogRows] = await Promise.all([
                    db.select()
                        .from(riskScenarios)
                        .where(and(
                            eq(riskScenarios.clientId, input.clientId),
                            eq(riskScenarios.devProjectId, input.devProjectId)
                        )),
                    db.select({ requirementId: projectComplianceMappings.requirementId })
                        .from(projectComplianceMappings)
                        .where(eq(projectComplianceMappings.devProjectId, input.devProjectId)),
                    db.select({ details: auditLogs.details })
                        .from(auditLogs)
                        .where(and(
                            eq(auditLogs.clientId, input.clientId),
                            eq(auditLogs.entityType, "git_verification_scan"),
                            eq(auditLogs.entityId, input.devProjectId)
                        ))
                        .orderBy(desc(auditLogs.id))
                        .limit(14),
                ]);

                const declaredTags = Array.isArray(proj.techStack) ? (proj.techStack as string[]) : [];
                const declaredAsvsTag = declaredTags.find((t) => String(t).startsWith("ASVS:") || String(t).startsWith("AISVS:"));
                const declaredLevel = declaredAsvsTag
                    ? (String(declaredAsvsTag).replace(/^(AISVS|ASVS):/, "").trim().toUpperCase() as "L1" | "L2" | "L3")
                    : undefined;
                const effectiveAsvsLevel: "L1" | "L2" | "L3" =
                    input.asvsLevel ||
                    (declaredLevel === "L1" || declaredLevel === "L2" || declaredLevel === "L3" ? declaredLevel : "L2");

                const isAiProject = declaredTags.some((t) => /^(AI_SCOPE:TRUE|AISVS:)/i.test(String(t)));
                const effectiveVerificationMode = input.verificationMode || (isAiProject ? "ai" : "asvs");

                const appContextText = [
                    proj.name,
                    proj.description,
                    ...declaredTags,
                ].filter(Boolean).join(" ");

                try {
                    const snapshot = await fetchGitHubRepoSnapshot({
                        repoUrl: effectiveUrl,
                        branch: input.branch,
                        githubToken: input.githubToken,
                    });

                    const report = evaluateGitEvidence({
                        repoUrl: effectiveUrl,
                        owner: snapshot.owner,
                        repo: snapshot.repo,
                        branch: snapshot.branch,
                        commitSha: snapshot.commitSha,
                        asvsLevel: effectiveAsvsLevel,
                        verificationMode: effectiveVerificationMode,
                        mappedControlIds: projectMappings.map((m: any) => String(m.requirementId || "")),
                        appContextText,
                        allPaths: snapshot.allPaths,
                        fileContents: snapshot.fileContents,
                        projectRisks: projectRisks as any[],
                    });

                    // Live CVE enrichment via Google OSV.dev batch API (non-blocking)
                    if (report.sbom) {
                        report.sbom = await enrichSbomWithOsvCves(report.sbom, 5000);
                    }

                    const previousSnapshots: GitScanSnapshot[] = [];
                    for (const r of prevLogRows) {
                        if (!r.details) continue;
                        try {
                            const parsed = typeof r.details === "string" ? JSON.parse(r.details) : r.details;
                            if (parsed && typeof parsed.commitSha === "string") {
                                previousSnapshots.push(parsed as GitScanSnapshot);
                            }
                        } catch {
                            // Ignore malformed historical entries
                        }
                    }

                    const currentSnapshot: GitScanSnapshot = {
                        commitSha: report.commitSha,
                        branch: report.branch,
                        repoUrl: report.repoUrl,
                        asvsLevel: report.asvsLevel,
                        verificationMode: report.verificationMode,
                        controlsInScope: report.summary.controlsInScope,
                        controlsVerified: report.summary.controlsVerified,
                        controlsGaps: report.summary.controlsNotFound + report.summary.controlsPartial,
                        risksVerified: report.summary.risksVerified,
                        totalRisks: report.risks.length,
                        sbomComponents: report.sbom?.summary.totalComponents ?? 0,
                        criticalHighCves: report.sbom?.summary.criticalOrHighVulnCount ?? 0,
                        scannedAt: report.scannedAt,
                    };

                    const prev = previousSnapshots[0] || null;
                    const drift: GitScanDrift | null = prev
                        ? {
                              previousCommitSha: prev.commitSha,
                              previousScannedAt: prev.scannedAt,
                              deltaControlsVerified: currentSnapshot.controlsVerified - prev.controlsVerified,
                              deltaControlsGaps: currentSnapshot.controlsGaps - prev.controlsGaps,
                              deltaRisksVerified: currentSnapshot.risksVerified - prev.risksVerified,
                              deltaCriticalHighCves: currentSnapshot.criticalHighCves - prev.criticalHighCves,
                          }
                        : null;

                    // Persist scan snapshot for drift & audit history
                    if (ctx?.user?.id != null) {
                        await db.insert(auditLogs).values({
                            userId: ctx.user.id,
                            clientId: input.clientId,
                            action: "update",
                            entityType: "git_verification_scan",
                            entityId: input.devProjectId,
                            details: JSON.stringify(currentSnapshot),
                            severity: "info",
                        } as any);
                    }

                    return {
                        ...report,
                        drift,
                        scanHistory: [currentSnapshot, ...previousSnapshots].slice(0, 15),
                    };
                } catch (err: any) {
                    throw new TRPCError({
                        code: "BAD_REQUEST",
                        message: err?.message || "Failed to inspect GitHub repository",
                    });
                }
            }),

        applyGitVerification: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                repoUrl: z.string(),
                commitSha: z.string(),
                branch: z.string(),
                approvedRiskIds: z.array(z.number()).default([]),
                approvedControlCodes: z.array(z.string()).default([]),
                evidenceSummary: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [proj] = await db.select()
                    .from(devProjects)
                    .where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId)))
                    .limit(1);

                if (!proj) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Application project not found" });
                }

                const now = new Date();
                const shortSha = String(input.commitSha || "HEAD").slice(0, 8);
                let mitigatedRisksCount = 0;

                if (input.approvedRiskIds.length > 0) {
                    const scenarios = await db.select()
                        .from(riskScenarios)
                        .where(and(
                            eq(riskScenarios.clientId, input.clientId),
                            eq(riskScenarios.devProjectId, input.devProjectId),
                            inArray(riskScenarios.id, input.approvedRiskIds)
                        ));

                    for (const sc of scenarios) {
                        const inherentScore = Number(sc.inherentScore || (Number(sc.likelihood || 3) * Number(sc.impact || 3)));
                        const nextResidualScore = Math.max(1, Math.min(inherentScore, Math.round(inherentScore / 3)));
                        const nextResidualRisk = getMatrixScoreLevel(nextResidualScore);
                        const proofLine = `[Git Verified @ ${shortSha} (${input.branch})]: Implementation evidence confirmed in ${input.repoUrl}`;

                        await db.update(riskScenarios)
                            .set({
                                status: "mitigated",
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                customMitigationPlan: sc.customMitigationPlan
                                    ? `${sc.customMitigationPlan}\n${proofLine}`
                                    : proofLine,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskScenarios.id, sc.id), eq(riskScenarios.clientId, input.clientId)));

                        await db.update(riskAssessments)
                            .set({
                                status: mapScenarioStatusToAssessmentEnum("mitigated"),
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskAssessments.riskId, sc.id), eq(riskAssessments.clientId, input.clientId)));

                        mitigatedRisksCount++;
                    }
                }

                let implementedControlsCount = 0;
                if (input.approvedControlCodes.length > 0) {
                    const matchedControls = await db.select({
                        clientControlId: clientControls.id,
                        code: controls.controlId,
                    })
                        .from(clientControls)
                        .innerJoin(controls, eq(clientControls.controlId, controls.id))
                        .where(and(
                            eq(clientControls.clientId, input.clientId),
                            inArray(controls.controlId, input.approvedControlCodes)
                        ));

                    if (matchedControls.length > 0) {
                        const ccIds = matchedControls.map((m: any) => m.clientControlId);
                        await db.update(clientControls)
                            .set({ status: "implemented", updatedAt: now } as any)
                            .where(and(eq(clientControls.clientId, input.clientId), inArray(clientControls.id, ccIds)));
                        implementedControlsCount = ccIds.length;
                    }

                    // Also mark any matching projectComplianceMappings as implemented
                    await db.update(projectComplianceMappings)
                        .set({
                            status: "implemented",
                            notes: `Verified in Git commit ${shortSha} (${input.repoUrl})`,
                        } as any)
                        .where(and(
                            eq(projectComplianceMappings.devProjectId, input.devProjectId),
                            inArray(projectComplianceMappings.requirementId, input.approvedControlCodes)
                        ));
                }

                // Publish auditable GIT-VERIFY-<devProjectId> evidence artifact
                const evidenceCode = `GIT-VERIFY-${input.devProjectId}`;
                const evDesc = [
                    `Git Code Verification Evidence for ${proj.name}`,
                    `Repository: ${input.repoUrl}`,
                    `Branch: ${input.branch} · Commit: ${input.commitSha}`,
                    `Verified At: ${now.toISOString()}`,
                    `Risks Marked Mitigated: ${mitigatedRisksCount}`,
                    `Controls Marked Implemented: ${implementedControlsCount} (${input.approvedControlCodes.join(", ") || "none"})`,
                    ...(input.evidenceSummary ? [`Summary: ${input.evidenceSummary}`] : []),
                ].join("\n");

                const [existingEv] = await db.select()
                    .from(evidence)
                    .where(and(eq(evidence.clientId, input.clientId), eq(evidence.evidenceId, evidenceCode)))
                    .limit(1);

                const [preferredControl] = await db.select({ id: clientControls.id })
                    .from(clientControls)
                    .where(eq(clientControls.clientId, input.clientId))
                    .limit(1);

                if (existingEv) {
                    await db.update(evidence)
                        .set({
                            title: `Git Code Verification: ${proj.name} (${shortSha})`,
                            description: evDesc,
                            status: "verified",
                            location: input.repoUrl,
                            systemId: `dev-project-${input.devProjectId}`,
                            lastVerified: now,
                            updatedAt: now,
                        } as any)
                        .where(eq(evidence.id, existingEv.id));
                } else if (preferredControl?.id) {
                    await db.insert(evidence).values({
                        clientId: input.clientId,
                        clientControlId: preferredControl.id,
                        evidenceId: evidenceCode,
                        title: `Git Code Verification: ${proj.name} (${shortSha})`,
                        description: evDesc,
                        type: "Git Code Verification",
                        framework: "OWASP ASVS 5.0.0",
                        status: "verified",
                        location: input.repoUrl,
                        systemId: `dev-project-${input.devProjectId}`,
                        owner: ctx.user?.name || "Audit & Assurance",
                        lastVerified: now,
                        createdAt: now,
                        updatedAt: now,
                    } as any);
                }

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "verify",
                    entityType: "git_mitigation_verification",
                    entityId: input.devProjectId,
                    details: {
                        evidenceCode,
                        repoUrl: input.repoUrl,
                        commitSha: input.commitSha,
                        mitigatedRisksCount,
                        implementedControlsCount,
                    },
                });

                return {
                    success: true,
                    evidenceCode,
                    mitigatedRisksCount,
                    implementedControlsCount,
                    commitSha: input.commitSha,
                };
            }),

        ingestProjectSbom: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                devProjectId: z.number(),
                sbomJson: z.string().min(2),
                commitSha: z.string().optional(),
                releaseVersion: z.string().optional(),
                autoMitigateSupplyChainRisks: z.boolean().default(true),
                createCveRisks: z.boolean().default(false),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const [proj] = await db.select()
                    .from(devProjects)
                    .where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId)))
                    .limit(1);

                if (!proj) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Application project not found" });
                }

                let summary;
                try {
                    summary = parseSbomDocument(input.sbomJson);
                } catch (err: any) {
                    throw new TRPCError({
                        code: "BAD_REQUEST",
                        message: err?.message || "Invalid CycloneDX or SPDX JSON document",
                    });
                }

                const check = isSbomSatisfyingSupplyChainControls(summary);
                const now = new Date();
                const evidenceCode = `SBOM-APP-${input.devProjectId}`;
                const shortSha = input.commitSha ? input.commitSha.slice(0, 8) : null;

                const descLines = [
                    `Application: ${proj.name}${input.releaseVersion ? ` (${input.releaseVersion})` : ""}${shortSha ? ` @ ${shortSha}` : ""}`,
                    `Format: ${summary.format.toUpperCase()} ${summary.specVersion} (${summary.subjectName})`,
                    `Components: ${summary.totalComponents} · Unique Suppliers: ${summary.uniqueSuppliers.length}`,
                    `Licenses: ${summary.copyleftComponentCount} copyleft · ${summary.unknownLicenseCount} unknown`,
                    `Vulnerabilities: ${summary.vulnerabilities.length} total (${summary.criticalOrHighVulnCount} Critical/High)`,
                    `Assessment: ${check.reason}`,
                ].join("\n");

                const [existingEv] = await db.select()
                    .from(evidence)
                    .where(and(eq(evidence.clientId, input.clientId), eq(evidence.evidenceId, evidenceCode)))
                    .limit(1);

                const [preferredControl] = await db.select({ id: clientControls.id })
                    .from(clientControls)
                    .where(eq(clientControls.clientId, input.clientId))
                    .limit(1);

                const evStatus = summary.criticalOrHighVulnCount === 0 ? "verified" : "pending";
                if (existingEv) {
                    await db.update(evidence)
                        .set({
                            title: `SBOM (${summary.format.toUpperCase()} ${summary.specVersion}): ${proj.name}`,
                            description: descLines,
                            status: evStatus,
                            systemId: `dev-project-${input.devProjectId}`,
                            lastVerified: now,
                            updatedAt: now,
                        } as any)
                        .where(eq(evidence.id, existingEv.id));
                } else if (preferredControl?.id) {
                    await db.insert(evidence).values({
                        clientId: input.clientId,
                        clientControlId: preferredControl.id,
                        evidenceId: evidenceCode,
                        title: `SBOM (${summary.format.toUpperCase()} ${summary.specVersion}): ${proj.name}`,
                        description: descLines,
                        type: "SBOM Artifact",
                        framework: "OWASP SCVS",
                        status: evStatus,
                        systemId: `dev-project-${input.devProjectId}`,
                        owner: ctx.user?.name || "AppSec",
                        lastVerified: now,
                        createdAt: now,
                        updatedAt: now,
                    } as any);
                }

                // 1. Auto-mitigate supply-chain Threat Model risks if 0 Critical/High CVEs
                let mitigatedSupplyChainRisks = 0;
                let updatedControlsCount = 0;
                if (input.autoMitigateSupplyChainRisks && check.asvs15Satisfied) {
                    const scenarios = await db.select()
                        .from(riskScenarios)
                        .where(and(
                            eq(riskScenarios.clientId, input.clientId),
                            eq(riskScenarios.devProjectId, input.devProjectId)
                        ));

                    const closedSet = new Set(["mitigated", "closed", "accepted", "transferred"]);
                    const supplyChainRe = /\b(supply chain|sbom|dependency|dependencies|package|scvs|llm03|third-party|artifact|software component)\b/i;

                    for (const sc of scenarios) {
                        if (closedSet.has(String(sc.status || "").toLowerCase())) continue;
                        const blob = `${sc.title || ""} ${sc.description || ""} ${sc.category || ""} ${sc.owaspCategory || ""}`;
                        if (!supplyChainRe.test(blob)) continue;

                        const inherentScore = Number(sc.inherentScore || 9);
                        const nextResidualScore = Math.max(1, Math.min(inherentScore, Math.round(inherentScore / 3)));
                        const nextResidualRisk = getMatrixScoreLevel(nextResidualScore);
                        const proof = `[SBOM Verified: ${summary.format.toUpperCase()} ${summary.specVersion} · ${summary.totalComponents} components · 0 Critical/High CVEs]`;

                        await db.update(riskScenarios)
                            .set({
                                status: "mitigated",
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                customMitigationPlan: sc.customMitigationPlan ? `${sc.customMitigationPlan}\n${proof}` : proof,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskScenarios.id, sc.id), eq(riskScenarios.clientId, input.clientId)));

                        await db.update(riskAssessments)
                            .set({
                                status: mapScenarioStatusToAssessmentEnum("mitigated"),
                                residualScore: nextResidualScore,
                                residualRisk: nextResidualRisk,
                                updatedAt: now,
                            } as any)
                            .where(and(eq(riskAssessments.riskId, sc.id), eq(riskAssessments.clientId, input.clientId)));

                        mitigatedSupplyChainRisks++;
                    }

                    // Mark SCVS-1.4, SCVS-2.1, and ASVS5-V15.2.1 / ASVS5-V15.2 controls implemented if present
                    const sbomControlCodes = ["SCVS-1.4", "SCVS-2.1", "ASVS5-V15.2.1", "ASVS5-V15.2.2"];
                    const matchedCC = await db.select({ id: clientControls.id })
                        .from(clientControls)
                        .innerJoin(controls, eq(clientControls.controlId, controls.id))
                        .where(and(
                            eq(clientControls.clientId, input.clientId),
                            inArray(controls.controlId, sbomControlCodes)
                        ));
                    if (matchedCC.length > 0) {
                        await db.update(clientControls)
                            .set({ status: "implemented", updatedAt: now } as any)
                            .where(and(eq(clientControls.clientId, input.clientId), inArray(clientControls.id, matchedCC.map((m: any) => m.id))));
                        updatedControlsCount = matchedCC.length;
                    }
                    await db.update(projectComplianceMappings)
                        .set({ status: "implemented", notes: `Verified via ${evidenceCode} (${summary.format.toUpperCase()})` } as any)
                        .where(and(
                            eq(projectComplianceMappings.devProjectId, input.devProjectId),
                            inArray(projectComplianceMappings.requirementId, sbomControlCodes)
                        ));
                }

                // 2. Opt-in: auto-create open Risk Register entries for Critical/High CVEs
                let createdCveRisksCount = 0;
                if (input.createCveRisks && summary.vulnerabilities.length > 0) {
                    const highCves = summary.vulnerabilities
                        .filter((v) => v.severity === "critical" || v.severity === "high")
                        .slice(0, 15);

                    const existingTitles = new Set(
                        (await db.select({ title: riskScenarios.title })
                            .from(riskScenarios)
                            .where(and(eq(riskScenarios.clientId, input.clientId), eq(riskScenarios.devProjectId, input.devProjectId)))
                        ).map((r: any) => String(r.title || "").toLowerCase())
                    );

                    for (const vuln of highCves) {
                        const title = `SBOM Vulnerability ${vuln.id} (${vuln.severity.toUpperCase()})`;
                        if (existingTitles.has(title.toLowerCase())) continue;

                        const likelihood = vuln.severity === "critical" ? 5 : 4;
                        const impact = vuln.severity === "critical" ? 5 : 4;
                        const inherentScore = likelihood * impact;
                        const inherentRisk = getMatrixScoreLevel(inherentScore);
                        const desc = `${vuln.description || `Critical/High vulnerability ${vuln.id} detected in SBOM for ${proj.name}.`}${vuln.affectedRefs.length > 0 ? ` Affected: ${vuln.affectedRefs.join(", ")}` : ""}`;

                        const [savedScenario] = await db.insert(riskScenarios).values({
                            clientId: input.clientId,
                            devProjectId: input.devProjectId,
                            assessmentType: "project",
                            title,
                            description: desc,
                            likelihood: String(likelihood),
                            impact: String(impact),
                            inherentScore,
                            inherentRisk,
                            category: "Supply Chain",
                            owaspCategory: "SCVS / ASVS5-V15",
                            status: "open",
                            updatedAt: now,
                        } as any).returning();

                        await db.insert(riskAssessments).values({
                            clientId: input.clientId,
                            assessmentId: `SBOM-CVE-${input.devProjectId}-${Date.now()}-${createdCveRisksCount + 1}`,
                            title,
                            threatDescription: desc,
                            likelihood: String(likelihood),
                            impact: String(impact),
                            inherentScore,
                            inherentRisk,
                            riskId: savedScenario.id,
                            projectId: input.devProjectId,
                            category: "Supply Chain",
                            owaspCategory: "SCVS / ASVS5-V15",
                            status: mapScenarioStatusToAssessmentEnum("open"),
                            contextSnapshot: {
                                source: "SBOM Ingestion",
                                evidenceCode,
                                cveId: vuln.id,
                                severity: vuln.severity,
                                affectedRefs: vuln.affectedRefs,
                            },
                            createdAt: now,
                            updatedAt: now,
                        } as any);

                        createdCveRisksCount++;
                    }
                }

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "create",
                    entityType: "project_sbom",
                    entityId: input.devProjectId,
                    details: {
                        evidenceCode,
                        format: summary.format,
                        totalComponents: summary.totalComponents,
                        criticalOrHighVulnCount: summary.criticalOrHighVulnCount,
                        mitigatedSupplyChainRisks,
                        updatedControlsCount,
                        createdCveRisksCount,
                    },
                });

                return {
                    success: true,
                    evidenceCode,
                    summary,
                    controlCheck: check,
                    mitigatedSupplyChainRisks,
                    updatedControlsCount,
                    createdCveRisksCount,
                };
            }),
    });
};
