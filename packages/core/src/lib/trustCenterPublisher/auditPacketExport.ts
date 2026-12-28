/**
 * Generates an auditor-ready HTML Evidence Packet (printable to PDF) and JSON
 * record for a completed or active Vendor Questionnaire Exchange.
 */

function esc(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildVendorAuditPacketHtml(ex: any, workspaceName = "GRCompliance Workspace"): string {
  const answers = Array.isArray(ex.answers) ? ex.answers : [];
  const questions = Array.isArray(ex.questions) ? ex.questions : [];
  const qMap = new Map<string, any>(questions.map((q: any) => [q.id, q]));
  const followups = Array.isArray(ex.followups) ? ex.followups : [];

  const yesCnt = answers.filter((a: any) => a.answer === "Yes").length;
  const partialCnt = answers.filter((a: any) => a.answer === "Partial").length;
  const noCnt = answers.filter((a: any) => a.answer === "No").length;
  const scored = yesCnt + partialCnt + noCnt;
  const scorePct = scored > 0 ? Math.round(((yesCnt + partialCnt * 0.5) / scored) * 100) : 0;
  const riskBand = scorePct >= 80 ? "Low Risk" : scorePct >= 50 ? "Medium Risk" : "High Risk";

  const certs: string[] = [];
  if (ex.evidenceProof?.iso27001Verified) certs.push("ISO/IEC 27001 + SoA");
  if (ex.evidenceProof?.soc2Verified) certs.push("SOC 2 Type II");
  if (ex.evidenceProof?.penTestVerified) certs.push("Independent Pen-Test");

  const answerRows = answers
    .map((a: any) => {
      const qObj = qMap.get(a.questionId);
      return `<tr>
        <td style="font-family:monospace;font-weight:600;">${esc(a.questionId)}</td>
        <td><strong>${esc(qObj?.domain || "")}</strong><br/><span style="color:#475569;">${esc(qObj?.question || "")}</span></td>
        <td style="font-weight:700;">${esc(a.answer)}</td>
        <td>${esc(a.substantiation)}<br/><span style="font-size:11px;color:#059669;">${esc(a.evidenceSource)}</span></td>
      </tr>`;
    })
    .join("");

  const threadBlocks = followups
    .map((f: any) => {
      const msgs = (Array.isArray(f.messages) ? f.messages : [])
        .map(
          (m: any) =>
            `<div style="margin-top:6px;padding:8px;border:1px solid #e2e8f0;border-radius:6px;background:#fff;">
              <div style="font-size:11px;color:#64748b;"><strong>${esc(m.senderRole?.toUpperCase())}</strong> · ${esc(m.senderName)} · ${esc(m.createdAt)}</div>
              <div style="margin-top:3px;">${esc(m.body)}</div>
            </div>`
        )
        .join("");
      return `<div style="margin-bottom:12px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">
        <div><strong>${esc(f.questionId)}</strong> · Severity: <strong>${esc(f.severity || "High")}</strong> · Status: <strong>${esc(f.status || (f.resolved ? "verified_closed" : "open"))}</strong> · Due: ${esc(f.dueDate || "TBD")}</div>
        ${f.mitigationPlan ? `<div style="margin-top:6px;"><strong>Mitigation Plan:</strong> ${esc(f.mitigationPlan)}</div>` : ""}
        ${msgs}
      </div>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Vendor Security Audit Packet — ${esc(ex.counterpartyName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; max-width: 980px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    h2 { margin-top: 28px; font-size: 16px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; font-size: 13px; margin-top: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>Vendor Security Assessment Audit Packet</h1>
  <div style="font-size:13px;color:#475569;">Prepared by ${esc(workspaceName)} · Generated ${new Date().toISOString()}</div>

  <div class="meta">
    <div><strong>Supplier:</strong> ${esc(ex.counterpartyName)} (${esc(ex.counterpartyEmail)})</div>
    <div><strong>Exchange ID:</strong> <code>${esc(ex.exchangeId)}</code></div>
    <div><strong>Compliance Score:</strong> ${scorePct}% (${esc(riskBand)}) · Yes: ${yesCnt}, Partial: ${partialCnt}, No: ${noCnt}</div>
    <div><strong>Verification Mode:</strong> ${esc(ex.submissionMode)} · Key: <code>${esc(ex.counterpartyKid || "N/A")}</code></div>
    <div><strong>Approval Decision:</strong> <strong>${esc(ex.approvalDecision || ex.status)}</strong>${ex.approvedBy ? ` by ${esc(ex.approvedBy)}` : ""}</div>
    <div><strong>Next Scheduled Review:</strong> ${ex.nextReviewAt ? esc(new Date(ex.nextReviewAt).toLocaleDateString()) : `Every ${esc(ex.reviewCycleDays)} days`}</div>
    <div><strong>Inherent Risk Triage:</strong> ${ex.triage?.tier ? `${esc(ex.triage.tier)} (Score ${esc(ex.triage.score)}/14)` : "Not recorded"}</div>
    <div><strong>Independent Evidence Verified:</strong> ${certs.length > 0 ? esc(certs.join(", ")) : "None recorded"}</div>
    ${ex.approvalNotes ? `<div style="grid-column:span 2;"><strong>Decision Rationale:</strong> ${esc(ex.approvalNotes)}</div>` : ""}
  </div>

  <h2>1. Substantiated Questionnaire Responses (${answers.length})</h2>
  <table>
    <thead><tr><th style="width:90px;">ID</th><th>Domain &amp; Question</th><th style="width:70px;">Answer</th><th>Substantiation &amp; Source</th></tr></thead>
    <tbody>${answerRows || "<tr><td colspan='4'>No responses recorded yet.</td></tr>"}</tbody>
  </table>

  <h2>2. Risk &amp; Mitigation Audit Trail (${followups.length})</h2>
  ${threadBlocks || "<p style='font-size:13px;color:#64748b;'>No risk findings or CAPA follow-ups opened.</p>"}

  <div class="footer">
    Exported from GRCompliance Zero-Trust Questionnaire Exchange · Exchange ID ${esc(ex.exchangeId)}
  </div>
</body>
</html>`;
}

export function downloadVendorAuditPacket(ex: any) {
  const html = buildVendorAuditPacketHtml(ex);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = String(ex.counterpartyName || "vendor").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `vendor-audit-packet-${slug}-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
