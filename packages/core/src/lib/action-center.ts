import { getDb } from '../db';
import * as schema from '../schema';
import { eq, and, lt, gte, desc, sql, ne, inArray, or, isNull, notExists } from 'drizzle-orm';
import { controlDisplayRef } from './controlDisplayRef';
import type { ActionI18n } from './actionCopy';
import {
  controlActionUrl,
  controlsWithoutEvidenceItems,
  policyActionUrl,
  riskActionUrl,
  unapprovedPolicyItems,
  unownedControlItems,
  unownedRiskItems,
  type ControlGapRow,
  type PolicyGapRow,
  type RiskGapRow,
} from './nextStepLinks';

export interface ActionItem {
  id: string;
  type:
    | 'evidence_expiring'
    | 'evidence_missing'
    | 'control_overdue'
    | 'review_due'
    | 'access_review_pending'
    | 'vendor_assessment_due'
    | 'vendor_risk_alert'
    | 'policy_review_due'
    | 'task_overdue'
    | 'training_incomplete'
    | 'exception_expiring'
    | 'connector_failed'
    | 'risk_critical'
    | 'incident_active'
    | 'cloud_drift'
    | 'control_due'
    | 'control_review_due'
    | 'control_no_owner'
    | 'risk_no_owner'
    | 'control_no_evidence'
    | 'policy_unapproved';
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  module: string;
  entityId: number;
  entityType: string;
  dueDate?: Date;
  daysUntilDue?: number;
  actionUrl?: string;
  actionLabel?: string;
  frameworks?: string[];
  createdAt: Date;
  i18n?: ActionI18n;
}

function daysUntil(d: Date): number {
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export async function getActionItems(clientId: number, userId: number): Promise<ActionItem[]> {
  const db = await getDb();
  const items: ActionItem[] = [];
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  // 1. Evidence expiring or already expired — items with expirationDate <= 30 days from now
  try {
    const expiringEvidence = await db.select()
      .from(schema.evidence)
      .where(
        and(
          eq(schema.evidence.clientId, clientId),
          lt(schema.evidence.expirationDate, in30Days)
        )
      );

    for (const ev of expiringEvidence) {
      const due = ev.expirationDate!;
      const d = daysUntil(due);
      let priority: ActionItem['priority'] = 'medium';
      if (d <= 0) priority = 'critical';
      else if (d <= 7) priority = 'high';

      const evidenceRef = controlDisplayRef({ numericId: ev.clientControlId });
      const evidenceName = ev.description || ev.evidenceId;
      const evidenceDate = due.toLocaleDateString();
      items.push({
        id: `evidence-expiring-${ev.id}`,
        type: 'evidence_expiring',
        title: `Evidence expiring: ${evidenceName}`,
        description: `Evidence for control ${evidenceRef} expires ${evidenceDate}`,
        priority,
        module: 'Evidence',
        entityId: ev.id,
        entityType: 'evidence',
        dueDate: due,
        daysUntilDue: d,
        actionUrl: ev.clientControlId
          ? controlActionUrl(clientId, ev.clientControlId)
          : `/clients/${clientId}/evidence`,
        actionLabel: 'Renew Evidence Artifact',
        i18n: {
          titleKey: 'actionEvidenceExpiringTitle',
          descriptionKey: 'actionEvidenceExpiringBody',
          actionKey: 'actionEvidenceExpiringAction',
          params: { name: evidenceName, ref: evidenceRef, date: evidenceDate },
        },
        frameworks: ['SOC 2 CC6.1', 'ISO 27001 A.9.4'],
        createdAt: ev.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching expiring evidence:', err);
  }

  // 1b. Evidence rejected or expired by status, when the control has no other verified evidence
  try {
    const listed = new Set(items.filter((i) => i.entityType === 'evidence').map((i) => i.entityId));
    const badEvidence = await db.select()
      .from(schema.evidence)
      .where(
        and(
          eq(schema.evidence.clientId, clientId),
          inArray(schema.evidence.status, ['rejected', 'expired'])
        )
      );
    for (const ev of badEvidence) {
      if (listed.has(ev.id) || !ev.clientControlId) continue;
      const [stillVerified] = await db.select({ id: schema.evidence.id })
        .from(schema.evidence)
        .where(and(eq(schema.evidence.clientControlId, ev.clientControlId), eq(schema.evidence.status, 'verified')))
        .limit(1);
      if (stillVerified) continue;
      const ref = controlDisplayRef({ numericId: ev.clientControlId });
      const what = ev.status === 'rejected' ? 'rejected' : 'expired';
      items.push({
        id: `evidence-${what}-${ev.id}`,
        type: 'evidence_missing',
        title: `Evidence ${what} for control ${ref}: ${ev.description || ev.evidenceId}`,
        description: `Evidence for control ${ref} was ${what} and no other verified evidence backs the control. Upload or verify new evidence.`,
        priority: 'high',
        module: 'Evidence',
        entityId: ev.id,
        entityType: 'evidence',
        actionUrl: controlActionUrl(clientId, ev.clientControlId),
        actionLabel: 'Upload Proof Artifact',
        frameworks: ['SOC 2 CC7.1', 'ISO 27001'],
        createdAt: ev.updatedAt || ev.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching rejected or expired evidence:', err);
  }

  // 2. Evidence missing — clientControls with status='implemented' that have no evidence records (Scenario 1)
  try {
    const implementedControls = await db.select({
      id: schema.clientControls.id,
      clientControlId: schema.clientControls.clientControlId,
      catalogControlId: schema.controls.controlId,
      createdAt: schema.clientControls.createdAt,
    })
      .from(schema.clientControls)
      .leftJoin(schema.controls, eq(schema.clientControls.controlId, schema.controls.id))
      .where(
        and(
          eq(schema.clientControls.clientId, clientId),
          eq(schema.clientControls.status, 'implemented')
        )
      );

    for (const ctrl of implementedControls) {
      const evidenceRecords = await db.select({ id: schema.evidence.id })
        .from(schema.evidence)
        .where(
          and(
            eq(schema.evidence.clientId, clientId),
            eq(schema.evidence.clientControlId, ctrl.id),
            eq(schema.evidence.status, 'verified')
          )
        )
        .limit(1);

      if (evidenceRecords.length === 0) {
        const ref = controlDisplayRef({
          clientControlCode: ctrl.clientControlId,
          catalogControlId: ctrl.catalogControlId,
          numericId: ctrl.id,
        });
        items.push({
          id: `evidence-missing-${ctrl.id}`,
          type: 'evidence_missing',
          title: `Missing evidence for implemented control ${ref}`,
          description: `Control ${ref} is marked as implemented but has no verified evidence records`,
          priority: 'high',
          module: 'Evidence',
          entityId: ctrl.id,
          entityType: 'clientControl',
          actionUrl: controlActionUrl(clientId, ctrl.id),
          actionLabel: 'Upload Proof Artifact',
          i18n: {
            titleKey: 'actionEvidenceMissingTitle',
            descriptionKey: 'actionEvidenceMissingBody',
            actionKey: 'actionEvidenceMissingAction',
            params: { ref },
          },
          frameworks: ['SOC 2 CC7.1', 'ISO 27001'],
          createdAt: ctrl.createdAt || now,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching missing evidence:', err);
  }

  // 3. Controls overdue — implementationTasks with plannedEndDate in the past and status != 'done' (Scenario 9)
  try {
    const overdueTasks = await db.select({
      task: schema.implementationTasks,
    })
      .from(schema.implementationTasks)
      .innerJoin(
        schema.implementationPlans,
        eq(schema.implementationTasks.implementationPlanId, schema.implementationPlans.id)
      )
      .where(
        and(
          eq(schema.implementationPlans.clientId, clientId),
          lt(schema.implementationTasks.plannedEndDate, now),
          ne(schema.implementationTasks.status, 'done')
        )
      );

    for (const { task } of overdueTasks) {
      const due = task.plannedEndDate!;
      const d = daysUntil(due);
      const priority: ActionItem['priority'] = d <= 0 ? 'critical' : 'high';

      const overdueDays = Math.abs(d);
      items.push({
        id: `control-overdue-${task.id}`,
        type: 'control_overdue',
        title: `Overdue task: ${task.title}`,
        description: task.description || `Implementation task overdue by ${overdueDays} days`,
        priority,
        module: 'Controls',
        entityId: task.id,
        entityType: 'implementationTask',
        dueDate: due,
        daysUntilDue: d,
        actionUrl: `/clients/${clientId}/implementation`,
        actionLabel: 'Complete Task',
        i18n: {
          titleKey: 'actionTaskOverdueTitle',
          descriptionKey: task.description ? undefined : 'actionTaskOverdueBody',
          actionKey: 'actionTaskOverdueAction',
          params: { name: task.title, days: overdueDays },
        },
        frameworks: ['NIST CSF', 'SOC 2'],
        createdAt: now,
      });
    }
  } catch (err) {
    console.error('Error fetching overdue tasks:', err);
  }

  // 4. Access reviews pending — accessReviewAssignments with status='pending' for user (Scenario 7)
  try {
    const pendingReviews = await db.select({
      assignment: schema.accessReviewAssignments,
      campaign: schema.accessReviewCampaigns,
    })
      .from(schema.accessReviewAssignments)
      .innerJoin(
        schema.accessReviewCampaigns,
        eq(schema.accessReviewAssignments.campaignId, schema.accessReviewCampaigns.id)
      )
      .where(
        and(
          eq(schema.accessReviewAssignments.reviewerId, userId),
          eq(schema.accessReviewCampaigns.clientId, clientId),
          eq(schema.accessReviewAssignments.status, 'pending')
        )
      );

    for (const { assignment, campaign } of pendingReviews) {
      items.push({
        id: `access-review-${assignment.id}`,
        type: 'access_review_pending',
        title: `Access review pending: ${campaign.name}`,
        description: `You have a pending access review for campaign ${campaign.name}`,
        priority: 'high',
        module: 'Access Reviews',
        entityId: assignment.id,
        entityType: 'accessReviewAssignment',
        dueDate: campaign.dueDate || undefined,
        daysUntilDue: campaign.dueDate ? daysUntil(campaign.dueDate) : undefined,
        actionUrl: `/clients/${clientId}/access-reviews`,
        actionLabel: 'Certify Permissions',
        i18n: {
          titleKey: 'actionAccessReviewTitle',
          descriptionKey: 'actionAccessReviewBody',
          actionKey: 'actionAccessReviewAction',
          params: { name: campaign.name },
        },
        frameworks: ['SOC 2 CC6.3', 'ISO 27001 A.9.2'],
        createdAt: assignment.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching pending access reviews:', err);
  }

  // 5. Vendor assessments due — vendorAssessmentRequests that are open and past due (Scenario 13)
  try {
    const vendorRequests = await db.select()
      .from(schema.vendorAssessmentRequests)
      .where(
        and(
          eq(schema.vendorAssessmentRequests.clientId, clientId),
          inArray(schema.vendorAssessmentRequests.status, ['sent', 'in_progress']),
          lt(schema.vendorAssessmentRequests.expiresAt, now)
        )
      );

    for (const req of vendorRequests) {
      items.push({
        id: `vendor-assessment-${req.id}`,
        type: 'vendor_assessment_due',
        title: `Vendor security assessment overdue`,
        description: `Assessment request ${req.id} for vendor ${req.vendorId} is past due`,
        priority: 'medium',
        module: 'Vendors',
        entityId: req.id,
        entityType: 'vendorAssessmentRequest',
        dueDate: req.expiresAt || undefined,
        daysUntilDue: req.expiresAt ? daysUntil(req.expiresAt) : undefined,
        actionUrl: `/clients/${clientId}/vendors`,
        actionLabel: 'Re-send Assessment',
        i18n: {
          titleKey: 'actionVendorOverdueTitle',
          descriptionKey: 'actionVendorOverdueBody',
          actionKey: 'actionVendorOverdueAction',
          params: { id: req.id, vendor: req.vendorId },
        },
        frameworks: ['ISO 27001 A.15.1', 'GDPR Art. 28'],
        createdAt: req.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching vendor assessments:', err);
  }

  // 5b. Vendor risk alerts — expired/expiring contracts and stale vendor reviews (anchored to vendor.updatedAt)
  try {
    const { vendorRiskAlertsForClient } = await import('../server/routers/vendorRisk');
    const vendorAlerts = await vendorRiskAlertsForClient(db, clientId, now);
    for (const alert of vendorAlerts) {
      const due = new Date(alert.dueDate);
      items.push({
        id: `vendor-alert-${alert.kind}-${alert.vendorId}-${alert.contractId ?? 0}`,
        type: 'vendor_risk_alert',
        title: alert.kind === 'review_overdue' ? `Vendor review overdue: ${alert.vendorName}` : `Vendor contract ${alert.kind === 'contract_expired' ? 'expired' : 'expiring'}: ${alert.vendorName}`,
        description: alert.message,
        priority: alert.severity,
        module: 'Vendors',
        entityId: alert.contractId ?? alert.vendorId,
        entityType: alert.contractId ? 'vendorContract' : 'vendor',
        dueDate: due,
        daysUntilDue: daysUntil(due),
        actionUrl: alert.contractId ? `/clients/${clientId}/vendors/contracts` : `/clients/${clientId}/vendors/${alert.vendorId}`,
        actionLabel: alert.kind === 'review_overdue' ? 'Review Vendor' : 'Manage Contract',
        frameworks: ['ISO 27001 A.5.20', 'NIS2 Art. 21(2)(d)'],
        createdAt: now,
      });
    }
  } catch (err) {
    console.error('Error fetching vendor risk alerts:', err);
  }

  // 6. Policy reviews due or overdue (real clientPolicies.reviewDueDate)
  try {
    const duePolicies = await db.select({
      id: schema.clientPolicies.id,
      name: schema.clientPolicies.name,
      reviewDueDate: schema.clientPolicies.reviewDueDate,
      createdAt: schema.clientPolicies.createdAt,
    })
      .from(schema.clientPolicies)
      .where(
        and(
          eq(schema.clientPolicies.clientId, clientId),
          lt(schema.clientPolicies.reviewDueDate, in30Days)
        )
      )
      .limit(15);

    for (const pol of duePolicies) {
      const due = pol.reviewDueDate!;
      const d = daysUntil(due);
      items.push({
        id: `policy-review-${pol.id}`,
        type: 'policy_review_due',
        title: d < 0 ? `Overdue policy review: ${pol.name}` : `Policy review due: ${pol.name}`,
        description: `Policy "${pol.name}" review ${d < 0 ? `was due ${Math.abs(d)} day(s) ago` : `is due on ${due.toLocaleDateString()}`}`,
        priority: d < 0 ? 'high' : 'medium',
        module: 'Policies',
        entityId: pol.id,
        entityType: 'clientPolicy',
        dueDate: due,
        daysUntilDue: d,
        actionUrl: `/clients/${clientId}/policies/${pol.id}`,
        actionLabel: 'Review and Publish',
        frameworks: ['SOC 2 CC2.1', 'ISO 27001 A.5.1'],
        createdAt: pol.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching overdue/due policies:', err);
  }

  // 7. Approved policy exceptions expiring or already expired
  try {
    const expiringExceptions = await db.select({ exception: schema.policyExceptions })
      .from(schema.policyExceptions)
      .innerJoin(schema.clientPolicies, eq(schema.policyExceptions.policyId, schema.clientPolicies.id))
      .where(
        and(
          eq(schema.clientPolicies.clientId, clientId),
          eq(schema.policyExceptions.status, 'approved'),
          lt(schema.policyExceptions.expirationDate, in30Days)
        )
      );

    for (const { exception: ex } of expiringExceptions) {
      const due = ex.expirationDate!;
      const d = daysUntil(due);

      const exceptionDate = due.toLocaleDateString();
      items.push({
        id: `exception-expiring-${ex.id}`,
        type: 'exception_expiring',
        title: `Policy exception expiring`,
        description: `Exception ${ex.id} for policy ${ex.policyId} expires ${exceptionDate}`,
        priority: 'high',
        module: 'Policies',
        entityId: ex.id,
        entityType: 'policyException',
        dueDate: due,
        daysUntilDue: d,
        // No dedicated exceptions route exists; /clients/:id/policies/:policyId
        // would capture the literal "exceptions" segment as a policy id.
        actionUrl: `/clients/${clientId}/policies`,
        actionLabel: 'Re-evaluate Risk',
        i18n: {
          titleKey: 'actionExceptionTitle',
          descriptionKey: 'actionExceptionBody',
          actionKey: 'actionExceptionAction',
          params: { id: ex.id, policy: ex.policyId, date: exceptionDate },
        },
        frameworks: ['ISO 27001 A.6.1.2', 'SOC 2'],
        createdAt: ex.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching policy exceptions:', err);
  }

  // 8. Connector failures — cloudConnections with status='error' (Scenario 8)
  try {
    const failedConnectors = await db.select()
      .from(schema.cloudConnections)
      .where(
        and(
          eq(schema.cloudConnections.clientId, clientId),
          eq(schema.cloudConnections.status, 'error')
        )
      );

    for (const conn of failedConnectors) {
      items.push({
        id: `connector-failed-${conn.id}`,
        type: 'connector_failed',
        title: `Cloud connector failed: ${conn.name}`,
        description: conn.errorMessage || `${conn.provider} collector has an authentication or permission error`,
        priority: 'critical',
        module: 'Integrations',
        entityId: conn.id,
        entityType: 'cloudConnection',
        // Connectors are managed in the workspace-wide integrations settings.
        actionUrl: `/settings/integrations`,
        actionLabel: 'Reconnect Integration',
        i18n: {
          titleKey: 'actionConnectorTitle',
          descriptionKey: conn.errorMessage ? undefined : 'actionConnectorBody',
          actionKey: 'actionConnectorAction',
          params: { name: conn.name, provider: conn.provider },
        },
        frameworks: ['SOC 2 CC6.6', 'NIST AC-4'],
        createdAt: conn.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching cloud connections:', err);
  }

  // 9. Critical Risk Treatments (Scenario 1, 3)
  try {
    const criticalTreatments = await db.select()
      .from(schema.riskTreatments)
      .where(
        and(
          eq(schema.riskTreatments.clientId, clientId),
          eq(schema.riskTreatments.priority, 'critical'),
          inArray(schema.riskTreatments.status, ['planned', 'in_progress'])
        )
      )
      .limit(5);

    for (const rt of criticalTreatments) {
      items.push({
        id: `risk-treatment-${rt.id}`,
        type: 'risk_critical',
        title: `Critical risk mitigation required: ${rt.id}`,
        description: rt.strategy || `Treatment is required for a high-impact organizational risk`,
        priority: 'critical',
        module: 'Risks',
        entityId: rt.id,
        entityType: 'riskTreatment',
        dueDate: rt.dueDate || undefined,
        daysUntilDue: rt.dueDate ? daysUntil(rt.dueDate) : undefined,
        actionUrl: rt.riskAssessmentId
          ? riskActionUrl(clientId, rt.riskAssessmentId)
          : `/clients/${clientId}/risks`,
        actionLabel: 'Execute Treatment',
        i18n: {
          titleKey: 'actionRiskCriticalTitle',
          descriptionKey: rt.strategy ? undefined : 'actionRiskCriticalBody',
          actionKey: 'actionRiskCriticalAction',
          params: { id: rt.id },
        },
        frameworks: ['ISO 27005', 'SOC 2 CC3.2', 'NIS2 Art. 21'],
        createdAt: rt.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching critical risk treatments:', err);
  }

  // 9b. Risk Assessments Exceeding Governance Risk Appetite or with Expired Acceptances
  try {
    const { getEffectiveAppetiteThreshold, evaluateToleranceStatus } = await import('../server/services/riskService');
    const appetiteThreshold = await getEffectiveAppetiteThreshold(db, clientId);
    const openRisks = await db.select({
      id: schema.riskAssessments.id,
      title: schema.riskAssessments.title,
      inherentScore: schema.riskAssessments.inherentScore,
      residualScore: schema.riskAssessments.residualScore,
      acceptanceRecord: schema.riskAssessments.acceptanceRecord,
      createdAt: schema.riskAssessments.createdAt,
    })
      .from(schema.riskAssessments)
      .where(and(eq(schema.riskAssessments.clientId, clientId), isNull(schema.riskAssessments.archivedAt)));

    // Only 8 are listed, so show expired acceptances first, then the highest and newest scores
    const breaches = openRisks
      .map((r: any) => {
        const effectiveScore = Number(r.residualScore ?? r.inherentScore ?? 0);
        const tolerance = effectiveScore > appetiteThreshold
          ? evaluateToleranceStatus(effectiveScore, appetiteThreshold, r.acceptanceRecord, now)
          : null;
        return { r, effectiveScore, tolerance };
      })
      .filter((x: any) => x.tolerance && x.tolerance !== 'accepted_above_appetite')
      .sort((a: any, b: any) =>
        Number(b.tolerance === 'acceptance_expired') - Number(a.tolerance === 'acceptance_expired')
        || b.effectiveScore - a.effectiveScore
        || new Date(b.r.createdAt || 0).getTime() - new Date(a.r.createdAt || 0).getTime())
      .slice(0, 8);

    for (const { r, effectiveScore, tolerance } of breaches) {
      const isExpired = tolerance === 'acceptance_expired';
      items.push({
        id: isExpired ? `risk-acceptance-expired-${r.id}` : `risk-appetite-breach-${r.id}`,
        type: 'risk_critical',
        title: isExpired
          ? `Expired risk acceptance: ${r.title || `Risk #${r.id}`}`
          : `Exceeds Risk Appetite (${effectiveScore} > ${appetiteThreshold}): ${r.title || `Risk #${r.id}`}`,
        description: isExpired
          ? `Executive risk acceptance has expired while score (${effectiveScore}) remains above the workspace appetite threshold (${appetiteThreshold}).`
          : `Current risk score (${effectiveScore}) exceeds the Governance Risk Appetite threshold (${appetiteThreshold}). Add mitigating controls or record formal Risk Acceptance.`,
        priority: 'critical',
        module: 'Risks',
        entityId: r.id,
        entityType: 'riskAssessment',
        actionUrl: riskActionUrl(clientId, r.id),
        actionLabel: isExpired ? 'Review Acceptance' : 'Treat or Accept Risk',
        frameworks: ['ISO 31000', 'ISO 27001 Cl. 6.1.3', 'COSO ERM'],
        createdAt: r.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error evaluating risk appetite breaches:', err);
  }

  // 9c. Open High/Critical Audit Findings
  try {
    const openFindings = await db.select()
      .from(schema.auditFindings)
      .where(
        and(
          eq(schema.auditFindings.clientId, clientId),
          eq(schema.auditFindings.status, 'open'),
          inArray(schema.auditFindings.severity, ['high', 'critical'])
        )
      )
      .limit(10);

    for (const f of openFindings) {
      items.push({
        id: `audit-finding-${f.id}`,
        type: 'review_due',
        title: `Open ${f.severity} audit finding: ${f.title}`,
        description: f.description || `Audit finding #${f.id} requires corrective action (CAPA).`,
        priority: f.severity === 'critical' || f.severity === 'major_nc' ? 'critical' : 'high',
        module: 'Audits',
        entityId: f.id,
        entityType: 'auditFinding',
        dueDate: f.dueDate || undefined,
        daysUntilDue: f.dueDate ? daysUntil(f.dueDate) : undefined,
        actionUrl: `/clients/${clientId}/audit-manager`,
        actionLabel: 'Remediate Finding',
        frameworks: ['ISO 27001 Cl. 10.2', 'SOC 2'],
        createdAt: f.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching open audit findings:', err);
  }

  // 9d. Open Notifiable Privacy Data Breaches (72h GDPR Art. 33)
  try {
    const openBreaches = await db.select()
      .from(schema.dataBreaches)
      .where(
        and(
          eq(schema.dataBreaches.clientId, clientId),
          inArray(schema.dataBreaches.status, ['open', 'investigating', 'reported'])
        )
      )
      .limit(8);

    for (const b of openBreaches) {
      // The breach title lives in metadata; older rows only have a description
      const metaTitle = typeof (b.metadata as any)?.title === 'string' ? String((b.metadata as any).title).trim() : '';
      const breachLabel = metaTitle || String(b.description || '').trim().slice(0, 80) || `#${b.id}`;
      items.push({
        id: `data-breach-${b.id}`,
        type: 'incident_active',
        title: `Active data breach: ${breachLabel}`,
        description: b.description || `Privacy breach #${b.id} — track GDPR Art. 33 72-hour supervisory notification.`,
        priority: 'critical',
        module: 'Privacy',
        entityId: b.id,
        entityType: 'dataBreach',
        actionUrl: `/clients/${clientId}/privacy/breaches`,
        actionLabel: 'Manage Breach',
        frameworks: ['GDPR Art. 33', 'NIS2 Art. 23'],
        createdAt: b.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching open data breaches:', err);
  }

  // 9e. Overdue or Critical Governance Work Items & Remediation Tasks
  try {
    const pendingWork = await db.select()
      .from(schema.workItems)
      .where(
        and(
          eq(schema.workItems.clientId, clientId),
          inArray(schema.workItems.status, ['pending', 'in_progress']),
          inArray(schema.workItems.priority, ['high', 'critical'])
        )
      )
      .limit(10);

    for (const wi of pendingWork) {
      items.push({
        id: `work-item-${wi.id}`,
        type: 'task_overdue',
        title: wi.title,
        description: wi.description || `Governance ${wi.type} item requires attention.`,
        priority: wi.priority === 'critical' ? 'critical' : 'high',
        module: 'Governance',
        entityId: wi.id,
        entityType: 'workItem',
        dueDate: wi.dueDate || undefined,
        daysUntilDue: wi.dueDate ? daysUntil(wi.dueDate) : undefined,
        actionUrl: `/clients/${clientId}/governance/workbench`,
        actionLabel: 'Open Workbench',
        frameworks: ['ISO 27001', 'COSO ERM'],
        createdAt: wi.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching governance work items:', err);
  }

  // 10. Controls past their due date (register-level accountability)
  try {
    const overdueControls = await db.select()
      .from(schema.clientControls)
      .where(
        and(
          eq(schema.clientControls.clientId, clientId),
          lt(schema.clientControls.dueDate, now),
          inArray(schema.clientControls.status, ['not_implemented', 'in_progress'])
        )
      )
      .limit(5);

    for (const cc of overdueControls) {
      const due = cc.dueDate!;
      const d = daysUntil(due);
      const priority: ActionItem['priority'] = d <= -30 ? 'high' : 'medium';
      const ref = controlDisplayRef({ clientControlCode: cc.clientControlId, numericId: cc.id });
      const dueLabel = due.toLocaleDateString();
      const owner = cc.owner || 'unassigned';

      items.push({
        id: `control-due-${cc.id}`,
        type: 'control_due',
        title: `Control ${ref} is past due`,
        description: `Due ${dueLabel} (${Math.abs(d)} days overdue). Owner: ${owner}`,
        priority,
        module: 'Controls',
        entityId: cc.id,
        entityType: 'clientControl',
        dueDate: due,
        daysUntilDue: d,
        actionUrl: controlActionUrl(clientId, cc.id),
        actionLabel: 'Update Control',
        i18n: {
          titleKey: 'actionControlDueTitle',
          descriptionKey: 'actionControlDueBody',
          actionKey: 'actionControlDueAction',
          params: { ref, date: dueLabel, days: Math.abs(d), owner },
        },
        frameworks: ['SOC 2 CC7.1', 'ISO 27001'],
        createdAt: cc.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching overdue controls:', err);
  }

  // 11. Implemented controls due for recertification review
  try {
    const reviewsDue = await db.select()
      .from(schema.clientControls)
      .where(
        and(
          eq(schema.clientControls.clientId, clientId),
          eq(schema.clientControls.status, 'implemented'),
          lt(schema.clientControls.nextReviewDate, now)
        )
      )
      .limit(5);

    for (const cc of reviewsDue) {
      const due = cc.nextReviewDate!;
      const d = daysUntil(due);
      const ref = controlDisplayRef({ clientControlCode: cc.clientControlId, numericId: cc.id });
      const reviewed = cc.lastReviewedAt ? cc.lastReviewedAt.toLocaleDateString() : '';

      items.push({
        id: `control-review-${cc.id}`,
        type: 'control_review_due',
        title: `Control review due: ${ref}`,
        description: reviewed
          ? `Implemented control last reviewed ${reviewed}. Recertification is ${d <= 0 ? `${Math.abs(d)} days overdue` : `due in ${d} days`}`
          : `Implemented control has not been reviewed. Recertification is ${Math.abs(d)} days overdue`,
        priority: 'medium',
        module: 'Controls',
        entityId: cc.id,
        entityType: 'clientControl',
        dueDate: due,
        daysUntilDue: d,
        actionUrl: controlActionUrl(clientId, cc.id),
        actionLabel: 'Review Control',
        i18n: {
          titleKey: 'actionControlReviewTitle',
          descriptionKey: !reviewed
            ? 'actionControlReviewBodyNever'
            : d <= 0
              ? 'actionControlReviewBodyOverdue'
              : 'actionControlReviewBodyUpcoming',
          actionKey: 'actionControlReviewAction',
          params: { ref, reviewed, days: Math.abs(d) },
        },
        frameworks: ['ISO 27001', 'SOC 2'],
        createdAt: cc.createdAt || now,
      });
    }
  } catch (err) {
    console.error('Error fetching control reviews due:', err);
  }

  // 12. Controls with no owner, risks with no owner, controls with no evidence, policies never approved.
  // Each read is limited and scoped to this workspace.
  try {
    const ownerRows = await db.select({
      id: schema.clientControls.id,
      owner: schema.clientControls.owner,
      status: schema.clientControls.status,
      applicability: schema.clientControls.applicability,
      clientControlId: schema.clientControls.clientControlId,
      catalogControlId: schema.controls.controlId,
      createdAt: schema.clientControls.createdAt,
    })
      .from(schema.clientControls)
      .leftJoin(schema.controls, eq(schema.clientControls.controlId, schema.controls.id))
      .where(and(
        eq(schema.clientControls.clientId, clientId),
        or(isNull(schema.clientControls.applicability), ne(schema.clientControls.applicability, 'not_applicable')),
        sql`coalesce(btrim(${schema.clientControls.owner}), '') = '' OR lower(btrim(${schema.clientControls.owner})) IN ('unassigned', 'none', 'n/a', 'na')`,
      ))
      .limit(20);

    const gapRows: ControlGapRow[] = ownerRows.map((row) => ({
      id: row.id,
      owner: row.owner,
      status: row.status,
      applicability: row.applicability,
      ref: controlDisplayRef({
        clientControlCode: row.clientControlId,
        catalogControlId: row.catalogControlId,
        numericId: row.id,
      }),
      hasEvidence: false,
      createdAt: row.createdAt,
    }));
    for (const item of unownedControlItems(clientId, gapRows, now)) {
      items.push({ ...item, frameworks: ['ISO 27001'], createdAt: item.createdAt });
    }
  } catch (err) {
    console.error('Error fetching controls with no owner:', err);
  }

  try {
    const bareRows = await db.select({
      id: schema.clientControls.id,
      owner: schema.clientControls.owner,
      status: schema.clientControls.status,
      applicability: schema.clientControls.applicability,
      clientControlId: schema.clientControls.clientControlId,
      catalogControlId: schema.controls.controlId,
      createdAt: schema.clientControls.createdAt,
    })
      .from(schema.clientControls)
      .leftJoin(schema.controls, eq(schema.clientControls.controlId, schema.controls.id))
      .where(and(
        eq(schema.clientControls.clientId, clientId),
        or(isNull(schema.clientControls.applicability), ne(schema.clientControls.applicability, 'not_applicable')),
        ne(schema.clientControls.status, 'implemented'),
        ne(schema.clientControls.status, 'not_applicable'),
        notExists(
          db.select({ id: schema.evidence.id })
            .from(schema.evidence)
            .where(and(
              eq(schema.evidence.clientId, clientId),
              eq(schema.evidence.clientControlId, schema.clientControls.id),
            )),
        ),
      ))
      .limit(20);

    const gapRows: ControlGapRow[] = bareRows
      .map((row) => ({
        id: row.id,
        owner: row.owner,
        status: row.status,
        applicability: row.applicability,
        ref: controlDisplayRef({
          clientControlCode: row.clientControlId,
          catalogControlId: row.catalogControlId,
          numericId: row.id,
        }),
        hasEvidence: false,
        createdAt: row.createdAt,
      }));
    for (const item of controlsWithoutEvidenceItems(clientId, gapRows, now)) {
      items.push({ ...item, frameworks: ['ISO 27001'], createdAt: item.createdAt });
    }
  } catch (err) {
    console.error('Error fetching controls with no evidence:', err);
  }

  try {
    const riskRows = await db.select({
      id: schema.riskAssessments.id,
      title: schema.riskAssessments.title,
      owner: schema.riskAssessments.riskOwner,
      createdAt: schema.riskAssessments.createdAt,
    })
      .from(schema.riskAssessments)
      .where(and(
        eq(schema.riskAssessments.clientId, clientId),
        isNull(schema.riskAssessments.archivedAt),
        sql`coalesce(btrim(${schema.riskAssessments.riskOwner}), '') = '' OR lower(btrim(${schema.riskAssessments.riskOwner})) IN ('unassigned', 'none', 'n/a', 'na')`,
      ))
      .limit(20);
    const gaps: RiskGapRow[] = riskRows.map((row) => ({
      id: row.id,
      title: row.title,
      owner: row.owner,
      createdAt: row.createdAt,
    }));
    for (const item of unownedRiskItems(clientId, gaps, now)) {
      items.push({ ...item, frameworks: ['ISO 27001'], createdAt: item.createdAt });
    }
  } catch (err) {
    console.error('Error fetching risks with no owner:', err);
  }

  try {
    const policyRows = await db.select({
      id: schema.clientPolicies.id,
      name: schema.clientPolicies.name,
      status: schema.clientPolicies.status,
      approvalStatus: schema.clientPolicies.approvalStatus,
      createdAt: schema.clientPolicies.createdAt,
    })
      .from(schema.clientPolicies)
      .where(and(
        eq(schema.clientPolicies.clientId, clientId),
        inArray(schema.clientPolicies.status, ['draft', 'review']),
        or(isNull(schema.clientPolicies.approvalStatus), ne(schema.clientPolicies.approvalStatus, 'approved')),
      ))
      .limit(20);
    const gaps: PolicyGapRow[] = policyRows.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status,
      approvalStatus: row.approvalStatus,
      createdAt: row.createdAt,
    }));
    for (const item of unapprovedPolicyItems(clientId, gaps, now)) {
      items.push({ ...item, frameworks: ['ISO 27001'], createdAt: item.createdAt });
    }
  } catch (err) {
    console.error('Error fetching unapproved policies:', err);
  }

  // 15. Proactive NIS2 Article 23 Incident Reporting Clocks (24h Early Warning, 72h Notification, 1-Month Final Report)
  try {
    const significantIncidents = await db.select({
      id: schema.incidents.id,
      title: schema.incidents.title,
      status: schema.incidents.status,
      isSignificant: schema.incidents.isSignificant,
      detectedAt: schema.incidents.detectedAt,
      awareAt: schema.incidents.awareAt,
      earlyWarningSentAt: schema.incidents.earlyWarningSentAt,
      notificationSubmittedAt: schema.incidents.notificationSubmittedAt,
      finalReportSentAt: schema.incidents.finalReportSentAt,
      createdAt: schema.incidents.createdAt,
    })
      .from(schema.incidents)
      .where(and(
        eq(schema.incidents.clientId, clientId),
        eq(schema.incidents.isSignificant, true),
        ne(schema.incidents.status, 'resolved'),
      ))
      .limit(10);

    for (const inc of significantIncidents) {
      const anchor = inc.awareAt || inc.detectedAt || inc.createdAt;
      if (!anchor) continue;
      const anchorMs = new Date(anchor).getTime();
      const nowMs = now.getTime();

      if (!inc.earlyWarningSentAt) {
        const dueMs = anchorMs + 24 * 60 * 60 * 1000;
        const hoursLeft = Math.round((dueMs - nowMs) / (60 * 60 * 1000));
        if (hoursLeft <= 6) {
          const overdue = hoursLeft < 0;
          items.push({
            id: `nis2-art23-24h-${inc.id}`,
            type: 'risk_critical',
            title: overdue
              ? `NIS2 24h Early Warning OVERDUE: ${inc.title}`
              : `NIS2 24h Early Warning due in ${Math.max(0, hoursLeft)}h: ${inc.title}`,
            description: overdue
              ? `The 24-hour CSIRT early-warning deadline under NIS2 Article 23(4)(a) has passed (${Math.abs(hoursLeft)}h overdue). File immediately.`
              : `Significant incident requires an Early Warning to the national CSIRT within 24 hours of awareness.`,
            priority: overdue ? 'critical' : 'high',
            module: 'NIS2 / Cyber',
            entityId: inc.id,
            entityType: 'incident',
            dueDate: new Date(dueMs),
            daysUntilDue: Math.ceil((dueMs - nowMs) / (24 * 60 * 60 * 1000)),
            actionUrl: `/clients/${clientId}/nis2/incident-reporting`,
            actionLabel: 'File Early Warning',
            frameworks: ['NIS2 Art. 23(4)(a)'],
            createdAt: inc.createdAt || now,
          });
        }
      } else if (!inc.notificationSubmittedAt) {
        const dueMs = anchorMs + 72 * 60 * 60 * 1000;
        const hoursLeft = Math.round((dueMs - nowMs) / (60 * 60 * 1000));
        if (hoursLeft <= 12) {
          const overdue = hoursLeft < 0;
          items.push({
            id: `nis2-art23-72h-${inc.id}`,
            type: 'risk_critical',
            title: overdue
              ? `NIS2 72h Incident Notification OVERDUE: ${inc.title}`
              : `NIS2 72h Incident Notification due in ${Math.max(0, hoursLeft)}h: ${inc.title}`,
            description: overdue
              ? `The 72-hour formal incident notification deadline under NIS2 Article 23(4)(b) has passed.`
              : `Submit the formal severity, impact, and IoC notification to the CSIRT within 72 hours.`,
            priority: overdue ? 'critical' : 'high',
            module: 'NIS2 / Cyber',
            entityId: inc.id,
            entityType: 'incident',
            dueDate: new Date(dueMs),
            daysUntilDue: Math.ceil((dueMs - nowMs) / (24 * 60 * 60 * 1000)),
            actionUrl: `/clients/${clientId}/nis2/incident-reporting`,
            actionLabel: 'Submit 72h Notification',
            frameworks: ['NIS2 Art. 23(4)(b)'],
            createdAt: inc.createdAt || now,
          });
        }
      } else if (!inc.finalReportSentAt) {
        const notifMs = new Date(inc.notificationSubmittedAt).getTime();
        const dueMs = notifMs + 30 * 24 * 60 * 60 * 1000;
        const daysLeft = Math.ceil((dueMs - nowMs) / (24 * 60 * 60 * 1000));
        if (daysLeft <= 5) {
          const overdue = daysLeft < 0;
          items.push({
            id: `nis2-art23-final-${inc.id}`,
            type: 'risk_critical',
            title: overdue
              ? `NIS2 1-Month Final Report OVERDUE: ${inc.title}`
              : `NIS2 1-Month Final Report due in ${Math.max(0, daysLeft)}d: ${inc.title}`,
            description: `Submit the final root-cause and mitigation report under NIS2 Article 23(4)(d).`,
            priority: overdue ? 'critical' : 'high',
            module: 'NIS2 / Cyber',
            entityId: inc.id,
            entityType: 'incident',
            dueDate: new Date(dueMs),
            daysUntilDue: daysLeft,
            actionUrl: `/clients/${clientId}/nis2/incident-reporting`,
            actionLabel: 'Submit Final Report',
            frameworks: ['NIS2 Art. 23(4)(d)'],
            createdAt: inc.createdAt || now,
          });
        }
      }
    }
  } catch (err) {
    console.error('Error fetching NIS2 Article 23 incident clocks:', err);
  }

  // 16. EU Questionnaire Exchange (TPRM) — Submitted reviews, ready CAPA mitigations, overdue findings & upcoming re-reviews
  try {
    const exRes = await db.execute(sql`
      SELECT id, exchange_id, counterparty_name, status, followups_json, next_review_at, created_at
      FROM questionnaire_exchanges
      WHERE client_id = ${clientId} AND direction = 'outbound'
    `);
    const exRows = (exRes as any).rows ?? exRes ?? [];
    for (const ex of exRows) {
      const vendorName = String(ex.counterparty_name || 'Vendor');
      const exchangeNumId = Number(ex.id || 0);
      const exUrl = `/clients/${clientId}/questionnaire-exchange`;
      const created = ex.created_at ? new Date(ex.created_at) : now;

      // (a) Supplier submitted answers awaiting formal Approval Decision
      if (ex.status === 'submitted') {
        items.push({
          id: `tprm-review-${ex.exchange_id}`,
          type: 'vendor_assessment_due',
          title: `Review & approve supplier questionnaire: ${vendorName}`,
          description: `${vendorName} submitted their security questionnaire answers. Review score, log gaps, and record a formal approval decision.`,
          priority: 'high',
          module: 'Third-Party & Vendors',
          entityId: exchangeNumId,
          entityType: 'questionnaireExchange',
          actionUrl: exUrl,
          actionLabel: 'Review Submission',
          frameworks: ['ISO 27001 A.5.19', 'NIS2 Art. 21(2)(d)', 'DORA Art. 28'],
          createdAt: created,
        });
      }

      // (b) & (c) Supplier mitigation replies ready for verification + overdue / due-soon CAPA findings
      let followups: any[] = [];
      try {
        followups = JSON.parse(ex.followups_json || '[]');
      } catch {
        followups = [];
      }
      for (const f of followups) {
        const isClosed = Boolean(f?.resolved || f?.status === 'verified_closed' || f?.status === 'risk_accepted');
        if (isClosed) continue;

        if (f?.status === 'ready_for_review') {
          items.push({
            id: `tprm-capa-verify-${ex.exchange_id}-${f.id || f.questionId}`,
            type: 'vendor_risk_alert',
            title: `Verify supplier mitigation reply: ${vendorName} (${f.questionId || 'Finding'})`,
            description: `${vendorName} submitted a mitigation plan ready for your verification & closure.`,
            priority: 'high',
            module: 'Third-Party & Vendors',
            entityId: exchangeNumId,
            entityType: 'questionnaireExchange',
            dueDate: f.dueDate ? new Date(f.dueDate) : undefined,
            daysUntilDue: f.dueDate ? daysUntil(new Date(f.dueDate)) : undefined,
            actionUrl: exUrl,
            actionLabel: 'Verify Mitigation',
            frameworks: ['ISO 27001 A.5.22', 'NIS2 Art. 21(2)(d)'],
            createdAt: created,
          });
        } else if (f?.dueDate) {
          const due = new Date(f.dueDate);
          if (Number.isFinite(due.getTime())) {
            const d = daysUntil(due);
            if (d <= 7) {
              items.push({
                id: `tprm-capa-due-${ex.exchange_id}-${f.id || f.questionId}`,
                type: 'vendor_risk_alert',
                title: d < 0
                  ? `OVERDUE vendor risk finding: ${vendorName} (${f.questionId || 'CAPA'})`
                  : `Vendor risk finding due in ${d}d: ${vendorName} (${f.questionId || 'CAPA'})`,
                description: `Open ${f.severity || 'High'} finding due ${due.toLocaleDateString()}. Follow up with supplier or record risk acceptance.`,
                priority: d < 0 ? 'critical' : 'high',
                module: 'Third-Party & Vendors',
                entityId: exchangeNumId,
                entityType: 'questionnaireExchange',
                dueDate: due,
                daysUntilDue: d,
                actionUrl: exUrl,
                actionLabel: 'Manage Finding',
                frameworks: ['NIS2 Art. 21(2)(d)', 'DORA Art. 28'],
                createdAt: created,
              });
            }
          }
        }
      }

      // (d) Upcoming or overdue periodic supplier re-review (within 30 days)
      if (ex.status !== 'rejected' && ex.next_review_at) {
        const nextRev = new Date(ex.next_review_at);
        if (Number.isFinite(nextRev.getTime())) {
          const d = daysUntil(nextRev);
          if (d <= 30 || ex.status === 'rereview_due') {
            items.push({
              id: `tprm-rereview-${ex.exchange_id}`,
              type: 'vendor_assessment_due',
              title: d < 0
                ? `Supplier periodic re-review OVERDUE: ${vendorName}`
                : `Supplier periodic re-review due in ${Math.max(0, d)}d: ${vendorName}`,
              description: `Scheduled vendor delta re-review due ${nextRev.toLocaleDateString()}. Trigger Delta Re-Review to keep TPRM evidence current.`,
              priority: d < 0 ? 'high' : 'medium',
              module: 'Third-Party & Vendors',
              entityId: exchangeNumId,
              entityType: 'questionnaireExchange',
              dueDate: nextRev,
              daysUntilDue: d,
              actionUrl: exUrl,
              actionLabel: 'Trigger Delta Re-Review',
              frameworks: ['ISO 27001 A.5.22', 'DORA Art. 28'],
              createdAt: created,
            });
          }
        }
      }
    }
  } catch (err) {
    // Table may not exist yet on fresh installs; non-blocking
    console.error('Error fetching TPRM questionnaire exchange actions:', err);
  }

  // Sort: critical first, then high, medium, low
  const prioritySort: Record<ActionItem['priority'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  items.sort((a, b) => {
    const pa = prioritySort[a.priority];
    const pb = prioritySort[b.priority];
    if (pa !== pb) return pa - pb;
    if (a.daysUntilDue !== undefined && b.daysUntilDue !== undefined) {
      return a.daysUntilDue - b.daysUntilDue;
    }
    return 0;
  });

  return items;
}
