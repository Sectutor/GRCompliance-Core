import { eq } from "drizzle-orm";
import { getDb } from "../db";
import * as schema from "../schema";
import { ownerIfActiveWorkspace } from "../lib/ai-governance/workspaceScope";

/** Positive integer ids only. Anything else is treated as a missing row. */
export function positiveId(value: unknown): number | null {
    const id = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(id) || id <= 0) return null;
    return id;
}

async function clientIdFrom(
    table: any,
    id: unknown,
): Promise<number | null> {
    const rowId = positiveId(id);
    if (rowId == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: table.clientId })
        .from(table)
        .where(eq(table.id, rowId))
        .limit(1);
    return row?.clientId ?? null;
}

export async function federalSspClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.federalSSPs, raw?.id ?? raw?.sspId);
}

export async function federalPoamClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.federalPoams, raw?.id ?? raw?.poamId);
}

export async function federalPoamItemClientId(raw: any): Promise<number | null> {
    const itemId = positiveId(raw?.id ?? raw?.itemId);
    if (itemId == null) return null;
    const db = await getDb();
    const [item] = await db
        .select({ poamId: schema.poamItems.poamId })
        .from(schema.poamItems)
        .where(eq(schema.poamItems.id, itemId))
        .limit(1);
    if (!item) return null;
    return clientIdFrom(schema.federalPoams, item.poamId);
}

export async function federalRmfClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.federalRmfWorkflows, raw?.id);
}

export async function federalStigChecklistClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.federalDisaStigChecklists, raw?.id ?? raw?.checklistId);
}

export async function federalStigItemClientId(raw: any): Promise<number | null> {
    const itemId = positiveId(raw?.id);
    if (itemId == null) return null;
    const db = await getDb();
    const [item] = await db
        .select({ checklistId: schema.federalDisaStigItems.checklistId })
        .from(schema.federalDisaStigItems)
        .where(eq(schema.federalDisaStigItems.id, itemId))
        .limit(1);
    if (!item) return null;
    return clientIdFrom(schema.federalDisaStigChecklists, item.checklistId);
}

export async function processingActivityClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.processingActivities, raw?.id);
}

export async function dpiaClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.dataProtImpactAssessments, raw?.id);
}

export async function transferClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.internationalTransfers, raw?.id ?? raw?.transferId);
}

export async function questionnaireClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.questionnaires, raw?.id);
}

export async function vendorClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendors, raw?.vendorId ?? raw?.id);
}

export async function vendorScanClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorScans, raw?.scanId ?? raw?.id);
}

export async function vendorAssessmentClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorAssessments, raw?.id);
}

export async function vendorContactClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorContacts, raw?.id);
}

export async function vendorContractClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorContracts, raw?.id);
}

export async function vendorDpaClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorDpas, raw?.id);
}

export async function vendorRequestClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.vendorRequests, raw?.id);
}

export async function gapAssessmentClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.gapAssessments, raw?.id ?? raw?.assessmentId);
}

export async function projectTaskClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.projectTasks, raw?.id);
}

export async function mappingClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.controlPolicyMappings, raw?.id);
}

export async function intakeItemClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.intakeItems, raw?.id ?? raw?.intakeItemId);
}

export async function knowledgeBaseClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.knowledgeBaseEntries, raw?.id);
}

export async function implementationPlanClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.implementationPlans, raw?.planId ?? raw?.id);
}

export async function roadmapClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.roadmaps, raw?.roadmapId ?? raw?.id);
}

/** Task rows do not store client_id. The plan that owns the task does. */
export async function implementationTaskClientId(raw: any): Promise<number | null> {
    const taskId = positiveId(raw?.taskId ?? raw?.id);
    if (taskId == null) return null;
    const db = await getDb();
    const [task] = await db
        .select({ planId: schema.implementationTasks.implementationPlanId })
        .from(schema.implementationTasks)
        .where(eq(schema.implementationTasks.id, taskId))
        .limit(1);
    if (!task) return null;
    return clientIdFrom(schema.implementationPlans, task.planId);
}

/**
 * Private templates belong to a workspace. System templates (no client_id)
 * return null so the caller can keep them platform-admin only.
 */
export async function implementationTemplateClientId(raw: any): Promise<number | null> {
    const templateId = positiveId(raw?.templateId ?? raw?.id);
    if (templateId == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.implementationTemplates.clientId })
        .from(schema.implementationTemplates)
        .where(eq(schema.implementationTemplates.id, templateId))
        .limit(1);
    if (!row) return null;
    return row.clientId ?? null;
}

export async function threatModelClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.threatModels, raw?.threatModelId ?? raw?.id);
}

export async function threatComponentClientId(raw: any): Promise<number | null> {
    const componentId = positiveId(raw?.id);
    if (componentId == null) return null;
    const db = await getDb();
    const [component] = await db
        .select({ threatModelId: schema.threatModelComponents.threatModelId })
        .from(schema.threatModelComponents)
        .where(eq(schema.threatModelComponents.id, componentId))
        .limit(1);
    if (!component) return null;
    return clientIdFrom(schema.threatModels, component.threatModelId);
}

export async function threatFlowClientId(raw: any): Promise<number | null> {
    const flowId = positiveId(raw?.id);
    if (flowId == null) return null;
    const db = await getDb();
    const [flow] = await db
        .select({ threatModelId: schema.threatModelDataFlows.threatModelId })
        .from(schema.threatModelDataFlows)
        .where(eq(schema.threatModelDataFlows.id, flowId))
        .limit(1);
    if (!flow) return null;
    return clientIdFrom(schema.threatModels, flow.threatModelId);
}

/**
 * Kanban moves address several tables. The workspace is always the moved row's,
 * never the caller's first membership.
 */
export async function kanbanRecordClientId(raw: any): Promise<number | null> {
    const sourceType = raw?.sourceType || "project_task";
    const id = positiveId(raw?.id);
    if (id == null) return null;
    if (sourceType === "project_task") return clientIdFrom(schema.projectTasks, id);
    if (sourceType === "remediation") return clientIdFrom(schema.remediationTasks, id);
    if (sourceType === "control") return clientIdFrom(schema.clientControls, id);
    if (sourceType === "policy") return clientIdFrom(schema.clientPolicies, id);
    if (sourceType === "risk_treatment") {
        const db = await getDb();
        const [row] = await db
            .select({
                clientId: schema.riskTreatments.clientId,
                riskScenarioId: schema.riskTreatments.riskScenarioId,
                riskAssessmentId: schema.riskTreatments.riskAssessmentId,
            })
            .from(schema.riskTreatments)
            .where(eq(schema.riskTreatments.id, id))
            .limit(1);
        if (!row) return null;
        if (row.clientId) return row.clientId;
        if (row.riskScenarioId) {
            const owner = await clientIdFrom(schema.riskScenarios, row.riskScenarioId);
            if (owner) return owner;
        }
        if (row.riskAssessmentId) return clientIdFrom(schema.riskAssessments, row.riskAssessmentId);
        return null;
    }
    return null;
}

/** ai_systems row. Accepts `id` or `aiSystemId`. */
export async function aiSystemClientId(raw: any): Promise<number | null> {
    return clientIdFrom(schema.aiSystems, raw?.aiSystemId ?? raw?.id);
}

/**
 * ai_impact_assessments has no client_id. The workspace is the parent
 * ai_systems row.
 */
export async function aiImpactAssessmentClientId(raw: any): Promise<number | null> {
    const assessmentId = positiveId(raw?.id);
    if (assessmentId == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ aiSystemId: schema.aiImpactAssessments.aiSystemId })
        .from(schema.aiImpactAssessments)
        .where(eq(schema.aiImpactAssessments.id, assessmentId))
        .limit(1);
    if (!row) return null;
    return clientIdFrom(schema.aiSystems, row.aiSystemId);
}

/**
 * ai_system_controls has no client_id. Procedures address the parent system
 * (`aiSystemId`). A bare mapping id falls back through that system.
 */
export async function aiSystemControlClientId(raw: any): Promise<number | null> {
    const systemId = positiveId(raw?.aiSystemId);
    if (systemId != null) return clientIdFrom(schema.aiSystems, systemId);
    const mappingId = positiveId(raw?.id);
    if (mappingId == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ aiSystemId: schema.aiSystemControls.aiSystemId })
        .from(schema.aiSystemControls)
        .where(eq(schema.aiSystemControls.id, mappingId))
        .limit(1);
    if (!row) return null;
    return clientIdFrom(schema.aiSystems, row.aiSystemId);
}

/**
 * EU AI Act compliance is owned by the AI system it describes.
 * A client-supplied clientId on the compliance row is not the owner.
 */
export async function aiEuAiActComplianceClientId(raw: any): Promise<number | null> {
    const systemId = positiveId(raw?.aiSystemId);
    if (systemId != null) return clientIdFrom(schema.aiSystems, systemId);
    return clientIdFrom(schema.aiEuAiActCompliance, raw?.id);
}

export async function aiSystemInWorkspace(raw: any): Promise<number | null> {
    const id = positiveId(raw?.aiSystemId ?? raw?.systemId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.aiSystems.clientId })
        .from(schema.aiSystems)
        .where(eq(schema.aiSystems.id, id))
        .limit(1);
    if (!row) return null;
    return ownerIfActiveWorkspace(row.clientId, raw?.clientId);
}

export async function aiActObligationClientId(raw: any): Promise<number | null> {
    const id = positiveId(raw?.id ?? raw?.obligationId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.aiActObligations.clientId })
        .from(schema.aiActObligations)
        .where(eq(schema.aiActObligations.id, id))
        .limit(1);
    if (!row) return null;
    return ownerIfActiveWorkspace(row.clientId, raw?.clientId);
}

export async function aiFriaClientId(raw: any): Promise<number | null> {
    const id = positiveId(raw?.id ?? raw?.friaId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.aiFriaAssessments.clientId })
        .from(schema.aiFriaAssessments)
        .where(eq(schema.aiFriaAssessments.id, id))
        .limit(1);
    if (!row) return null;
    return ownerIfActiveWorkspace(row.clientId, raw?.clientId);
}

export async function aiImpactClientId(raw: any): Promise<number | null> {
    const id = positiveId(raw?.id ?? raw?.impactId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({
            clientId: schema.aiImpactAssessments.clientId,
            aiSystemId: schema.aiImpactAssessments.aiSystemId,
        })
        .from(schema.aiImpactAssessments)
        .where(eq(schema.aiImpactAssessments.id, id))
        .limit(1);
    if (!row) return null;
    let clientId = row.clientId;
    if (clientId == null) {
        const [system] = await db
            .select({ clientId: schema.aiSystems.clientId })
            .from(schema.aiSystems)
            .where(eq(schema.aiSystems.id, row.aiSystemId))
            .limit(1);
        clientId = system?.clientId ?? null;
    }
    return ownerIfActiveWorkspace(clientId, raw?.clientId);
}

export async function aiIncidentClientId(raw: any): Promise<number | null> {
    const id = positiveId(raw?.id ?? raw?.incidentId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.incidents.clientId })
        .from(schema.incidents)
        .where(eq(schema.incidents.id, id))
        .limit(1);
    if (!row) return null;
    return ownerIfActiveWorkspace(row.clientId, raw?.clientId);
}

export async function aiIntakeClientId(raw: any): Promise<number | null> {
    const id = positiveId(raw?.id ?? raw?.intakeId);
    if (id == null) return null;
    const db = await getDb();
    const [row] = await db
        .select({ clientId: schema.aiIntakeRequests.clientId })
        .from(schema.aiIntakeRequests)
        .where(eq(schema.aiIntakeRequests.id, id))
        .limit(1);
    if (!row) return null;
    return ownerIfActiveWorkspace(row.clientId, raw?.clientId);
}
