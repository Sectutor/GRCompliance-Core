import { z } from "zod";
import * as db from "../../db";
import * as schema from "../../schema";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";

import { router, publicProcedure, premiumClientProcedure as clientProcedure, checkClientEditor } from "../trpc";

import { uiText, chromeLocale } from "../../i18n/chromeLocale";
import { logActivity } from "../../lib/audit";
import { getMatrixScoreLevel } from "../../lib/riskCalculations";

// Procedures that take only a row id must still stay inside the workspace that
// checkClientAccess authorised for the call (ctx.clientId). A platform admin with
// no workspace selected has no ctx.clientId and keeps access, as elsewhere.
async function assertRowInWorkspace(ctx: any, table: any, id: number | null | undefined) {
    const clientId = ctx?.clientId ? Number(ctx.clientId) : null;
    if (!clientId || id === null || id === undefined) return;
    const dbConn = await db.getDb();
    const [row] = await dbConn.select({ clientId: table.clientId }).from(table).where(eq(table.id, id)).limit(1);
    if (!row || row.clientId !== clientId) throw new TRPCError({ code: "FORBIDDEN" });
}

// Child rows carry no client_id; read the parent id so the parent can be checked.
async function parentIdOf(table: any, column: any, id: number): Promise<number | null> {
    const dbConn = await db.getDb();
    const [row] = await dbConn.select({ parentId: column }).from(table).where(eq(table.id, id)).limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return row.parentId ?? null;
}

export const businessContinuitySubRouter = router({


    getDashboardMetrics: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
        const dbConn = await db.getDb();

        // 1. BIA Stats
        const bias = await dbConn.select().from(schema.businessImpactAnalyses).where(eq(schema.businessImpactAnalyses.clientId, input.clientId));
        const completedBias = bias.filter((b: any) => b.status === 'completed' || b.status === 'approved').length;

        // 2. Plan Stats
        const plans = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.clientId, input.clientId));
        // 'active' (live) comes after approval in the plan lifecycle, so it counts as approved too.
        const approvedPlans = plans.filter((p: any) => p.status === 'approved' || p.status === 'active').length;
        const testedPlans = plans.filter((p: any) => p.lastTestedDate).length; // Assuming we will populate this field or derive it from exercises

        // 3. Strategy Stats
        const strategies = await dbConn.select().from(schema.bcStrategies).where(eq(schema.bcStrategies.clientId, input.clientId));

        // 4. Exercise Stats (Global)
        // We need to join plans -> exercises
        const exercises = await dbConn.select({
            id: schema.planExercises.id,
            status: schema.planExercises.status
        })
            .from(schema.planExercises)
            .innerJoin(schema.bcPlans, eq(schema.planExercises.planId, schema.bcPlans.id))
            .where(eq(schema.bcPlans.clientId, input.clientId));

        const completedExercises = exercises.filter((e: any) => (e.status || '').toLowerCase() === 'completed').length;

        // 5. READINESS SCORE CALCULATION (Multi-factor)
        /* 
           Heuristic:
           - 30% BIA Coverage: (Completed BIAs / Total Processes)
           - 40% Plan Coverage: (Approved Plans / Total Processes) 
           - 30% Testing Maturity: (Tests Completed / Total Plans) 
        */
        const processes = await dbConn.select().from(schema.businessProcesses).where(eq(schema.businessProcesses.clientId, input.clientId));
        const totalProcesses = Math.max(processes.length, 1);
        const totalPlansCount = Math.max(plans.length, 1);

        const biaScore = Math.min(completedBias / totalProcesses, 1) * 30;
        const planScore = Math.min(approvedPlans / totalProcesses, 1) * 40;
        const testScore = (completedExercises > 0) ? (Math.min(completedExercises / totalPlansCount, 1) * 30) : 0;

        const readinessScore = Math.min(100, Math.round(biaScore + planScore + testScore));

        return {
            totalBIAs: bias.length,
            completedBIAs: completedBias,
            totalPlans: plans.length,
            approvedPlans: approvedPlans,
            testedPlans: testedPlans,
            totalStrategies: strategies.length,
            totalExercises: exercises.length,
            completedExercises: completedExercises,
            readinessScore: Math.min(readinessScore, 100)
        };
    }),



    getProgram: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
        const dbConn = await db.getDb();
        const [program] = await dbConn.select().from(schema.bcPrograms).where(eq(schema.bcPrograms.clientId, input.clientId)).limit(1);
        return program || null;
    }),

    generateBiaDraft: clientProcedure.input(z.object({
        processId: z.number(),
        clientId: z.number()
    })).mutation(async ({ input }: any) => {
        const process = await db.getBusinessProcessById(input.processId);
        if (!process) throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "processNotFound") });
        if (process.clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

        // Create a BIA record
        const bia = await db.createBIA({
            clientId: process.clientId,
            processId: process.id,
            title: `BIA Assessment: ${process.name}`,
            status: "draft"
        });

        // Create initial recovery objective
        await db.saveRecoveryObjective({
            biaId: bia.id,
            activity: "Full Recovery",
            rto: process.rto || "4 Hours",
            rpo: process.rpo || "1 Hour",
            criticality: process.criticalityTier || "High"
        });

        return bia;
    }),

    projects: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            return await db.getBcpProjects(input.clientId);
        }),
        get: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const project = await db.getBcpProjectById(input.id);
            if (project && project.clientId !== input.clientId) return null;
            return project;
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            title: z.string(),
            scope: z.string().optional(),
            managerId: z.number().optional(),
            startDate: z.string().optional(), // Date string
            targetDate: z.string().optional(), // Date string
        })).mutation(async ({ input }: any) => {
            return await db.createBcpProject({
                ...input,
                startDate: input.startDate ? new Date(input.startDate) : undefined,
                targetDate: input.targetDate ? new Date(input.targetDate) : undefined,
            });
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number(),
            title: z.string().optional(),
            scope: z.string().optional(),
            status: z.string().optional(),
        })).mutation(async ({ input }: any) => {
            const { id, clientId, ...data } = input;
            const project = await db.getBcpProjectById(id);
            if (!project || project.clientId !== clientId) throw new TRPCError({ code: "FORBIDDEN" });
            return await db.updateBcpProject(id, data);
        }),
    }),

    // Module 2: Process Registry
    processes: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const processes = await db.getBusinessProcesses(input.clientId);
            // Fetch dependencies for each process (optional, but good for summary)
            return processes;
        }),
        getProcessesWithBiaStatus: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const processes = await db.getBusinessProcesses(input.clientId);
            const bias = await db.getBIAs(input.clientId);

            return processes.map(p => {
                const bia = bias.find((b: any) => b.processId === p.id);
                return {
                    ...p,
                    hasBia: !!bia,
                    biaId: bia?.id,
                    biaStatus: bia?.status
                };
            });
        }),
        get: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const process = await db.getBusinessProcessById(input.id);
            if (!process || process.clientId !== input.clientId) return null;
            const dependencies = await db.getProcessDependencies(input.id);
            return { ...process, dependencies };
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            name: z.string(),
            description: z.string().optional(),
            department: z.string().optional(),
            ownerId: z.number().optional(),
            parentId: z.number().optional(),
            criticalityTier: z.string().optional(),
            rto: z.string().optional(),
            rpo: z.string().optional(),
            mtpd: z.string().optional(),
        })).mutation(async ({ input }: any) => {
            console.log("SERVER: Creating Business Process", input);
            try {
                const result = await db.createBusinessProcess(input);
                console.log("SERVER: Process Created", result);
                // Return a properly serialized object with Date fields converted to strings
                return {
                    id: result.id,
                    clientId: result.clientId,
                    name: result.name,
                    description: result.description,
                    department: result.department,
                    criticalityTier: result.criticalityTier,
                    rto: result.rto,
                    rpo: result.rpo,
                    mtpd: result.mtpd,
                    parentId: result.parentId,
                    createdAt: result.createdAt instanceof Date ? result.createdAt.toISOString() : result.createdAt,
                    updatedAt: result.updatedAt instanceof Date ? result.updatedAt.toISOString() : result.updatedAt,
                };
            } catch (e: any) {
                console.error("SERVER: Process Creation Failed", e);
                throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Process Creation Failed: " + e.message });
            }
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number(),
            name: z.string().optional(),
            description: z.string().optional(),
            department: z.string().optional(),
            ownerId: z.number().optional(),
            parentId: z.number().optional(),
            criticalityTier: z.string().optional(),
            rto: z.string().optional(),
            rpo: z.string().optional(),
            mtpd: z.string().optional(),
        })).mutation(async ({ input }: any) => {
            const { id, clientId, ...data } = input;
            const process = await db.getBusinessProcessById(id);
            if (!process || process.clientId !== clientId) throw new TRPCError({ code: "FORBIDDEN" });
            return await db.updateBusinessProcess(id, data);
        }),
        delete: clientProcedure.use(checkClientEditor).input(z.object({
            id: z.number(),
            clientId: z.number()
        })).mutation(async ({ input }: any) => {
            const process = await db.getBusinessProcessById(input.id);
            if (!process || process.clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            await db.deleteBusinessProcess(input.id);
            return { success: true };
        }),

        // Dependencies
        addDependency: clientProcedure.input(z.object({
            processId: z.number(),
            dependencyType: z.string(),
            dependencyName: z.string(),
            criticality: z.string().optional(),
            notes: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessProcesses, input.processId);
            return await db.addProcessDependency(input);
        }),

        removeDependency: clientProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessProcesses, await parentIdOf(schema.processDependencies, schema.processDependencies.processId, input.id));
            await db.removeProcessDependency(input.id);
            return { success: true };
        }),
    }),

    // Module 2: BIA Engine
    bia: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            return await db.getBIAs(input.clientId);
        }),
        get: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const bia = await db.getBIAById(input.id);
            if (!bia || bia.clientId !== input.clientId) return null;
            return bia;
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            processId: z.number(),
            title: z.string(),
            conductorId: z.number().optional(),
        })).mutation(async ({ input }: any) => {
            return await db.createBIA({
                ...input,
                status: 'draft',
            });
        }),
        updateStatus: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number(),
            status: z.string()
        })).mutation(async ({ input }: any) => {
            const bia = await db.getBIAById(input.id);
            if (!bia || bia.clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            await db.updateBIAStatus(input.id, input.status);
            return { success: true };
        }),
        saveResponse: clientProcedure.input(z.object({
            questionId: z.number(),
            response: z.string(),
            notes: z.string().optional(),
            impactLevel: z.string().optional()
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, await parentIdOf(schema.biaQuestionnaires, schema.biaQuestionnaires.biaId, input.questionId));
            await db.updateBIAQuestionFull(input.questionId, input.response, input.notes, input.impactLevel);
            return { success: true };
        }),
        // Phase 2: Impact Assessments
        saveImpactAssessment: clientProcedure.input(z.object({
            biaId: z.number(),
            timeInterval: z.string(),
            financialRating: z.number().optional(),
            operationalRating: z.number().optional(),
            reputationRating: z.number().optional(),
            legalRating: z.number().optional(),
            financialValue: z.string().optional(),
            notes: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, input.biaId);
            return await db.createImpactAssessment(input);
        }),
        getImpactAssessments: clientProcedure.input(z.object({ biaId: z.number() })).query(async ({ input }: any) => {
            return await db.getImpactAssessments(input.biaId);
        }),
        saveFinancialImpact: clientProcedure.input(z.object({
            biaId: z.number(),
            lossCategory: z.string(),
            amountPerUnit: z.number().optional(),
            unit: z.string().optional(),
            description: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, input.biaId);
            return await db.createFinancialImpact(input);
        }),
        getFinancialImpacts: clientProcedure.input(z.object({ biaId: z.number() })).query(async ({ input }: any) => {
            return await db.getFinancialImpacts(input.biaId);
        }),

        // Phase 3: Recovery Strategies (RTO/RPO)
        saveRecoveryObjective: clientProcedure.input(z.object({
            biaId: z.number(),
            activity: z.string(),
            criticality: z.string().optional(),
            rto: z.string().optional(),
            rpo: z.string().optional(),
            mtpd: z.string().optional(),
            dependencies: z.string().optional(),
            resources: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, input.biaId);
            return await db.saveRecoveryObjective(input);
        }),
        getRecoveryObjectives: clientProcedure.input(z.object({ biaId: z.number() })).query(async ({ input }: any) => {
            return await db.getRecoveryObjectives(input.biaId);
        }),
        getActivitiesForBias: clientProcedure.input(z.object({ biaIds: z.array(z.number()) })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            if (input.biaIds.length === 0) return [];
            return await dbConn.select().from(schema.recoveryObjectives).where(inArray(schema.recoveryObjectives.biaId, input.biaIds));
        }),

        // BIA Enhanced Details (Seasonality, Vital Records)
        seasonality: router({
            list: clientProcedure.input(z.object({ biaId: z.number() })).query(async ({ input }: any) => {
                return await db.getBiaSeasonalEvents(input.biaId);
            }),
            create: clientProcedure.input(z.object({
                biaId: z.number(),
                name: z.string(),
                startDate: z.string().optional(),
                endDate: z.string().optional(),
                impactDescription: z.string().optional(),
            })).mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, input.biaId);
                return await db.createBiaSeasonalEvent(input);
            }),
            delete: clientProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, await parentIdOf(schema.biaSeasonalEvents, schema.biaSeasonalEvents.biaId, input.id));
                return await db.deleteBiaSeasonalEvent(input.id);
            }),
        }),

        vitalRecords: router({
            list: clientProcedure.input(z.object({ biaId: z.number() })).query(async ({ input }: any) => {
                return await db.getBiaVitalRecords(input.biaId);
            }),
            create: clientProcedure.input(z.object({
                biaId: z.number(),
                recordName: z.string(),
                mediaType: z.string().optional(),
                location: z.string().optional(),
                backupMethod: z.string().optional(),
                rto: z.string().optional(),
            })).mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, input.biaId);
                return await db.createBiaVitalRecord(input);
            }),
            delete: clientProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.businessImpactAnalyses, await parentIdOf(schema.biaVitalRecords, schema.biaVitalRecords.biaId, input.id));
                return await db.deleteBiaVitalRecord(input.id);
            }),
        }),
    }),
    stakeholders: router({
        add: clientProcedure.input(z.object({
            userId: z.number(),
            role: z.string(),
            projectId: z.number().optional(),
            processId: z.number().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.bcpProjects, input.projectId);
            await assertRowInWorkspace(ctx, schema.businessProcesses, input.processId);
            return await db.addStakeholder(input);
        }),
        list: clientProcedure.input(z.object({
            projectId: z.number().optional(),
            processId: z.number().optional(),
        })).query(async ({ input }: any) => {
            return await db.getStakeholders(input.projectId, input.processId);
        }),
        searchCandidates: clientProcedure.input(z.object({
            query: z.string().optional()
        })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            if (!input.query) return await dbConn.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email }).from(schema.users).limit(10);
            return await dbConn.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
                .from(schema.users)
                .where(sql`to_tsvector('english', ${schema.users.name} || ' ' || ${schema.users.email}) @@ plainto_tsquery('english', ${input.query})`)
                .limit(10);
        }),
    }),

    scenarios: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            return await db.getDisruptiveScenarios(input.clientId);
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            title: z.string(),
            description: z.string(),
            likelihood: z.string().optional(),
            potentialImpact: z.string().optional(),
            mitigationStrategies: z.string().optional(),
        })).mutation(async ({ input }: any) => {
            return await db.createDisruptiveScenario(input);
        }),
        delete: clientProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.disruptiveScenarios, input.id);
            return await db.deleteDisruptiveScenario(input.id);
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            title: z.string().optional(),
            description: z.string().optional(),
            likelihood: z.string().optional(),
            potentialImpact: z.string().optional(),
            mitigationStrategies: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            const { id, ...data } = input;
            await assertRowInWorkspace(ctx, schema.disruptiveScenarios, id);
            return await db.updateDisruptiveScenario(id, data);
        }),
        listRisks: clientProcedure.input(z.object({ scenarioId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            return await dbConn.select({
                id: schema.riskAssessments.id,
                title: schema.riskAssessments.title,
                description: schema.riskAssessments.threatDescription, // Use threatDescription as generic description or fallback
                inherentRiskScore: schema.riskAssessments.inherentScore,
                linkId: schema.riskScenarioLinks.id
            })
                .from(schema.riskScenarioLinks)
                .innerJoin(schema.riskAssessments, eq(schema.riskScenarioLinks.riskId, schema.riskAssessments.id))
                .where(eq(schema.riskScenarioLinks.scenarioId, input.scenarioId));
        }),
        addRisk: clientProcedure.input(z.object({
            scenarioId: z.number(),
            riskId: z.number(),
            notes: z.string().optional()
        })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.disruptiveScenarios, input.scenarioId);
            await assertRowInWorkspace(ctx, schema.riskAssessments, input.riskId);
            const dbConn = await db.getDb();
            return await dbConn.insert(schema.riskScenarioLinks).values(input).returning();
        }),
        removeRisk: clientProcedure.input(z.object({ linkId: z.number() })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.disruptiveScenarios, await parentIdOf(schema.riskScenarioLinks, schema.riskScenarioLinks.scenarioId, input.linkId));
            const dbConn = await db.getDb();
            return await dbConn.delete(schema.riskScenarioLinks).where(eq(schema.riskScenarioLinks.id, input.linkId));
        }),
    }),

    // Module 4: Strategies
    strategies: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            return await dbConn.select().from(schema.bcStrategies).where(eq(schema.bcStrategies.clientId, input.clientId));
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            title: z.string(),
            description: z.string().optional(),
            resourceRequirements: z.string().optional(),
            estimatedCost: z.string().optional(),
            benefits: z.string().optional(),
        })).mutation(async ({ input }: any) => {
            const dbConn = await db.getDb();
            return await dbConn.insert(schema.bcStrategies).values(input).returning();
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            title: z.string().optional(),
            description: z.string().optional(),
            approvalStatus: z.string().optional(),
            resourceRequirements: z.string().optional(),
            estimatedCost: z.string().optional(),
            benefits: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            const dbConn = await db.getDb();
            const { id, ...data } = input;
            await assertRowInWorkspace(ctx, schema.bcStrategies, id);
            return await dbConn.update(schema.bcStrategies).set(data).where(eq(schema.bcStrategies.id, id)).returning();
        }),
        delete: clientProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }: any) => {
            await assertRowInWorkspace(ctx, schema.bcStrategies, input.id);
            const dbConn = await db.getDb();
            return await dbConn.delete(schema.bcStrategies).where(eq(schema.bcStrategies.id, input.id));
        }),
    }),

    // Module 4: Plans
    plans: router({
        communications: router({
            list: clientProcedure.input(z.object({ planId: z.number(), clientId: z.number() })).query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) return [];
                return await db.getPlanCommunicationChannels(input.planId);
            }),
            create: clientProcedure.input(z.object({
                clientId: z.number(),
                planId: z.number(),
                audience: z.string(),
                channel: z.string().optional(),
                responsibleRole: z.string().optional(),
                messageTemplate: z.string().optional(),
                frequency: z.string().optional(),
            })).mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
                return await db.createPlanCommunicationChannel(input);
            }),
            delete: clientProcedure.input(z.object({ id: z.number(), clientId: z.number() })).mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                // Check ownership via join or lookup
                // For simplicity, we can trust the ID + clientId pattern if we enforce it everywhere, 
                // but for strict IDOR we must verify the item belongs to a plan that belongs to the client.
                const channel = await dbConn.select().from(schema.bcPlanCommunicationChannels).where(eq(schema.bcPlanCommunicationChannels.id, input.id));
                if (!channel[0]) throw new TRPCError({ code: "NOT_FOUND" });

                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, channel[0].planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                return await db.deletePlanCommunicationChannel(input.id);
            }),
        }),

        logistics: router({
            list: clientProcedure.input(z.object({ planId: z.number(), clientId: z.number() })).query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) return [];
                return await db.getPlanLogistics(input.planId);
            }),
            create: clientProcedure.input(z.object({
                clientId: z.number(),
                planId: z.number(),
                type: z.string(),
                locationName: z.string(),
                address: z.string().optional(),
                capacity: z.number().optional(),
                notes: z.string().optional(),
            })).mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
                return await db.createPlanLogistic(input);
            }),
            delete: clientProcedure.input(z.object({ id: z.number(), clientId: z.number() })).mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const logistic = await dbConn.select().from(schema.bcPlanLogistics).where(eq(schema.bcPlanLogistics.id, input.id));
                if (!logistic[0]) throw new TRPCError({ code: "NOT_FOUND" });

                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, logistic[0].planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                return await db.deletePlanLogistic(input.id);
            }),
        }),

        sections: router({
            get: clientProcedure
                .input(z.object({ planId: z.number(), clientId: z.number() }))
                .query(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) return [];
                    return await db.getPlanSections(input.planId);
                }),
            upsert: clientProcedure
                .input(z.object({
                    clientId: z.number(),
                    planId: z.number(),
                    sectionKey: z.string(),
                    content: z.string()
                }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
                    return await db.upsertPlanSection(input);
                })
        }),

        appendices: router({
            list: clientProcedure
                .input(z.object({ planId: z.number(), clientId: z.number() }))
                .query(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) return [];

                    return await db.getPlanAppendices(input.planId);
                }),
            add: clientProcedure
                .input(z.object({
                    clientId: z.number(),
                    planId: z.number(),
                    title: z.string(),
                    type: z.string(),
                    fileUrl: z.string().optional(),
                    description: z.string().optional()
                }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                    return await db.addPlanAppendix(input);
                }),
            remove: clientProcedure
                .input(z.object({ id: z.number(), clientId: z.number() }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const appendix = await dbConn.select().from(schema.bcPlanAppendices).where(eq(schema.bcPlanAppendices.id, input.id));
                    if (!appendix[0]) throw new TRPCError({ code: "NOT_FOUND" });

                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, appendix[0].planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                    return await db.removePlanAppendix(input.id);
                })
        }),

        contacts: router({
            list: clientProcedure
                .input(z.object({ planId: z.number(), clientId: z.number() }))
                .query(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) return [];

                    return await dbConn.select({
                        id: schema.bcPlanContacts.id,
                        planId: schema.bcPlanContacts.planId,
                        userId: schema.bcPlanContacts.userId,
                        vendorContactId: schema.bcPlanContacts.vendorContactId,
                        role: schema.bcPlanContacts.role,
                        isPrimary: schema.bcPlanContacts.isPrimary,
                        userName: schema.users.name,
                        userEmail: schema.users.email
                    })
                        .from(schema.bcPlanContacts)
                        .leftJoin(schema.users, eq(schema.bcPlanContacts.userId, schema.users.id))
                        .where(eq(schema.bcPlanContacts.planId, input.planId));
                }),
            add: clientProcedure
                .input(z.object({
                    clientId: z.number(),
                    planId: z.number(),
                    userId: z.number().optional(),
                    vendorContactId: z.number().optional(),
                    role: z.string(),
                    isPrimary: z.boolean().optional()
                }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                    return await dbConn.insert(schema.bcPlanContacts).values(input).returning();
                }),
            remove: clientProcedure
                .input(z.object({ id: z.number(), clientId: z.number() }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const contact = await dbConn.select().from(schema.bcPlanContacts).where(eq(schema.bcPlanContacts.id, input.id));
                    if (!contact[0]) throw new TRPCError({ code: "NOT_FOUND" });

                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, contact[0].planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                    return await dbConn.delete(schema.bcPlanContacts).where(eq(schema.bcPlanContacts.id, input.id));
                }),
            setPrimary: clientProcedure
                .input(z.object({ planId: z.number(), contactId: z.number(), clientId: z.number() }))
                .mutation(async ({ input }: any) => {
                    const dbConn = await db.getDb();
                    const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
                    if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

                    // Clear all primary flags for this plan
                    await dbConn.update(schema.bcPlanContacts)
                        .set({ isPrimary: false })
                        .where(eq(schema.bcPlanContacts.planId, input.planId));
                    // Set the new primary
                    return await dbConn.update(schema.bcPlanContacts)
                        .set({ isPrimary: true })
                        .where(eq(schema.bcPlanContacts.id, input.contactId))
                        .returning();
                })
        }),
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            return await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.clientId, input.clientId));
        }),
        get: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.id));
            if (!plan[0] || plan[0].clientId !== input.clientId) return null;

            // Fetch relationships
            const bias = await dbConn.select({
                id: schema.businessImpactAnalyses.id,
                title: schema.businessImpactAnalyses.title
            })
                .from(schema.bcPlanBias)
                .innerJoin(schema.businessImpactAnalyses, eq(schema.bcPlanBias.biaId, schema.businessImpactAnalyses.id))
                .where(eq(schema.bcPlanBias.planId, input.id));

            const strategies = await dbConn.select({
                id: schema.bcStrategies.id,
                title: schema.bcStrategies.title
            })
                .from(schema.bcPlanStrategies)
                .innerJoin(schema.bcStrategies, eq(schema.bcPlanStrategies.strategyId, schema.bcStrategies.id))
                .where(eq(schema.bcPlanStrategies.planId, input.id));

            const scenarios = await dbConn.select({
                id: schema.disruptiveScenarios.id,
                title: schema.disruptiveScenarios.title
            })
                .from(schema.bcPlanScenarios)
                .innerJoin(schema.disruptiveScenarios, eq(schema.bcPlanScenarios.scenarioId, schema.disruptiveScenarios.id))
                .where(eq(schema.bcPlanScenarios.planId, input.id));

            return { ...plan[0], bias, strategies, scenarios };
        }),
        getFull: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.query.bcPlans.findFirst({
                where: eq(schema.bcPlans.id, input.id),
                with: {
                    // Relationships via join tables in Drizzle are tricky if not defined in schema relation object
                    // Often easier to manual query if relation objects aren't set up perfectly
                }
            });
            if (!plan || plan.clientId !== input.clientId) return null;

            // 1. Text Sections
            const sections = await dbConn.select().from(schema.bcPlanSections).where(eq(schema.bcPlanSections.planId, input.id));

            // 2. Appendices
            const appendices = await dbConn.select().from(schema.bcPlanAppendices).where(eq(schema.bcPlanAppendices.planId, input.id));

            // 3. BIAs (Full Details)
            const biaLinks = await dbConn.select().from(schema.bcPlanBias).where(eq(schema.bcPlanBias.planId, input.id));
            const biaIds = biaLinks.map((l: any) => l.biaId);
            let bias: any[] = [];
            if (biaIds.length > 0) {
                bias = await dbConn.select().from(schema.businessImpactAnalyses).where(inArray(schema.businessImpactAnalyses.id, biaIds));
                // Fetch RTOs for these BIAs
                const rtos = await dbConn.select().from(schema.recoveryObjectives).where(inArray(schema.recoveryObjectives.biaId, biaIds));
                // Attach RTOs
                bias = bias.map(b => ({
                    ...b,
                    rtos: rtos.filter((r: any) => r.biaId === b.id)
                }));
            }

            // 4. Strategies (Full Details)
            const stratLinks = await dbConn.select().from(schema.bcPlanStrategies).where(eq(schema.bcPlanStrategies.planId, input.id));
            const stratIds = stratLinks.map((l: any) => l.strategyId);
            let strategies: any[] = [];
            if (stratIds.length > 0) {
                strategies = await dbConn.select().from(schema.bcStrategies).where(inArray(schema.bcStrategies.id, stratIds));
            }

            // 5. Scenarios
            const scenLinks = await dbConn.select().from(schema.bcPlanScenarios).where(eq(schema.bcPlanScenarios.planId, input.id));
            const scenIds = scenLinks.map((l: any) => l.scenarioId);
            let scenarios: any[] = [];
            if (scenIds.length > 0) {
                scenarios = await dbConn.select().from(schema.disruptiveScenarios).where(inArray(schema.disruptiveScenarios.id, scenIds));
            }

            // 6. Exercises
            const exercises = await dbConn.select().from(schema.planExercises).where(eq(schema.planExercises.planId, input.id));

            return {
                ...plan,
                sections,
                appendices,
                bias,
                strategies,
                scenarios,
                exercises
            };
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            title: z.string(),
            version: z.string().optional(),
            status: z.string().optional(),
            content: z.string().optional(),
            biaIds: z.array(z.number()).optional(),
            strategyIds: z.array(z.number()).optional(),
            scenarioIds: z.array(z.number()).optional(),
        })).mutation(async ({ input, ctx }: any) => {
            const dbConn = await db.getDb();
            const { biaIds, strategyIds, scenarioIds, ...planData } = input;
            const [plan] = await dbConn.insert(schema.bcPlans).values(planData).returning();

            if (biaIds?.length) {
                await dbConn.insert(schema.bcPlanBias).values(biaIds.map((id: number) => ({ planId: plan.id, biaId: id })));
            }
            if (strategyIds?.length) {
                await dbConn.insert(schema.bcPlanStrategies).values(strategyIds.map((id: number) => ({ planId: plan.id, strategyId: id })));
            }
            if (scenarioIds?.length) {
                await dbConn.insert(schema.bcPlanScenarios).values(scenarioIds.map((id: number) => ({ planId: plan.id, scenarioId: id })));
            }

            // Log change
            await dbConn.insert(schema.planChangeLog).values({
                planId: plan.id,
                userId: ctx.user?.id || 0, // Fallback if no user context
                action: 'create',
                details: 'Initial plan creation'
            });

            return plan;
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number(),
            title: z.string().optional(),
            content: z.string().optional(),
            status: z.string().optional(),
            version: z.string().optional(),
            biaIds: z.array(z.number()).optional(),
            strategyIds: z.array(z.number()).optional(),
            scenarioIds: z.array(z.number()).optional(),
        })).mutation(async ({ input, ctx }: any) => {
            const dbConn = await db.getDb();
            const { id, clientId, biaIds, strategyIds, scenarioIds, ...data } = input;

            const check = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, id));
            if (!check[0] || check[0].clientId !== clientId) throw new TRPCError({ code: "FORBIDDEN" });

            await dbConn.update(schema.bcPlans).set(data).where(eq(schema.bcPlans.id, id));

            // Update relationships (Simple clear and re-insert)
            if (biaIds) {
                await dbConn.delete(schema.bcPlanBias).where(eq(schema.bcPlanBias.planId, id));
                if (biaIds.length > 0) {
                    await dbConn.insert(schema.bcPlanBias).values(biaIds.map((bid: number) => ({ planId: id, biaId: bid })));
                }
            }
            if (strategyIds) {
                await dbConn.delete(schema.bcPlanStrategies).where(eq(schema.bcPlanStrategies.planId, id));
                if (strategyIds.length > 0) {
                    await dbConn.insert(schema.bcPlanStrategies).values(strategyIds.map((sid: number) => ({ planId: id, strategyId: sid })));
                }
            }
            if (scenarioIds) {
                await dbConn.delete(schema.bcPlanScenarios).where(eq(schema.bcPlanScenarios.planId, id));
                if (scenarioIds.length > 0) {
                    await dbConn.insert(schema.bcPlanScenarios).values(scenarioIds.map((sid: number) => ({ planId: id, scenarioId: sid })));
                }
            }



            // Log change
            await dbConn.insert(schema.planChangeLog).values({
                planId: id,
                userId: ctx.user?.id || 0,
                action: 'update',
                details: 'Updated plan details and relationships'
            });

            return { id, success: true };
        }),
        getChangeLog: clientProcedure.input(z.object({
            planId: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
            if (!plan[0] || plan[0].clientId !== input.clientId) return [];

            return await dbConn.select({
                id: schema.planChangeLog.id,
                action: schema.planChangeLog.action,
                details: schema.planChangeLog.details,
                createdAt: schema.planChangeLog.createdAt,
                userName: schema.users.name
            })
                .from(schema.planChangeLog)
                .leftJoin(schema.users, eq(schema.planChangeLog.userId, schema.users.id))
                .where(eq(schema.planChangeLog.planId, input.planId))
                .orderBy(desc(schema.planChangeLog.createdAt));
        }),
        getVersions: clientProcedure.input(z.object({
            planId: z.number(),
            clientId: z.number()
        })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
            if (!plan[0] || plan[0].clientId !== input.clientId) return [];

            return await dbConn.select().from(schema.planVersions).where(eq(schema.planVersions.planId, input.planId)).orderBy(desc(schema.planVersions.createdAt));
        }),
        createVersion: clientProcedure.input(z.object({
            planId: z.number(),
            clientId: z.number(),
            version: z.string(),
            changeSummary: z.string().optional(),
        })).mutation(async ({ input, ctx }: any) => {
            const dbConn = await db.getDb();
            // Fetch full plan
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
            if (!plan[0]) throw new Error("Plan not found");
            if (plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

            const bias = await dbConn.select().from(schema.bcPlanBias).where(eq(schema.bcPlanBias.planId, input.planId));
            const strategies = await dbConn.select().from(schema.bcPlanStrategies).where(eq(schema.bcPlanStrategies.planId, input.planId));
            const scenarios = await dbConn.select().from(schema.bcPlanScenarios).where(eq(schema.bcPlanScenarios.planId, input.planId));

            const snapshot = {
                plan: plan[0],
                bias,
                strategies,
                scenarios
            };

            return await dbConn.insert(schema.planVersions).values({
                planId: input.planId,
                version: input.version,
                changeSummary: input.changeSummary,
                contentSnapshot: snapshot,
                createdBy: ctx.user?.id
            }).returning();
        }),

        exportDocx: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number()
        })).mutation(async ({ input }: any) => {
            const dbConn = await db.getDb();

            // Fetch plan with all related data
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.id));
            if (!plan[0]) throw new TRPCError({ code: "NOT_FOUND", message: uiText(chromeLocale(), "planNotFound") });
            if (plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

            // Fetch sections
            const sections = await dbConn.select().from(schema.bcPlanSections).where(eq(schema.bcPlanSections.planId, input.id));

            // Fetch BIAs with RTOs
            const biaLinks = await dbConn.select().from(schema.bcPlanBias).where(eq(schema.bcPlanBias.planId, input.id));
            const biaIds = biaLinks.map((l: any) => l.biaId);
            let bias: any[] = [];
            if (biaIds.length > 0) {
                bias = await dbConn.select().from(schema.businessImpactAnalyses).where(inArray(schema.businessImpactAnalyses.id, biaIds));
                const rtos = await dbConn.select().from(schema.recoveryObjectives).where(inArray(schema.recoveryObjectives.biaId, biaIds));
                bias = bias.map((b: any) => ({ ...b, rtos: rtos.filter((r: any) => r.biaId === b.id) }));
            }

            // Fetch strategies
            const stratLinks = await dbConn.select().from(schema.bcPlanStrategies).where(eq(schema.bcPlanStrategies.planId, input.id));
            const stratIds = stratLinks.map((l: any) => l.strategyId);
            let strategies: any[] = [];
            if (stratIds.length > 0) {
                strategies = await dbConn.select().from(schema.bcStrategies).where(inArray(schema.bcStrategies.id, stratIds));
            }

            // Fetch scenarios
            const scenLinks = await dbConn.select().from(schema.bcPlanScenarios).where(eq(schema.bcPlanScenarios.planId, input.id));
            const scenIds = scenLinks.map((l: any) => l.scenarioId);
            let scenarios: any[] = [];
            if (scenIds.length > 0) {
                scenarios = await dbConn.select().from(schema.disruptiveScenarios).where(inArray(schema.disruptiveScenarios.id, scenIds));
            }

            // Fetch exercises
            const exercises = await dbConn.select().from(schema.planExercises).where(eq(schema.planExercises.planId, input.id));

            // Generate DOCX
            try {
                const { generateBcpDocx } = await import("../../lib/docx/generate-bcp-docx");
                const buffer = await generateBcpDocx({
                    plan: plan[0],
                    sections: sections.map((s: any) => ({ sectionKey: s.sectionKey, content: s.content || '', order: s.order || 0 })),
                    bias,
                    strategies,
                    scenarios,
                    exercises
                });

                const filename = `BCP-${plan[0].title.replace(/[^a-zA-Z0-9]/g, '-')}-${new Date().toISOString().split('T')[0]}.docx`;
                return { base64: buffer.toString('base64'), filename };
            } catch (err: any) {
                console.error('DOCX Generation Error:', err);
                throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `Failed to generate document: ${err.message}` });
            }
        }),
    }),

    exercises: router({
        list: clientProcedure.input(z.object({ planId: z.number(), clientId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
            if (!plan[0] || plan[0].clientId !== input.clientId) return [];
            return await dbConn.select().from(schema.planExercises).where(eq(schema.planExercises.planId, input.planId)).orderBy(desc(schema.planExercises.startDate));
        }),
        listAll: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();
            return await dbConn.select({
                id: schema.planExercises.id,
                title: schema.planExercises.title,
                type: schema.planExercises.type,
                startDate: schema.planExercises.startDate,
                status: schema.planExercises.status,
                planTitle: schema.bcPlans.title,
                planId: schema.planExercises.planId,
                participants: schema.planExercises.participants,
                lessonsLearned: schema.planExercises.lessonsLearned,
                notes: schema.planExercises.notes,
                injects: schema.planExercises.injects,
                exerciseTemplate: schema.planExercises.exerciseTemplate,
            })
                .from(schema.planExercises)
                .leftJoin(schema.bcPlans, eq(schema.planExercises.planId, schema.bcPlans.id))
                .where(eq(schema.planExercises.clientId, input.clientId))
                .orderBy(desc(schema.planExercises.startDate));
        }),
        create: clientProcedure.input(z.object({
            clientId: z.number(),
            planId: z.number(),
            title: z.string(),
            type: z.string(),
            date: z.string(),
            status: z.string().optional(),
            notes: z.string().optional()
        })).mutation(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, input.planId));
            if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });

            const inserted = await dbConn.insert(schema.planExercises).values({
                clientId: input.clientId,
                planId: input.planId,
                title: input.title,
                type: input.type,
                startDate: new Date(input.date),
                status: input.status,
                notes: input.notes,
            }).returning();

            if ((input.status || "").toLowerCase() === "completed") {
                await dbConn.update(schema.bcPlans)
                    .set({ lastTestedDate: new Date(input.date), updatedAt: new Date() })
                    .where(eq(schema.bcPlans.id, input.planId));
            }
            return inserted;
        }),
        update: clientProcedure.input(z.object({
            id: z.number(),
            clientId: z.number(),
            status: z.string().optional(),
            outcome: z.string().optional(),
            reportUrl: z.string().optional(),
            notes: z.string().optional()
        })).mutation(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const exercise = await dbConn.select().from(schema.planExercises).where(eq(schema.planExercises.id, input.id));
            if (!exercise[0]) throw new TRPCError({ code: "NOT_FOUND" });
            if (exercise[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            if (exercise[0].planId) {
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, exercise[0].planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            }

            const { id, clientId, ...data } = input;
            const updated = await dbConn.update(schema.planExercises).set(data).where(eq(schema.planExercises.id, id)).returning();

            // Update bcPlans.lastTestedDate when an exercise is completed
            if ((input.status || "").toLowerCase() === "completed" && exercise[0].planId) {
                await dbConn.update(schema.bcPlans)
                    .set({ lastTestedDate: new Date(), updatedAt: new Date() })
                    .where(eq(schema.bcPlans.id, exercise[0].planId));
            }

            // Failed BC exercise -> Governance CAPA work item
            const outcomeLower = (input.outcome || "").toLowerCase();
            if (outcomeLower.includes("fail") || outcomeLower.includes("unsatisfactory")) {
                try {
                    await dbConn.insert(schema.workItems).values({
                        clientId,
                        title: `BC Exercise CAPA: ${exercise[0].title}`,
                        description: `Business continuity exercise #${id} recorded outcome "${input.outcome}". Document root cause and update recovery procedures.`,
                        type: "review",
                        priority: "high",
                        status: "pending",
                        entityType: "bcp_plan",
                        entityId: exercise[0].planId ?? id,
                        dueDate: new Date(Date.now() + 14 * 86400000),
                        metadata: { source: "bc_exercise", exerciseId: id },
                        createdAt: new Date(),
                        updatedAt: new Date(),
                    } as any);
                } catch (err) {
                    console.error("[BC Exercises] Failed to create Governance CAPA work item:", err);
                }
            }

            return updated;
        }),
        delete: clientProcedure.input(z.object({ id: z.number(), clientId: z.number() })).mutation(async ({ input }: any) => {
            const dbConn = await db.getDb();
            const exercise = await dbConn.select().from(schema.planExercises).where(eq(schema.planExercises.id, input.id));
            if (!exercise[0]) throw new TRPCError({ code: "NOT_FOUND" });
            if (exercise[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            if (exercise[0].planId) {
                const plan = await dbConn.select().from(schema.bcPlans).where(eq(schema.bcPlans.id, exercise[0].planId));
                if (!plan[0] || plan[0].clientId !== input.clientId) throw new TRPCError({ code: "FORBIDDEN" });
            }

            return await dbConn.delete(schema.planExercises).where(eq(schema.planExercises.id, input.id));
        }),
    }),

    // Module 4: Call Tree / Contacts
    callTree: router({
        list: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            const dbConn = await db.getDb();

            await dbConn.execute(sql`
                CREATE TABLE IF NOT EXISTS bc_call_tree_contacts (
                    id SERIAL PRIMARY KEY,
                    client_id INTEGER NOT NULL,
                    user_id INTEGER,
                    directory_type VARCHAR(20) NOT NULL DEFAULT 'internal',
                    name VARCHAR(255) NOT NULL,
                    role VARCHAR(255),
                    organization VARCHAR(255),
                    escalation_tier VARCHAR(100) DEFAULT 'Tier 2 - Recovery Team',
                    email VARCHAR(255),
                    alternate_email VARCHAR(255),
                    primary_phone VARCHAR(100),
                    secondary_phone VARCHAR(100),
                    address TEXT,
                    social_messaging TEXT,
                    backup_contact VARCHAR(255),
                    notes TEXT,
                    created_at TIMESTAMP DEFAULT NOW(),
                    updated_at TIMESTAMP DEFAULT NOW()
                )
            `);

            // 1. Saved rich Call Tree records
            const savedResult: any = await dbConn.execute(sql`
                SELECT
                    id,
                    client_id AS "clientId",
                    user_id AS "userId",
                    directory_type AS "directoryType",
                    name,
                    role,
                    organization,
                    escalation_tier AS "escalationTier",
                    email,
                    alternate_email AS "alternateEmail",
                    primary_phone AS "primaryPhone",
                    secondary_phone AS "secondaryPhone",
                    address,
                    social_messaging AS "socialMessaging",
                    backup_contact AS "backupContact",
                    notes
                FROM bc_call_tree_contacts
                WHERE client_id = ${input.clientId}
                ORDER BY escalation_tier ASC, name ASC
            `);
            const savedRows: any[] = Array.isArray(savedResult) ? savedResult : (savedResult?.rows ?? []);

            const savedByUserId = new Map<number, any>();
            const extraInternal: any[] = [];
            const savedExternal: any[] = [];

            for (const row of savedRows) {
                if (row.directoryType === "external") {
                    savedExternal.push({ ...row, contactRecordId: row.id, source: "call_tree" });
                } else if (row.userId) {
                    savedByUserId.set(Number(row.userId), row);
                } else {
                    extraInternal.push({ ...row, contactRecordId: row.id, source: "call_tree" });
                }
            }

            // 2. Internal workspace users enriched with saved Call Tree details
            const workspaceUsers = await dbConn.select({
                id: schema.users.id,
                name: schema.users.name,
                email: schema.users.email,
                role: schema.userClients.role,
            })
                .from(schema.userClients)
                .innerJoin(schema.users, eq(schema.userClients.userId, schema.users.id))
                .where(eq(schema.userClients.clientId, input.clientId));

            const enrichedUsers = workspaceUsers.map((u: any) => {
                const extra = savedByUserId.get(Number(u.id));
                return {
                    id: u.id,
                    userId: u.id,
                    contactRecordId: extra?.id ?? null,
                    directoryType: "internal" as const,
                    name: extra?.name || u.name || "Unknown",
                    role: extra?.role || u.role || "Member",
                    organization: extra?.organization || "",
                    escalationTier: extra?.escalationTier || "Tier 1 - Crisis Lead",
                    email: extra?.email || u.email || "",
                    alternateEmail: extra?.alternateEmail || "",
                    primaryPhone: extra?.primaryPhone || "",
                    secondaryPhone: extra?.secondaryPhone || "",
                    address: extra?.address || "",
                    socialMessaging: extra?.socialMessaging || "",
                    backupContact: extra?.backupContact || "",
                    notes: extra?.notes || "",
                    source: "workspace_user" as const,
                };
            });

            const internal = [...enrichedUsers, ...extraInternal];

            // 3. External Contacts (vendor_contacts + saved external call tree entries)
            const vendorRows = await dbConn
                .select()
                .from(schema.vendorContacts)
                .where(eq(schema.vendorContacts.clientId, input.clientId));

            const mappedVendors = vendorRows.map((v: any) => ({
                id: `vendor-${v.id}`,
                contactRecordId: null,
                directoryType: "external" as const,
                name: v.name || "Vendor Contact",
                role: v.role || "Vendor Representative",
                organization: v.department || "External Vendor",
                escalationTier: "External / Vendor",
                email: v.email || "",
                alternateEmail: "",
                primaryPhone: v.phone || "",
                secondaryPhone: "",
                address: "",
                socialMessaging: "",
                backupContact: "",
                notes: "",
                source: "vendor" as const,
            }));

            const external = [...savedExternal, ...mappedVendors];

            return { internal, external };
        }),

        upsert: clientProcedure
            .input(z.object({
                clientId: z.number(),
                contactRecordId: z.number().nullable().optional(),
                userId: z.number().nullable().optional(),
                directoryType: z.enum(["internal", "external"]).default("internal"),
                name: z.string().min(1),
                role: z.string().optional().default(""),
                organization: z.string().optional().default(""),
                escalationTier: z.string().optional().default("Tier 2 - Recovery Team"),
                email: z.string().optional().default(""),
                alternateEmail: z.string().optional().default(""),
                primaryPhone: z.string().optional().default(""),
                secondaryPhone: z.string().optional().default(""),
                address: z.string().optional().default(""),
                socialMessaging: z.string().optional().default(""),
                backupContact: z.string().optional().default(""),
                notes: z.string().optional().default(""),
            }))
            .mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();

                await dbConn.execute(sql`
                    CREATE TABLE IF NOT EXISTS bc_call_tree_contacts (
                        id SERIAL PRIMARY KEY,
                        client_id INTEGER NOT NULL,
                        user_id INTEGER,
                        directory_type VARCHAR(20) NOT NULL DEFAULT 'internal',
                        name VARCHAR(255) NOT NULL,
                        role VARCHAR(255),
                        organization VARCHAR(255),
                        escalation_tier VARCHAR(100) DEFAULT 'Tier 2 - Recovery Team',
                        email VARCHAR(255),
                        alternate_email VARCHAR(255),
                        primary_phone VARCHAR(100),
                        secondary_phone VARCHAR(100),
                        address TEXT,
                        social_messaging TEXT,
                        backup_contact VARCHAR(255),
                        notes TEXT,
                        created_at TIMESTAMP DEFAULT NOW(),
                        updated_at TIMESTAMP DEFAULT NOW()
                    )
                `);

                if (input.contactRecordId) {
                    await dbConn.execute(sql`
                        UPDATE bc_call_tree_contacts
                        SET
                            directory_type = ${input.directoryType},
                            name = ${input.name},
                            role = ${input.role || null},
                            organization = ${input.organization || null},
                            escalation_tier = ${input.escalationTier || "Tier 2 - Recovery Team"},
                            email = ${input.email || null},
                            alternate_email = ${input.alternateEmail || null},
                            primary_phone = ${input.primaryPhone || null},
                            secondary_phone = ${input.secondaryPhone || null},
                            address = ${input.address || null},
                            social_messaging = ${input.socialMessaging || null},
                            backup_contact = ${input.backupContact || null},
                            notes = ${input.notes || null},
                            updated_at = NOW()
                        WHERE id = ${input.contactRecordId} AND client_id = ${input.clientId}
                    `);
                    return { success: true, id: input.contactRecordId };
                }

                // If linked to a workspace user, update existing row for that user if present
                if (input.userId) {
                    const existingRes: any = await dbConn.execute(sql`
                        SELECT id FROM bc_call_tree_contacts
                        WHERE client_id = ${input.clientId} AND user_id = ${input.userId}
                        LIMIT 1
                    `);
                    const existingRows: any[] = Array.isArray(existingRes) ? existingRes : (existingRes?.rows ?? []);
                    if (existingRows[0]?.id) {
                        const existingId = Number(existingRows[0].id);
                        await dbConn.execute(sql`
                            UPDATE bc_call_tree_contacts
                            SET
                                name = ${input.name},
                                role = ${input.role || null},
                                organization = ${input.organization || null},
                                escalation_tier = ${input.escalationTier || "Tier 1 - Crisis Lead"},
                                email = ${input.email || null},
                                alternate_email = ${input.alternateEmail || null},
                                primary_phone = ${input.primaryPhone || null},
                                secondary_phone = ${input.secondaryPhone || null},
                                address = ${input.address || null},
                                social_messaging = ${input.socialMessaging || null},
                                backup_contact = ${input.backupContact || null},
                                notes = ${input.notes || null},
                                updated_at = NOW()
                            WHERE id = ${existingId} AND client_id = ${input.clientId}
                        `);
                        return { success: true, id: existingId };
                    }
                }

                const insertedRes: any = await dbConn.execute(sql`
                    INSERT INTO bc_call_tree_contacts (
                        client_id, user_id, directory_type, name, role, organization,
                        escalation_tier, email, alternate_email, primary_phone, secondary_phone,
                        address, social_messaging, backup_contact, notes
                    ) VALUES (
                        ${input.clientId}, ${input.userId ?? null}, ${input.directoryType}, ${input.name},
                        ${input.role || null}, ${input.organization || null}, ${input.escalationTier || "Tier 2 - Recovery Team"},
                        ${input.email || null}, ${input.alternateEmail || null}, ${input.primaryPhone || null},
                        ${input.secondaryPhone || null}, ${input.address || null}, ${input.socialMessaging || null},
                        ${input.backupContact || null}, ${input.notes || null}
                    )
                    RETURNING id
                `);
                const insertedRows: any[] = Array.isArray(insertedRes) ? insertedRes : (insertedRes?.rows ?? []);
                return { success: true, id: insertedRows[0]?.id ?? null };
            }),

        delete: clientProcedure
            .input(z.object({ clientId: z.number(), contactRecordId: z.number() }))
            .mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                await dbConn.execute(sql`
                    DELETE FROM bc_call_tree_contacts
                    WHERE id = ${input.contactRecordId} AND client_id = ${input.clientId}
                `);
                return { success: true };
            }),
    }),


    // Module 5 (Advanced): Collaboration & Workflow
    collaboration: router({
        // --- Comments ---
        addComment: clientProcedure
            .input(z.object({
                clientId: z.number(),
                entityType: z.string(),
                entityId: z.number(),
                content: z.string()
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                return await dbConn.insert(schema.comments).values({
                    clientId: input.clientId,
                    entityType: input.entityType,
                    entityId: input.entityId,
                    userId: ctx.user.id,
                    content: input.content
                }).returning();
            }),

        getComments: clientProcedure
            .input(z.object({
                clientId: z.number(),
                entityType: z.string(),
                entityId: z.number()
            }))
            .query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                return await dbConn.select({
                    id: schema.comments.id,
                    content: schema.comments.content,
                    createdAt: schema.comments.createdAt,
                    userName: schema.users.name,
                    userId: schema.comments.userId
                })
                    .from(schema.comments)
                    .leftJoin(schema.users, eq(schema.comments.userId, schema.users.id))
                    .where(and(
                        eq(schema.comments.clientId, input.clientId),
                        eq(schema.comments.entityType, input.entityType),
                        eq(schema.comments.entityId, input.entityId)
                    ))
                    .orderBy(desc(schema.comments.createdAt));
            }),

        // --- Tasks ---
        assignTask: clientProcedure
            .input(z.object({
                clientId: z.number(),
                title: z.string(),
                description: z.string().optional(),
                assigneeId: z.number(),
                dueDate: z.string().optional(),
                relatedEntityType: z.string().optional(),
                relatedEntityId: z.number().optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                return await dbConn.insert(schema.tasks).values({
                    clientId: input.clientId,
                    title: input.title,
                    description: input.description,
                    assigneeId: input.assigneeId,
                    dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
                    status: 'pending',
                    priority: 'medium',
                    createdBy: ctx.user.id,
                    relatedEntityType: input.relatedEntityType,
                    relatedEntityId: input.relatedEntityId
                }).returning();
            }),

        listTasks: clientProcedure
            .input(z.object({
                clientId: z.number(),
                assigneeId: z.number().optional(),
                status: z.string().optional()
            }))
            .query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const filters = [eq(schema.tasks.clientId, input.clientId)];
                if (input.assigneeId) filters.push(eq(schema.tasks.assigneeId, input.assigneeId));
                if (input.status) filters.push(eq(schema.tasks.status, input.status));

                return await dbConn.select().from(schema.tasks)
                    .where(and(...filters))
                    .orderBy(desc(schema.tasks.createdAt));
            }),

        updateTask: clientProcedure
            .input(z.object({
                id: z.number(),
                status: z.string().optional(),
                notes: z.string().optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.tasks, input.id);
                const dbConn = await db.getDb();
                const { id, ...data } = input;
                return await dbConn.update(schema.tasks).set(data).where(eq(schema.tasks.id, id)).returning();
            }),

        // --- Approvals ---
        requestApproval: clientProcedure
            .input(z.object({
                clientId: z.number(),
                entityType: z.string(),
                entityId: z.number(),
                approverId: z.number()
            }))
            .mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                return await dbConn.insert(schema.bcApprovals).values({
                    clientId: input.clientId,
                    entityType: input.entityType,
                    entityId: input.entityId,
                    approverId: input.approverId,
                    status: 'pending'
                }).returning();
            }),

        getApprovals: clientProcedure
            .input(z.object({
                clientId: z.number(),
                entityType: z.string(),
                entityId: z.number()
            }))
            .query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                return await dbConn.select().from(schema.bcApprovals)
                    .where(and(
                        eq(schema.bcApprovals.clientId, input.clientId),
                        eq(schema.bcApprovals.entityType, input.entityType),
                        eq(schema.bcApprovals.entityId, input.entityId)
                    ))
                    .orderBy(desc(schema.bcApprovals.requestedAt));
            }),

        respondToApproval: clientProcedure
            .input(z.object({
                id: z.number(),
                status: z.enum(['approved', 'rejected']),
                comments: z.string().optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                await assertRowInWorkspace(ctx, schema.bcApprovals, input.id);
                const dbConn = await db.getDb();
                return await dbConn.update(schema.bcApprovals).set({
                    status: input.status,
                    comments: input.comments,
                    respondedAt: new Date()
                }).where(eq(schema.bcApprovals.id, input.id)).returning();
            }),
    }),

    program: router({
        get: clientProcedure.input(z.object({ clientId: z.number() })).query(async ({ input }: any) => {
            return await db.getBcProgram(input.clientId);
        }),
        upsert: clientProcedure
            .input(z.object({
                id: z.number().optional(),
                clientId: z.number(),
                programName: z.string(),
                scopeDescription: z.string().optional(),
                policyStatement: z.string().optional(),
                budgetAllocated: z.string().optional(),
                programManagerId: z.number().optional(),
                executiveSponsorId: z.number().optional(),
                status: z.enum(['draft', 'approved', 'active']).optional()
            }))
            .mutation(async ({ input, ctx }: any) => {
                const { id, ...data } = input;
                if (id) {
                    await assertRowInWorkspace(ctx, schema.bcPrograms, id);
                    return await db.updateBcProgram(id, data);
                } else {
                    return await db.createBcProgram(data);
                }
            }),

        committee: router({
            list: clientProcedure
                .input(z.object({ programId: z.number() }))
                .query(async ({ input }: any) => {
                    return await db.getCommitteeMembers(input.programId);
                }),
            add: clientProcedure
                .input(z.object({
                    programId: z.number(),
                    userId: z.number(),
                    role: z.string(),
                    responsibilities: z.string().optional()
                }))
                .mutation(async ({ input, ctx }: any) => {
                    await assertRowInWorkspace(ctx, schema.bcPrograms, input.programId);
                    return await db.addCommitteeMember(input);
                }),
            remove: clientProcedure
                .input(z.object({ id: z.number() }))
                .mutation(async ({ input, ctx }: any) => {
                    await assertRowInWorkspace(ctx, schema.bcPrograms, await parentIdOf(schema.bcCommitteeMembers, schema.bcCommitteeMembers.programId, input.id));
                    return await db.removeCommitteeMember(input.id);
                })
        }),

        training: router({
            list: clientProcedure
                .input(z.object({ clientId: z.number() }))
                .query(async ({ input }: any) => {
                    return await db.getTrainingRecords(input.clientId);
                }),
            add: clientProcedure
                .input(z.object({
                    clientId: z.number(),
                    userId: z.number(),
                    trainingType: z.string(),
                    completionDate: z.string().optional(),
                    notes: z.string().optional()
                }))
                .mutation(async ({ input }: any) => {
                    return await db.addTrainingRecord({
                        ...input,
                        completionDate: input.completionDate ? new Date(input.completionDate) : undefined
                    });
                })
        })
    }),

    // =========================================================================
    // CROSS-MODULE RESILIENCE ECOSYSTEM (Incident Response, Risk, TPRM, Audit)
    // =========================================================================
    ecosystem: router({
        getOverview: clientProcedure
            .input(z.object({ clientId: z.number() }))
            .query(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const [
                    incidentRows,
                    riskRows,
                    vendorRows,
                    processRows,
                    planRows,
                    scenarioRows,
                    exerciseRows,
                    evidenceRows,
                ] = await Promise.all([
                    dbConn.select()
                        .from(schema.incidents)
                        .where(eq(schema.incidents.clientId, input.clientId))
                        .orderBy(desc(schema.incidents.id))
                        .limit(50),
                    dbConn.select()
                        .from(schema.riskScenarios)
                        .where(eq(schema.riskScenarios.clientId, input.clientId))
                        .orderBy(desc(schema.riskScenarios.id))
                        .limit(100),
                    dbConn.select()
                        .from(schema.vendors)
                        .where(eq(schema.vendors.clientId, input.clientId))
                        .orderBy(desc(schema.vendors.id))
                        .limit(100),
                    dbConn.select()
                        .from(schema.businessProcesses)
                        .where(eq(schema.businessProcesses.clientId, input.clientId))
                        .orderBy(desc(schema.businessProcesses.id))
                        .limit(100),
                    dbConn.select()
                        .from(schema.bcPlans)
                        .where(eq(schema.bcPlans.clientId, input.clientId))
                        .orderBy(desc(schema.bcPlans.id))
                        .limit(50),
                    dbConn.select()
                        .from(schema.disruptiveScenarios)
                        .where(eq(schema.disruptiveScenarios.clientId, input.clientId))
                        .orderBy(desc(schema.disruptiveScenarios.id))
                        .limit(50),
                    dbConn.select()
                        .from(schema.planExercises)
                        .where(eq(schema.planExercises.clientId, input.clientId))
                        .orderBy(desc(schema.planExercises.id))
                        .limit(50),
                    dbConn.select()
                        .from(schema.evidence)
                        .where(eq(schema.evidence.clientId, input.clientId))
                        .orderBy(desc(schema.evidence.id))
                        .limit(200),
                ]);

                const processIds = processRows.map((p: any) => p.id);
                const depRows = processIds.length > 0
                    ? await dbConn.select()
                        .from(schema.processDependencies)
                        .where(inArray(schema.processDependencies.processId, processIds))
                    : [];

                // 1. Active Incidents & NIS2/DORA clocks
                const activeIncidents = incidentRows
                    .filter((i: any) => !i.archivedAt && !["closed", "resolved"].includes(String(i.status || "").toLowerCase()))
                    .map((i: any) => {
                        const anchor = i.awareAt || i.detectedAt || i.createdAt;
                        const elapsedHours = anchor
                            ? Math.max(0, Math.round((Date.now() - new Date(anchor).getTime()) / 3600000))
                            : 0;
                        return {
                            id: i.id,
                            title: i.title,
                            severity: i.severity || "low",
                            status: i.status || "open",
                            isContinuityTriggered: Boolean(i.isContinuityTriggered),
                            isSignificant: Boolean(i.isSignificant),
                            doraMajor: Boolean(i.doraMajor),
                            elapsedHours,
                            nis2EarlyWarningHoursLeft: i.isSignificant && !i.earlyWarningSentAt ? Math.max(0, 24 - elapsedHours) : null,
                            doraInitialHoursLeft: i.doraMajor && !i.doraInitialReportSentAt ? Math.max(0, 4 - elapsedHours) : null,
                        };
                    });

                // 2. Open Continuity / Availability Risks
                const continuityRe = /\b(continuity|bcp|bia|outage|ransomware|availability|disaster|recovery|rto|rpo|downtime|disrupt|failover|backup|supplier|vendor|crisis)\b/i;
                const closedRiskStatuses = new Set(["mitigated", "closed", "treated", "accepted", "transferred"]);
                const continuityRisks = riskRows
                    .filter((r: any) => {
                        const blob = `${r.title || ""} ${r.description || ""} ${r.category || ""}`;
                        return continuityRe.test(blob);
                    })
                    .map((r: any) => ({
                        id: r.id,
                        title: r.title,
                        category: r.category || "Operational",
                        inherentRisk: r.inherentRisk || "Medium",
                        inherentScore: r.inherentScore || 9,
                        status: r.status || "open",
                        isOpen: !closedRiskStatuses.has(String(r.status || "").toLowerCase()),
                    }));

                // 3. Vendor SPOFs (Vendors linked to processes + Critical ICT vendors)
                const processNameById = new Map<number, { name: string; tier: string; rto: string }>();
                for (const p of processRows) {
                    processNameById.set(p.id, {
                        name: p.name,
                        tier: p.criticalityTier || "Standard",
                        rto: p.rto || "N/A",
                    });
                }

                const vendorDepsMap = new Map<string, { vendorId?: number; vendorName: string; criticality: string; processes: Array<{ name: string; tier: string; rto: string }> }>();
                for (const dep of depRows) {
                    if (String(dep.dependencyType || "").toLowerCase() !== "vendor") continue;
                    const key = String(dep.dependencyName || "").trim().toLowerCase();
                    if (!key) continue;
                    const matchedVendor = vendorRows.find(
                        (v: any) => v.id === dep.dependencyId || String(v.name || "").trim().toLowerCase() === key
                    );
                    const entry = vendorDepsMap.get(key) || {
                        vendorId: matchedVendor?.id || dep.dependencyId || undefined,
                        vendorName: matchedVendor?.name || dep.dependencyName,
                        criticality: matchedVendor?.criticality || dep.criticality || "High",
                        processes: [],
                    };
                    const proc = processNameById.get(dep.processId);
                    if (proc) entry.processes.push(proc);
                    vendorDepsMap.set(key, entry);
                }

                // Also surface Critical/High vendors from TPRM that have no explicit BCP process link yet
                for (const v of vendorRows) {
                    const crit = String(v.criticality || "").toLowerCase();
                    if (crit !== "critical" && crit !== "high") continue;
                    const key = String(v.name || "").trim().toLowerCase();
                    if (!key || vendorDepsMap.has(key)) continue;
                    vendorDepsMap.set(key, {
                        vendorId: v.id,
                        vendorName: v.name,
                        criticality: v.criticality || "High",
                        processes: [],
                    });
                }

                const vendorSpofs = Array.from(vendorDepsMap.values())
                    .map((v) => ({
                        ...v,
                        isSpof: v.processes.length >= 2 || v.processes.some((p) => /tier 1|critical/i.test(p.tier)) || /critical/i.test(v.criticality),
                    }))
                    .sort((a, b) => b.processes.length - a.processes.length)
                    .slice(0, 12);

                // 4. Overdue BCP Plans (>365 days since last test or never tested)
                const oneYearMs = 365 * 24 * 60 * 60 * 1000;
                const overduePlans = planRows.filter((p: any) => {
                    if (!p.lastTestedDate) return true;
                    return Date.now() - new Date(p.lastTestedDate).getTime() > oneYearMs;
                });

                // 5. Published BCP Evidence Artifacts
                const bcpEvidence = evidenceRows
                    .filter((ev: any) =>
                        /^BCP-/i.test(String(ev.evidenceId || "")) ||
                        /ISO 22301|Business Continuity/i.test(String(ev.framework || ev.type || ""))
                    )
                    .slice(0, 20)
                    .map((ev: any) => ({
                        id: ev.id,
                        evidenceId: ev.evidenceId,
                        title: ev.title,
                        status: ev.status,
                        framework: ev.framework,
                        lastVerified: ev.lastVerified || ev.updatedAt,
                    }));

                return {
                    activeIncidents,
                    continuityTriggeredIncidentsCount: activeIncidents.filter((i: any) => i.isContinuityTriggered).length,
                    continuityRisks,
                    openContinuityRisksCount: continuityRisks.filter((r: any) => r.isOpen).length,
                    vendorSpofs,
                    spofCount: vendorSpofs.filter((v) => v.isSpof).length,
                    overduePlansCount: overduePlans.length,
                    bcpEvidence,
                    plans: planRows.map((p: any) => ({
                        id: p.id,
                        title: p.title,
                        status: p.status,
                        version: p.version,
                        lastTestedDate: p.lastTestedDate,
                    })),
                    scenarios: scenarioRows.map((s: any) => ({
                        id: s.id,
                        title: s.title,
                        likelihood: s.likelihood,
                        potentialImpact: s.potentialImpact,
                    })),
                    exercises: exerciseRows.map((e: any) => ({
                        id: e.id,
                        planId: e.planId,
                        title: e.title,
                        type: e.type,
                        status: e.status,
                        outcome: e.outcome,
                        startDate: e.startDate,
                    })),
                    vendors: vendorRows.map((v: any) => ({
                        id: v.id,
                        name: v.name,
                        criticality: v.criticality || "Medium",
                    })),
                    processes: processRows.map((p: any) => ({
                        id: p.id,
                        name: p.name,
                        criticalityTier: p.criticalityTier || "Standard",
                        rto: p.rto || "N/A",
                    })),
                };
            }),

        activatePlanForIncident: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                planId: z.number(),
                incidentId: z.number().optional(),
                newIncidentTitle: z.string().optional(),
                severity: z.enum(["low", "medium", "high", "critical"]).default("critical"),
                triggerNis2Clock: z.boolean().default(true),
                triggerDoraClock: z.boolean().default(false),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                const [plan] = await dbConn.select()
                    .from(schema.bcPlans)
                    .where(and(eq(schema.bcPlans.id, input.planId), eq(schema.bcPlans.clientId, input.clientId)))
                    .limit(1);
                if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "BCP Plan not found" });

                const now = new Date();
                const logEntry = {
                    at: now.toISOString(),
                    note: `BCP Plan Activated: "${plan.title}" (v${plan.version || "1.0"})${input.notes ? ` — ${input.notes}` : ""}`,
                };

                let targetIncidentId = input.incidentId;

                if (targetIncidentId) {
                    const [existing] = await dbConn.select()
                        .from(schema.incidents)
                        .where(and(eq(schema.incidents.id, targetIncidentId), eq(schema.incidents.clientId, input.clientId)))
                        .limit(1);
                    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Incident not found" });

                    const existingLog = Array.isArray(existing.playbookLog) ? existing.playbookLog : [];
                    await dbConn.update(schema.incidents)
                        .set({
                            isContinuityTriggered: true,
                            ...(input.triggerNis2Clock ? { isSignificant: true, awareAt: existing.awareAt || now } : {}),
                            ...(input.triggerDoraClock ? { doraMajor: true, doraAwareAt: existing.doraAwareAt || now, doraClassifiedAt: existing.doraClassifiedAt || now } : {}),
                            recoveryActions: existing.recoveryActions
                                ? `${existing.recoveryActions}\n[BCP Activated] ${plan.title}`
                                : `[BCP Activated] ${plan.title}`,
                            playbookLog: [...existingLog, logEntry],
                            updatedAt: now,
                        } as any)
                        .where(and(eq(schema.incidents.id, targetIncidentId), eq(schema.incidents.clientId, input.clientId)));
                } else {
                    const [createdInc] = await dbConn.insert(schema.incidents).values({
                        clientId: input.clientId,
                        title: input.newIncidentTitle?.trim() || `Crisis Activation: ${plan.title}`,
                        severity: input.severity,
                        status: "open",
                        detectedAt: now,
                        isContinuityTriggered: true,
                        isSignificant: input.triggerNis2Clock,
                        awareAt: input.triggerNis2Clock ? now : null,
                        doraMajor: input.triggerDoraClock,
                        doraAwareAt: input.triggerDoraClock ? now : null,
                        doraClassifiedAt: input.triggerDoraClock ? now : null,
                        cause: "business_continuity_activation",
                        description: input.notes?.trim() || `Crisis declared from Business Continuity Hub activating plan "${plan.title}".`,
                        recoveryActions: `[BCP Activated] ${plan.title}`,
                        playbookLog: [logEntry],
                        reporterName: ctx.user?.name || "BCP Lead",
                        createdAt: now,
                        updatedAt: now,
                    } as any).returning();
                    targetIncidentId = createdInc.id;
                }

                await logActivity({
                    userId: ctx.user?.id,
                    clientId: input.clientId,
                    action: "trigger",
                    entityType: "bcp_plan",
                    entityId: plan.id,
                    details: {
                        planTitle: plan.title,
                        incidentId: targetIncidentId,
                        triggerNis2Clock: input.triggerNis2Clock,
                        triggerDoraClock: input.triggerDoraClock,
                    },
                });

                return { success: true, incidentId: targetIncidentId, planId: plan.id, planTitle: plan.title };
            }),

        syncScenarioToRiskRegister: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                scenarioId: z.number(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                const [scenario] = await dbConn.select()
                    .from(schema.disruptiveScenarios)
                    .where(and(eq(schema.disruptiveScenarios.id, input.scenarioId), eq(schema.disruptiveScenarios.clientId, input.clientId)))
                    .limit(1);
                if (!scenario) throw new TRPCError({ code: "NOT_FOUND", message: "Disruptive scenario not found" });

                const riskTitle = `[BCP Scenario] ${scenario.title}`;
                const [existing] = await dbConn.select()
                    .from(schema.riskScenarios)
                    .where(and(eq(schema.riskScenarios.clientId, input.clientId), eq(schema.riskScenarios.title, riskTitle)))
                    .limit(1);

                if (existing) {
                    return { success: true, riskId: existing.id, alreadySynced: true, title: riskTitle };
                }

                const likelihoodStr = String(scenario.likelihood || "medium").toLowerCase();
                const likelihoodNum = likelihoodStr.includes("high") ? 4 : likelihoodStr.includes("low") ? 2 : 3;
                const impactNum = /critical|severe|catastrophic|high/i.test(String(scenario.potentialImpact || "")) ? 5 : 4;
                const inherentScore = likelihoodNum * impactNum;
                const inherentRisk = getMatrixScoreLevel(inherentScore);
                const now = new Date();

                const [savedScenario] = await dbConn.insert(schema.riskScenarios).values({
                    clientId: input.clientId,
                    assessmentType: "operational",
                    title: riskTitle,
                    description: `${scenario.description || ""}${scenario.potentialImpact ? `\nPotential Impact: ${scenario.potentialImpact}` : ""}`,
                    likelihood: String(likelihoodNum),
                    impact: String(impactNum),
                    inherentScore,
                    inherentRisk,
                    category: "Business Continuity & Availability",
                    customMitigationPlan: scenario.mitigationStrategies || undefined,
                    status: "open",
                    updatedAt: now,
                } as any).returning();

                await dbConn.insert(schema.riskAssessments).values({
                    clientId: input.clientId,
                    assessmentId: `BCP-SCEN-${scenario.id}-${Date.now()}`,
                    title: riskTitle,
                    threatDescription: scenario.description || scenario.title,
                    likelihood: String(likelihoodNum),
                    impact: String(impactNum),
                    inherentScore,
                    inherentRisk,
                    riskId: savedScenario.id,
                    category: "Business Continuity & Availability",
                    status: "draft",
                    contextSnapshot: { source: "BCP Disruptive Scenario", scenarioId: scenario.id },
                    createdAt: now,
                    updatedAt: now,
                } as any);

                await logActivity({
                    userId: ctx.user?.id,
                    clientId: input.clientId,
                    action: "sync",
                    entityType: "risk",
                    entityId: savedScenario.id,
                    details: { source: "bcp_disruptive_scenario", scenarioId: scenario.id, title: riskTitle },
                });

                return { success: true, riskId: savedScenario.id, alreadySynced: false, title: riskTitle };
            }),

        publishBcpEvidence: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                artifactKind: z.enum(["plan", "exercise", "bia"]),
                artifactId: z.number(),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                const now = new Date();
                let evidenceCode = "";
                let title = "";
                let description = "";

                if (input.artifactKind === "plan") {
                    const [plan] = await dbConn.select().from(schema.bcPlans)
                        .where(and(eq(schema.bcPlans.id, input.artifactId), eq(schema.bcPlans.clientId, input.clientId))).limit(1);
                    if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "BCP Plan not found" });
                    evidenceCode = `BCP-PLAN-${plan.id}`;
                    title = `Approved BCP Recovery Plan: ${plan.title} (v${plan.version || "1.0"})`;
                    description = `ISO 22301 / ISO 27001 A.5.29 / NIS2 Art. 21(2)(c) Business Continuity Plan evidence.\nStatus: ${plan.status || "approved"}\nLast Tested: ${plan.lastTestedDate ? new Date(plan.lastTestedDate).toISOString().slice(0, 10) : "Scheduled"}${input.notes ? `\nNotes: ${input.notes}` : ""}`;
                } else if (input.artifactKind === "exercise") {
                    const [ex] = await dbConn.select().from(schema.planExercises)
                        .where(and(eq(schema.planExercises.id, input.artifactId), eq(schema.planExercises.clientId, input.clientId))).limit(1);
                    if (!ex) throw new TRPCError({ code: "NOT_FOUND", message: "BCP Exercise not found" });
                    evidenceCode = `BCP-EX-${ex.id}`;
                    title = `BCP Continuity Exercise Proof: ${ex.title} (${ex.type})`;
                    description = `ISO 22301 Clause 8.5 / ISO 27001 A.5.30 / DORA Testing Evidence.\nExercise Type: ${ex.type}\nStatus: ${ex.status}\nOutcome: ${ex.outcome || "Completed"}${input.notes ? `\nNotes: ${input.notes}` : ""}`;
                    if (ex.planId) {
                        await dbConn.update(schema.bcPlans)
                            .set({ lastTestedDate: now } as any)
                            .where(and(eq(schema.bcPlans.id, ex.planId), eq(schema.bcPlans.clientId, input.clientId)));
                    }
                } else {
                    const [bia] = await dbConn.select().from(schema.businessImpactAnalyses)
                        .where(and(eq(schema.businessImpactAnalyses.id, input.artifactId), eq(schema.businessImpactAnalyses.clientId, input.clientId))).limit(1);
                    if (!bia) throw new TRPCError({ code: "NOT_FOUND", message: "BIA record not found" });
                    evidenceCode = `BCP-BIA-${bia.id}`;
                    title = `Business Impact Analysis (BIA): ${bia.title}`;
                    description = `ISO 22301 Clause 8.2.2 Business Impact Analysis evidence.\nStatus: ${bia.status || "approved"}${input.notes ? `\nNotes: ${input.notes}` : ""}`;
                }

                const [existingEv] = await dbConn.select()
                    .from(schema.evidence)
                    .where(and(eq(schema.evidence.clientId, input.clientId), eq(schema.evidence.evidenceId, evidenceCode)))
                    .limit(1);

                const [preferredControl] = await dbConn.select({ id: schema.clientControls.id })
                    .from(schema.clientControls)
                    .where(eq(schema.clientControls.clientId, input.clientId))
                    .limit(1);

                if (existingEv) {
                    await dbConn.update(schema.evidence)
                        .set({ title, description, status: "verified", lastVerified: now, updatedAt: now } as any)
                        .where(eq(schema.evidence.id, existingEv.id));
                } else if (preferredControl?.id) {
                    await dbConn.insert(schema.evidence).values({
                        clientId: input.clientId,
                        clientControlId: preferredControl.id,
                        evidenceId: evidenceCode,
                        title,
                        description,
                        type: "BCP Assurance Artifact",
                        framework: "ISO 22301",
                        status: "verified",
                        owner: ctx.user?.name || "BCP Lead",
                        lastVerified: now,
                        createdAt: now,
                        updatedAt: now,
                    } as any);
                }

                await logActivity({
                    userId: ctx.user?.id,
                    clientId: input.clientId,
                    action: "publish",
                    entityType: "evidence",
                    entityId: input.artifactId,
                    details: { evidenceCode, artifactKind: input.artifactKind },
                });

                return { success: true, evidenceCode, title };
            }),

        recordExerciseFailureActions: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                exerciseId: z.number(),
                createFinding: z.boolean().default(true),
                createRisk: z.boolean().default(true),
                createTask: z.boolean().default(true),
                gapSummary: z.string().optional(),
            }))
            .mutation(async ({ input, ctx }: any) => {
                const dbConn = await db.getDb();
                const [ex] = await dbConn.select()
                    .from(schema.planExercises)
                    .where(and(eq(schema.planExercises.id, input.exerciseId), eq(schema.planExercises.clientId, input.clientId)))
                    .limit(1);
                if (!ex) throw new TRPCError({ code: "NOT_FOUND", message: "BCP Exercise not found" });

                const now = new Date();
                const gapText = input.gapSummary?.trim() || ex.outcome || `Recovery target or continuity objective not met during exercise "${ex.title}".`;
                let findingId: number | null = null;
                let riskId: number | null = null;
                let taskId: number | null = null;

                if (input.createFinding) {
                    const [finding] = await dbConn.insert(schema.auditFindings).values({
                        clientId: input.clientId,
                        title: `[BCP Exercise Gap] ${ex.title}`,
                        description: gapText,
                        severity: "high",
                        status: "open",
                        authorId: ctx.user?.id || 1,
                        findingType: "minor_nc",
                        clauseRef: "ISO 22301 8.5 / ISO 27001 A.5.30",
                        correctiveAction: `Update recovery runbook and re-test "${ex.title}" within 30 days.`,
                        ownerName: ctx.user?.name || "BCP Lead",
                        createdAt: now,
                        updatedAt: now,
                    } as any).returning();
                    findingId = finding.id;
                }

                if (input.createRisk) {
                    const title = `[BCP Test Failure] ${ex.title}`;
                    const [savedScenario] = await dbConn.insert(schema.riskScenarios).values({
                        clientId: input.clientId,
                        assessmentType: "operational",
                        title,
                        description: gapText,
                        likelihood: "4",
                        impact: "4",
                        inherentScore: 16,
                        inherentRisk: "High",
                        category: "Business Continuity & Availability",
                        status: "open",
                        updatedAt: now,
                    } as any).returning();
                    riskId = savedScenario.id;

                    await dbConn.insert(schema.riskAssessments).values({
                        clientId: input.clientId,
                        assessmentId: `BCP-EX-RISK-${ex.id}-${Date.now()}`,
                        title,
                        threatDescription: gapText,
                        likelihood: "4",
                        impact: "4",
                        inherentScore: 16,
                        inherentRisk: "High",
                        riskId: savedScenario.id,
                        category: "Business Continuity & Availability",
                        status: "draft",
                        createdAt: now,
                        updatedAt: now,
                    } as any);
                }

                if (input.createTask) {
                    const [task] = await dbConn.insert(schema.projectTasks).values({
                        clientId: input.clientId,
                        title: `Remediate BCP Exercise Gap: ${ex.title}`,
                        description: gapText,
                        status: "todo",
                        priority: "high",
                        sourceType: "bcp_exercise",
                        sourceId: ex.id,
                    } as any).returning();
                    taskId = task.id;
                }

                return { success: true, findingId, riskId, taskId };
            }),

        linkVendorToProcess: clientProcedure
            .use(checkClientEditor)
            .input(z.object({
                clientId: z.number(),
                processId: z.number(),
                vendorId: z.number(),
                criticality: z.string().default("High"),
                notes: z.string().optional(),
            }))
            .mutation(async ({ input }: any) => {
                const dbConn = await db.getDb();
                const [[proc], [vendor]] = await Promise.all([
                    dbConn.select().from(schema.businessProcesses)
                        .where(and(eq(schema.businessProcesses.id, input.processId), eq(schema.businessProcesses.clientId, input.clientId))).limit(1),
                    dbConn.select().from(schema.vendors)
                        .where(and(eq(schema.vendors.id, input.vendorId), eq(schema.vendors.clientId, input.clientId))).limit(1),
                ]);
                if (!proc || !vendor) throw new TRPCError({ code: "NOT_FOUND", message: "Process or Vendor not found" });

                const [dep] = await dbConn.insert(schema.processDependencies).values({
                    processId: proc.id,
                    dependencyType: "vendor",
                    dependencyName: vendor.name,
                    dependencyId: vendor.id,
                    criticality: input.criticality || vendor.criticality || "High",
                    notes: input.notes || `Linked from TPRM Vendor Register (${vendor.criticality || "High"})`,
                } as any).returning();

                return { success: true, dependency: dep };
            }),
    }),
});
