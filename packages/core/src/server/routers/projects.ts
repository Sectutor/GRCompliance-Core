import { uiText, chromeLocale } from "../../i18n/chromeLocale";

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getDb } from "../../db";
import { eq, desc, and, sql, inArray, or, like } from "drizzle-orm";
import { logActivity } from "../../lib/audit";
import * as schema from "../../schema";
import {
    projects,
    devProjects,
    riskScenarios,
    riskAssessments,
    threatModels,
    projectComplianceMappings,
    projectTasks,
    assets,
    aiSystems,
    aiImpactAssessments,
    vendors,
    threats,
    clientControls,
    controls,
    evidence,
    integrations,
} from "../../schema";
import { checkClientEditor } from "../trpc";
import { authorizeWorkspace, canEditWorkspace } from "../workspaceAccess";
import { mergeAiSystemTag, parseLinkedAiSystemIds } from "../../lib/aiThreatModeling";
import { ALL_SUPPORTED_METHODOLOGIES } from "../../lib/threatMethodologies";
import { ensureThreatModelMethodologyColumn } from "./threatModels";
import { computeAssurancePostureFromControls } from "../../lib/assuranceThreatBridge";

function parseLinkedSecurityProjectIds(techStack?: string[] | null): number[] {
    if (!Array.isArray(techStack)) return [];
    return techStack
        .filter((t) => typeof t === "string" && t.startsWith("SEC_PROJ:"))
        .map((t) => Number(t.replace("SEC_PROJ:", "").trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
}

export const createProjectsRouter = (t: any, clientProcedure: any) => {
    return t.router({
        list: clientProcedure
            .input(z.object({
                clientId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                await ensureThreatModelMethodologyColumn(db);
                const projectRows = await db.select()
                    .from(projects)
                    .where(eq(projects.clientId, input.clientId))
                    .orderBy(desc(projects.updatedAt));

                if (projectRows.length === 0) return [];

                const projectIds = projectRows.map((p: any) => p.id);

                const [
                    devProjRows,
                    modelRows,
                    assessmentRows,
                    scenarioRows,
                    mappingRows,
                    taskRows,
                ] = await Promise.all([
                    db.select().from(devProjects).where(eq(devProjects.clientId, input.clientId)),
                    db.select().from(threatModels).where(eq(threatModels.clientId, input.clientId)),
                    db.select().from(riskAssessments).where(eq(riskAssessments.clientId, input.clientId)),
                    db.select().from(riskScenarios).where(eq(riskScenarios.clientId, input.clientId)),
                    db.select().from(projectComplianceMappings).where(inArray(projectComplianceMappings.projectId, projectIds)),
                    db.select().from(projectTasks).where(eq(projectTasks.clientId, input.clientId)),
                ]);

                const closedAssessmentStatuses = new Set(["treated", "approved", "reviewed", "accepted"]);
                const closedScenarioStatuses = new Set(["mitigated", "closed", "treated", "accepted"]);

                return projectRows.map((proj: any) => {
                    const linkedDevProjs = devProjRows.filter((dp: any) =>
                        parseLinkedSecurityProjectIds(dp.techStack).includes(proj.id)
                    );
                    const linkedDevIds = new Set(linkedDevProjs.map((dp: any) => dp.id));

                    const models = modelRows.filter(
                        (m: any) => m.projectId === proj.id || (m.devProjectId && linkedDevIds.has(m.devProjectId))
                    );

                    const scenarios = scenarioRows.filter(
                        (s: any) => s.projectId === proj.id || (s.devProjectId && linkedDevIds.has(s.devProjectId))
                    );
                    const linkedScenarioIds = new Set(scenarios.map((s: any) => s.id));

                    const assessments = assessmentRows.filter(
                        (a: any) => a.projectId === proj.id || (a.riskId && linkedScenarioIds.has(a.riskId))
                    );

                    // Unified risk count preferring assessment rows when linked, plus standalone scenarios
                    const assessedScenarioIds = new Set(assessments.map((a: any) => a.riskId).filter(Boolean));
                    const unassessedScenarios = scenarios.filter((s: any) => !assessedScenarioIds.has(s.id));

                    const totalRisks = assessments.length + unassessedScenarios.length;
                    const mitigatedAssessments = assessments.filter((a: any) =>
                        closedAssessmentStatuses.has(String(a.status || "").toLowerCase())
                    ).length;
                    const mitigatedScenarios = unassessedScenarios.filter((s: any) =>
                        closedScenarioStatuses.has(String(s.status || "").toLowerCase())
                    ).length;
                    const mitigatedRiskCount = mitigatedAssessments + mitigatedScenarios;
                    const openRiskCount = Math.max(0, totalRisks - mitigatedRiskCount);

                    const mappings = mappingRows.filter((m: any) => m.projectId === proj.id);
                    const tasks = taskRows.filter(
                        (t: any) =>
                            (t.sourceType === "project" && t.sourceId === proj.id) ||
                            (t.sourceType === "dev_project" && t.sourceId && linkedDevIds.has(t.sourceId))
                    );

                    const openTaskCount = tasks.filter((t: any) => t.status !== "done").length;
                    const completedTaskCount = tasks.filter((t: any) => t.status === "done").length;
                    const completedModelCount = models.filter((m: any) => m.status === "completed").length;

                    let healthScore: number | null = null;
                    if (totalRisks > 0 || models.length > 0 || mappings.length > 0) {
                        const riskRatio = totalRisks > 0 ? mitigatedRiskCount / totalRisks : 1;
                        const modelRatio = models.length > 0 ? completedModelCount / models.length : 0;
                        const taskRatio = tasks.length > 0 ? completedTaskCount / tasks.length : 1;
                        healthScore = Math.round((riskRatio * 0.5 + modelRatio * 0.25 + taskRatio * 0.25) * 100);
                    }

                    return {
                        ...proj,
                        riskCount: totalRisks,
                        openRiskCount,
                        mitigatedRiskCount,
                        threatModelCount: models.length,
                        completedModelCount,
                        linkedDevProjectCount: linkedDevProjs.length,
                        controlMappingCount: mappings.length,
                        openTaskCount,
                        completedTaskCount,
                        healthScore,
                    };
                });
            }),

        getCrossModuleContext: clientProcedure
            .input(z.object({
                clientId: z.number(),
                projectId: z.number().optional(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                await ensureThreatModelMethodologyColumn(db);

                const [
                    devProjRows,
                    modelRows,
                    assetRows,
                    aiRows,
                    vendorRows,
                    threatRows,
                    assessmentRows,
                    scenarioRows,
                    controlRows,
                    projectMappingRows,
                    integrationRows,
                    taskRows,
                    evidenceRows,
                    aiImpactRows,
                ] = await Promise.all([
                    db.select().from(devProjects).where(eq(devProjects.clientId, input.clientId)).orderBy(desc(devProjects.updatedAt)),
                    db.select().from(threatModels).where(eq(threatModels.clientId, input.clientId)).orderBy(desc(threatModels.updatedAt)),
                    db.select({
                        id: assets.id,
                        name: assets.name,
                        type: assets.type,
                        owner: assets.owner,
                        vendor: assets.vendor,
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
                        euAiActClass: aiSystems.euAiActClass,
                        modelNameVersion: aiSystems.modelNameVersion,
                        status: aiSystems.status,
                    }).from(aiSystems).where(eq(aiSystems.clientId, input.clientId)).orderBy(desc(aiSystems.id)).limit(100),
                    db.select({
                        id: vendors.id,
                        name: vendors.name,
                        description: vendors.description,
                        website: vendors.website,
                        criticality: vendors.criticality,
                    }).from(vendors).where(eq(vendors.clientId, input.clientId)).orderBy(desc(vendors.id)).limit(100),
                    db.select({
                        id: threats.id,
                        threatId: threats.threatId,
                        name: threats.name,
                        category: threats.category,
                        likelihood: threats.likelihood,
                        status: threats.status,
                    }).from(threats).where(eq(threats.clientId, input.clientId)).orderBy(desc(threats.id)).limit(100),
                    db.select({
                        id: riskAssessments.id,
                        assessmentId: riskAssessments.assessmentId,
                        title: riskAssessments.title,
                        projectId: riskAssessments.projectId,
                        riskId: riskAssessments.riskId,
                        inherentRisk: riskAssessments.inherentRisk,
                        residualRisk: riskAssessments.residualRisk,
                        status: riskAssessments.status,
                        category: riskAssessments.category,
                        owaspCategory: riskAssessments.owaspCategory,
                        aiSystemId: riskAssessments.aiSystemId,
                        aiRmfCategory: riskAssessments.aiRmfCategory,
                        asiTag: riskAssessments.asiTag,
                        ai6001Tag: riskAssessments.ai6001Tag,
                        updatedAt: riskAssessments.updatedAt,
                    }).from(riskAssessments).where(eq(riskAssessments.clientId, input.clientId)).orderBy(desc(riskAssessments.updatedAt)).limit(200),
                    db.select({
                        id: riskScenarios.id,
                        projectId: riskScenarios.projectId,
                        devProjectId: riskScenarios.devProjectId,
                    }).from(riskScenarios).where(eq(riskScenarios.clientId, input.clientId)),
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
                    db.select().from(projectComplianceMappings).where(
                        input.projectId
                            ? eq(projectComplianceMappings.projectId, input.projectId)
                            : eq(projectComplianceMappings.id, projectComplianceMappings.id)
                    ).limit(200),
                    db.select({
                        id: integrations.id,
                        provider: integrations.provider,
                        externalAccountId: integrations.externalAccountId,
                    }).from(integrations).where(eq(integrations.clientId, input.clientId)),
                    db.select().from(projectTasks).where(eq(projectTasks.clientId, input.clientId)).orderBy(desc(projectTasks.createdAt)),
                    db.select().from(evidence).where(and(
                        eq(evidence.clientId, input.clientId),
                        or(like(evidence.evidenceId, "TM-%"), like(evidence.systemId, "dev-project-%"))
                    )).orderBy(desc(evidence.updatedAt)).limit(50),
                    db.select({
                        id: aiImpactAssessments.id,
                        aiSystemId: aiImpactAssessments.aiSystemId,
                        status: aiImpactAssessments.status,
                        tier: aiImpactAssessments.tier,
                        overallRiskScore: aiImpactAssessments.overallRiskScore,
                        securityImpact: aiImpactAssessments.securityImpact,
                        assessmentDate: aiImpactAssessments.assessmentDate,
                    }).from(aiImpactAssessments).where(eq(aiImpactAssessments.clientId, input.clientId)).orderBy(desc(aiImpactAssessments.id)).limit(100),
                ]);

                const linkedDevProjects = input.projectId
                    ? devProjRows.filter((dp: any) => parseLinkedSecurityProjectIds(dp.techStack).includes(input.projectId))
                    : [];
                const linkedDevIds = new Set(linkedDevProjects.map((dp: any) => dp.id));

                const linkedThreatModels = input.projectId
                    ? modelRows.filter((m: any) => m.projectId === input.projectId || (m.devProjectId && linkedDevIds.has(m.devProjectId)))
                    : modelRows;
                const linkedModelIds = new Set(linkedThreatModels.map((m: any) => m.id));

                const availableThreatModels = input.projectId
                    ? modelRows.filter((m: any) => !linkedModelIds.has(m.id))
                    : [];

                const linkedScenarioIds = new Set(
                    scenarioRows
                        .filter((s: any) =>
                            input.projectId
                                ? s.projectId === input.projectId || (s.devProjectId && linkedDevIds.has(s.devProjectId))
                                : false
                        )
                        .map((s: any) => s.id)
                );

                const linkedRiskAssessments = input.projectId
                    ? assessmentRows.filter(
                          (a: any) => a.projectId === input.projectId || (a.riskId && linkedScenarioIds.has(a.riskId))
                      )
                    : assessmentRows;

                const filteredTasks = input.projectId
                    ? taskRows.filter(
                          (t: any) =>
                              (t.sourceType === "project" && t.sourceId === input.projectId) ||
                              (t.sourceType === "dev_project" && t.sourceId && linkedDevIds.has(t.sourceId))
                      )
                    : taskRows;

                const modelEvidenceCodes = new Set(linkedThreatModels.map((m: any) => `TM-${m.id}`));
                const filteredEvidence = input.projectId
                    ? evidenceRows.filter(
                          (ev: any) =>
                              modelEvidenceCodes.has(ev.evidenceId) ||
                              (ev.systemId && Array.from(linkedDevIds).some((id) => ev.systemId === `dev-project-${id}`))
                      )
                    : evidenceRows;

                const linkedAiSystemIds = new Set<number>();
                for (const dp of linkedDevProjects as any[]) {
                    for (const id of parseLinkedAiSystemIds(dp.techStack)) linkedAiSystemIds.add(id);
                }
                for (const ra of linkedRiskAssessments as any[]) {
                    if (ra.aiSystemId) linkedAiSystemIds.add(ra.aiSystemId);
                }
                const linkedAiSystems = (aiRows as any[]).filter((ai) => linkedAiSystemIds.has(ai.id));

                const assurancePosture = computeAssurancePostureFromControls(controlRows as any);
                const scvsMonitors: any[] = [];

                return {
                    devProjects: devProjRows,
                    linkedDevProjects,
                    threatModels: linkedThreatModels,
                    availableThreatModels,
                    assets: (assetRows as any[]).map((a) => {
                        const maxVal = Math.max(a.valuationC || 0, a.valuationI || 0, a.valuationA || 0);
                        const criticality = maxVal >= 5 ? "Critical" : maxVal >= 4 ? "High" : maxVal >= 3 ? "Medium" : "Low";
                        return { ...a, criticality };
                    }),
                    aiSystems: aiRows,
                    linkedAiSystems,
                    aiImpactAssessments: aiImpactRows,
                    vendors: vendorRows,
                    threats: threatRows,
                    linkedRiskAssessments,
                    tasks: filteredTasks,
                    workspaceControls: controlRows,
                    assurancePosture,
                    assuranceMappings: projectMappingRows,
                    scvsMonitors,
                    projectEvidence: filteredEvidence,
                    integrations: integrationRows.map((i: any) => ({
                        id: i.id,
                        provider: i.provider,
                        connected: true,
                        externalAccountId: i.externalAccountId,
                    })),
                };
            }),

        linkDevProject: clientProcedure
            .input(z.object({
                clientId: z.number(),
                projectId: z.number(),
                devProjectId: z.number(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();
                const [dp] = await db.select().from(devProjects).where(and(eq(devProjects.id, input.devProjectId), eq(devProjects.clientId, input.clientId))).limit(1);
                if (!dp) throw new TRPCError({ code: "NOT_FOUND", message: "Application not found" });

                const marker = `SEC_PROJ:${input.projectId}`;
                const nextStack = Array.from(new Set([...(Array.isArray(dp.techStack) ? dp.techStack : []), marker]));
                await db.update(devProjects).set({ techStack: nextStack, updatedAt: new Date() }).where(eq(devProjects.id, dp.id));
                await db.update(threatModels).set({ projectId: input.projectId, updatedAt: new Date() }).where(and(eq(threatModels.devProjectId, dp.id), eq(threatModels.clientId, input.clientId)));
                await db.update(riskScenarios).set({ projectId: input.projectId, updatedAt: new Date() }).where(and(eq(riskScenarios.devProjectId, dp.id), eq(riskScenarios.clientId, input.clientId)));

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "update",
                    entityType: "project",
                    entityId: input.projectId,
                    details: { action: "linked_dev_project", devProjectId: dp.id },
                });

                return { success: true };
            }),

        linkThreatModel: clientProcedure
            .input(z.object({
                clientId: z.number(),
                projectId: z.number(),
                threatModelId: z.number(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();
                const [tm] = await db.select().from(threatModels).where(and(eq(threatModels.id, input.threatModelId), eq(threatModels.clientId, input.clientId))).limit(1);
                if (!tm) throw new TRPCError({ code: "NOT_FOUND", message: "Threat model not found" });

                await db.update(threatModels).set({ projectId: input.projectId, updatedAt: new Date() }).where(eq(threatModels.id, tm.id));
                await db.update(riskScenarios).set({ projectId: input.projectId, updatedAt: new Date() }).where(and(eq(riskScenarios.threatModelId, tm.id), eq(riskScenarios.clientId, input.clientId)));

                const linkedScenarios = await db.select({ id: riskScenarios.id }).from(riskScenarios).where(eq(riskScenarios.threatModelId, tm.id));
                if (linkedScenarios.length > 0) {
                    await db.update(riskAssessments)
                        .set({ projectId: input.projectId, updatedAt: new Date() })
                        .where(and(eq(riskAssessments.clientId, input.clientId), inArray(riskAssessments.riskId, linkedScenarios.map((s) => s.id))));
                }

                return { success: true };
            }),

        launchThreatModel: clientProcedure
            .input(z.object({
                clientId: z.number(),
                projectId: z.number(),
                name: z.string().optional(),
                aiSystemId: z.number().optional(),
                methodology: z.string().default("STRIDE").refine(
                    (val) => (ALL_SUPPORTED_METHODOLOGIES as string[]).includes(val),
                    { message: "Unsupported threat modeling methodology" }
                ),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();
                await ensureThreatModelMethodologyColumn(db);
                const [proj] = await db.select().from(projects).where(and(eq(projects.id, input.projectId), eq(projects.clientId, input.clientId))).limit(1);
                if (!proj) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });

                const marker = `SEC_PROJ:${proj.id}`;
                const allDevProjs = await db.select().from(devProjects).where(eq(devProjects.clientId, input.clientId));
                let linkedDev = allDevProjs.find((dp: any) => parseLinkedSecurityProjectIds(dp.techStack).includes(proj.id));

                let aiSystemRecord: any = null;
                if (input.aiSystemId) {
                    const [aiRow] = await db.select().from(aiSystems).where(and(eq(aiSystems.id, input.aiSystemId), eq(aiSystems.clientId, input.clientId))).limit(1);
                    aiSystemRecord = aiRow || null;
                }

                if (!linkedDev) {
                    const crit = String(proj.securityCriticality || "medium").toUpperCase();
                    let initialStack = [marker, `CRIT:${crit}`, "ENV:PRODUCTION", `TYPE:${String(proj.projectType || "it").toUpperCase()}`];
                    if (input.aiSystemId) initialStack = mergeAiSystemTag(initialStack, input.aiSystemId);
                    const [createdDev] = await db.insert(devProjects).values({
                        clientId: input.clientId,
                        name: proj.name,
                        description: proj.description || `Architecture scope for Security Project #${proj.id}`,
                        owner: proj.owner || "Security Architecture",
                        techStack: initialStack,
                    }).returning();
                    linkedDev = createdDev;
                } else if (input.aiSystemId) {
                    const nextStack = mergeAiSystemTag(linkedDev.techStack as string[] | null, input.aiSystemId);
                    if (nextStack.length !== ((linkedDev.techStack as string[] | null)?.length || 0)) {
                        await db.update(devProjects).set({ techStack: nextStack, updatedAt: new Date() }).where(eq(devProjects.id, linkedDev.id));
                    }
                }

                const defaultName = aiSystemRecord
                    ? `${aiSystemRecord.name} — ${input.methodology} Threat Model`
                    : `${proj.name} — ${input.methodology} Threat Model`;

                const [createdModel] = await db.insert(threatModels).values({
                    clientId: input.clientId,
                    devProjectId: linkedDev.id,
                    projectId: proj.id,
                    name: input.name?.trim() || defaultName,
                    methodology: input.methodology,
                    status: "active",
                } as any).returning();

                return { devProjectId: linkedDev.id, threatModelId: createdModel.id };
            }),

        createTask: clientProcedure
            .input(z.object({
                clientId: z.number(),
                projectId: z.number(),
                title: z.string().min(1),
                description: z.string().optional(),
                priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const access = await authorizeWorkspace(ctx, input.clientId, undefined, { type: "mutation" });
                if (!canEditWorkspace(access.clientRole)) {
                    throw new TRPCError({ code: "FORBIDDEN", message: "Read-only workspace access" });
                }
                const db = await getDb();
                const [created] = await db.insert(projectTasks).values({
                    clientId: input.clientId,
                    title: input.title,
                    description: input.description,
                    priority: input.priority,
                    status: "todo",
                    sourceType: "project",
                    sourceId: input.projectId,
                    position: 0,
                } as any).returning();
                return created;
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
                projectId: z.number(),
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
                        eq(projectComplianceMappings.projectId, input.projectId),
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
                    projectId: input.projectId,
                    framework: input.framework,
                    requirementId: input.controlCode,
                    status: input.status,
                    notes: noteText,
                } as any).returning();
                return inserted;
            }),

        get: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                const [project] = await db.select()
                    .from(projects)
                    .where(and(eq(projects.id, input.id), eq(projects.clientId, input.clientId)));

                if (!project) {
                    throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "projectNotFound") });
                }

                return project;
            }),

        create: clientProcedure
            .input(z.object({
                clientId: z.number(),
                name: z.string().min(1),
                description: z.string().optional(),
                projectType: z.enum(["it", "ai", "infra", "privacy"]).default("it"),
                owner: z.string().optional(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                securityCriticality: z.enum(["low", "medium", "high", "critical"]).default("medium"),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                console.log("[ProjectsRouter] Creating project with input:", JSON.stringify(input, null, 2));

                try {
                    const [newProject] = await db.insert(projects)
                        .values({
                            ...input,
                            startDate: input.startDate ? new Date(input.startDate) : null,
                            endDate: input.endDate ? new Date(input.endDate) : null,
                        } as any)
                        .returning();

                    console.log("[ProjectsRouter] Project created successfully:", newProject.id);

                    await logActivity({
                        userId: ctx.user.id,
                        clientId: input.clientId,
                        action: "create",
                        entityType: "project",
                        entityId: newProject.id,
                        details: { name: newProject.name, type: newProject.projectType }
                    });

                    return newProject;
                } catch (error: any) {
                    console.error("[ProjectsRouter] FATAL ERROR creating project:", error);
                    throw new TRPCError({
                        code: "INTERNAL_SERVER_ERROR",
                        message: `Failed to create project: ${error.message || uiText(chromeLocale(), "unknownError")}`
                    });
                }
            }),

        update: clientProcedure
            .input(z.object({
                id: z.number(),
                clientId: z.number(),
                name: z.string().optional(),
                description: z.string().optional(),
                status: z.string().optional(),
                projectType: z.string().optional(),
                owner: z.string().optional(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                securityCriticality: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const db = await getDb();
                const { id, clientId, ...updates } = input;

                const formattedUpdates: any = { ...updates, updatedAt: new Date() };
                if (updates.startDate) formattedUpdates.startDate = new Date(updates.startDate);
                if (updates.endDate) formattedUpdates.endDate = new Date(updates.endDate);

                const [updated] = await db.update(projects)
                    .set(formattedUpdates)
                    .where(and(eq(projects.id, id), eq(projects.clientId, clientId)))
                    .returning();

                await logActivity({
                    userId: ctx.user.id,
                    clientId: clientId,
                    action: "update",
                    entityType: "project",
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

                // Check dependencies or handle cascade in application logic if needed
                // For now, simple delete
                await db.delete(projects)
                    .where(and(eq(projects.id, input.id), eq(projects.clientId, input.clientId)));

                await logActivity({
                    userId: ctx.user.id,
                    clientId: input.clientId,
                    action: "delete",
                    entityType: "project",
                    entityId: input.id,
                    details: {}
                });

                return { success: true };
            }),

        getProjectSecurityPosture: clientProcedure
            .input(z.object({
                projectId: z.number(),
                clientId: z.number(),
            }))
            .query(async ({ input }: any) => {
                try {
                    const db = await getDb();
                    await ensureThreatModelMethodologyColumn(db);

                    const allDevProjs = await db.select()
                        .from(devProjects)
                        .where(eq(devProjects.clientId, input.clientId));
                    const linkedDevIds = allDevProjs
                        .filter((dp: any) => parseLinkedSecurityProjectIds(dp.techStack).includes(input.projectId))
                        .map((dp: any) => dp.id);

                    const scenarios = linkedDevIds.length > 0
                        ? await db.select().from(schema.riskScenarios).where(
                            or(
                                eq(schema.riskScenarios.projectId, input.projectId),
                                inArray(schema.riskScenarios.devProjectId, linkedDevIds)
                            )
                        )
                        : await db.select().from(schema.riskScenarios).where(eq(schema.riskScenarios.projectId, input.projectId));

                    const linkedScenarioIds = scenarios.map((s: any) => s.id);

                    const assessments = linkedScenarioIds.length > 0
                        ? await db.select().from(schema.riskAssessments).where(
                            or(
                                eq(schema.riskAssessments.projectId, input.projectId),
                                inArray(schema.riskAssessments.riskId, linkedScenarioIds)
                            )
                        )
                        : await db.select().from(schema.riskAssessments).where(eq(schema.riskAssessments.projectId, input.projectId));

                    const compliance = await db.select()
                        .from(schema.projectComplianceMappings)
                        .where(eq(schema.projectComplianceMappings.projectId, input.projectId));

                    const models = linkedDevIds.length > 0
                        ? await db.select().from(schema.threatModels).where(
                            or(
                                eq(schema.threatModels.projectId, input.projectId),
                                inArray(schema.threatModels.devProjectId, linkedDevIds)
                            )
                        )
                        : await db.select().from(schema.threatModels).where(eq(schema.threatModels.projectId, input.projectId));

                    // Fetch treatments for all assessments in this project
                    const assessmentIds = assessments.map(a => a.id);
                    let treatments: any[] = [];
                    if (assessmentIds.length > 0) {
                        treatments = await db.select()
                            .from(schema.riskTreatments)
                            .where(inArray(schema.riskTreatments.riskAssessmentId, assessmentIds));
                    }

                    // Aggregation logic
                    const riskStats = {
                        total: assessments.length,
                        high: assessments.filter((r: any) => r.inherentRisk === 'High' || r.inherentRisk === 'Critical' || (r.inherentScore || 0) >= 15).length,
                        resolved: assessments.filter((r: any) => r.status === 'approved' || r.status === 'reviewed').length,
                        privacyRisks: assessments.filter((r: any) => r.privacyImpact === true).length,
                    };

                    const treatmentStats = {
                        total: treatments.length,
                        implemented: treatments.filter((t: any) => t.status === 'implemented' || t.status === 'completed').length,
                        averageCompletion: treatments.length > 0
                            ? Math.round(treatments.reduce((acc: number, t: any) => acc + (t.completionPercentage || 0), 0) / treatments.length)
                            : 0
                    };

                    const complianceStats = {
                        total: compliance.length,
                        implemented: compliance.filter((c: any) => c.status === 'implemented' || c.status === 'verified').length,
                        pending: compliance.filter((c: any) => c.status === 'pending' || c.status === 'in_progress').length,
                    };

                    // CSF Stats (Identify, Protect, Detect, Respond, Recover)
                    const csfFunctions = ['Identify', 'Protect', 'Detect', 'Respond', 'Recover'];
                    const csfStats = csfFunctions.map(func => {
                        const funcRisks = assessments.filter((r: any) => r.csfFunction === func);
                        const avgRisk = funcRisks.length > 0
                            ? 100 - (funcRisks.reduce((acc: number, r: any) => acc + (r.inherentScore || 0), 0) / (funcRisks.length * 25)) * 100
                            : 100; // No risks = 100% maturity for now
                        return { subject: func, A: Math.max(0, Math.min(100, Math.round(avgRisk))) };
                    });

                    // OWASP Stats
                    const owaspCategories = [
                        "Broken Access Control",
                        "Cryptographic Failures",
                        "Injection",
                        "Insecure Design",
                        "Vulnerable Components"
                    ];
                    const owaspStats = owaspCategories.map(cat => {
                        const catRisks = assessments.filter((r: any) => r.owaspCategory === cat);
                        const riskLevel = catRisks.length > 0
                            ? (catRisks.reduce((acc: number, r: any) => acc + (r.inherentScore || 0), 0) / (catRisks.length * 25)) * 100
                            : 0;
                        return { name: cat, score: Math.round(riskLevel) };
                    });

                    // AI RMF Stats
                    const aiRmfCategories = ["Govern", "Map", "Measure", "Manage"];
                    const aiRmfStats = aiRmfCategories.map(cat => {
                        const catRisks = assessments.filter((r: any) => r.aiRmfCategory === cat);
                        const riskLevel = catRisks.length > 0
                            ? (catRisks.reduce((acc: number, r: any) => acc + (r.inherentScore || 0), 0) / (catRisks.length * 25)) * 100
                            : 0;
                        return { name: cat, score: Math.round(riskLevel), count: catRisks.length };
                    });

                    // Residual Risk Profile
                    const residualStats = {
                        critical: assessments.filter((r: any) => r.residualRisk === 'Critical').length,
                        high: assessments.filter((r: any) => r.residualRisk === 'High').length,
                        medium: assessments.filter((r: any) => r.residualRisk === 'Medium').length,
                        low: assessments.filter((r: any) => r.residualRisk === 'Low').length,
                    };

                    // Calculate Overall Posture
                    const complianceRate = complianceStats.total > 0 ? (complianceStats.implemented / complianceStats.total) : 0;
                    const treatmentRate = treatmentStats.total > 0 ? (treatmentStats.implemented / treatmentStats.total) : 1;
                    const riskFactor = riskStats.total > 0 ? (1 - (riskStats.high / riskStats.total)) : 1;
                    const overallPosture = Math.round((complianceRate * 40) + (riskFactor * 30) + (treatmentRate * 30));

                    return {
                        riskStats,
                        treatmentStats,
                        complianceStats,
                        csfStats,
                        owaspStats,
                        aiRmfStats,
                        residualStats,
                        overallPosture,
                        threatModelCount: models.length,
                        lastAssessment: assessments.length > 0 ? assessments[0].updatedAt : null,
                    };
                } catch (error: any) {
                    console.error("[ProjectsRouter] Error fetching security posture:", error);
                    // Return zeroed out stats on error to prevent UI crash
                    return {
                        riskStats: { total: 0, high: 0, resolved: 0, privacyRisks: 0 },
                        treatmentStats: { total: 0, implemented: 0, averageCompletion: 0 },
                        complianceStats: { total: 0, implemented: 0, pending: 0 },
                        csfStats: [],
                        owaspStats: [],
                        aiRmfStats: [],
                        residualStats: { critical: 0, high: 0, medium: 0, low: 0 },
                        overallPosture: 0,
                        threatModelCount: 0,
                        lastAssessment: null,
                    };
                }
            }),

        upsertComplianceMapping: clientProcedure
            .input(z.object({
                projectId: z.number(),
                clientId: z.number(),
                framework: z.string(),
                requirementId: z.string(),
                status: z.string(),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input }: any) => {
                const db = await getDb();

                const existing = await db.select().from(projectComplianceMappings)
                    .where(and(
                        eq(projectComplianceMappings.projectId, input.projectId),
                        eq(projectComplianceMappings.framework, input.framework),
                        eq(projectComplianceMappings.requirementId, input.requirementId)
                    )).limit(1);

                if (existing.length > 0) {
                    return await db.update(projectComplianceMappings)
                        .set({
                            status: input.status,
                            notes: input.notes,
                            updatedAt: new Date()
                        })
                        .where(eq(projectComplianceMappings.id, existing[0].id))
                        .returning();
                } else {
                    return await db.insert(projectComplianceMappings)
                        .values(input as any)
                        .returning();
                }
            }),

        getComplianceMappings: clientProcedure
            .input(z.object({
                projectId: z.number(),
            }))
            .query(async ({ input }: any) => {
                const db = await getDb();
                return await db.select()
                    .from(projectComplianceMappings)
                    .where(eq(projectComplianceMappings.projectId, input.projectId));
            })
    });
};
