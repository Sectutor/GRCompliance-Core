import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Textarea } from "@complianceos/ui/ui/textarea";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  MailPlus,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface MitigationThreadPanelProps {
  clientId: number;
  exchangeId: string;
  direction: "outbound" | "inbound";
  followups: any[];
  onUpdated: () => void;
}

function statusBadge(status: string, resolved: boolean) {
  const effective = status || (resolved ? "verified_closed" : "open");
  switch (effective) {
    case "verified_closed":
      return <Badge className="bg-emerald-600 text-white text-[10px]">Verified Mitigated</Badge>;
    case "risk_accepted":
      return <Badge className="bg-indigo-600 text-white text-[10px]">Risk Accepted</Badge>;
    case "ready_for_review":
      return <Badge className="bg-sky-600 text-white text-[10px]">Ready for Buyer Review</Badge>;
    case "in_progress":
      return <Badge className="bg-amber-500 text-white text-[10px]">Mitigation In Progress</Badge>;
    default:
      return <Badge className="bg-red-600 text-white text-[10px]">Open Finding</Badge>;
  }
}

export default function MitigationThreadPanel({
  clientId,
  exchangeId,
  direction,
  followups,
  onUpdated,
}: MitigationThreadPanelProps) {
  const isBuyer = direction === "outbound";
  const [replyByIdx, setReplyByIdx] = useState<Record<number, string>>({});
  const [planByIdx, setPlanByIdx] = useState<Record<number, string>>({});
  const [showLogEmailBox, setShowLogEmailBox] = useState(false);
  const [logSenderEmail, setLogSenderEmail] = useState(followups[0]?.recipientEmail || "");
  const [logEmailText, setLogEmailText] = useState("");

  const logEmailMutation = trpc.questionnaireExchange.logManualVendorEmailReply.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Vendor email reply logged & auto-routed to ${res.routedCount} finding(s): ${res.routedQuestionIds.join(", ")}`
      );
      setLogEmailText("");
      setShowLogEmailBox(false);
      onUpdated();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = trpc.questionnaireExchange.postMitigationUpdate.useMutation({
    onSuccess: (_res, vars) => {
      toast.success("Mitigation thread updated & counterparty notified!");
      setReplyByIdx((prev) => ({ ...prev, [vars.findingIndex]: "" }));
      onUpdated();
    },
    onError: (err) => toast.error(err.message),
  });

  if (!Array.isArray(followups) || followups.length === 0) return null;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-2.5 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 text-amber-600" />
          Risk &amp; Mitigation Thread ({followups.length})
        </div>
        {isBuyer && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-[11px] bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            onClick={() => setShowLogEmailBox((v) => !v)}
          >
            <MailPlus className="h-3.5 w-3.5 mr-1" />
            {showLogEmailBox ? "Close Email Logger" : "Log Vendor Email Reply"}
          </Button>
        )}
      </div>

      {/* Layer 3: Air-Gapped / Self-Hosted Manual Vendor Email Reply Logger */}
      {isBuyer && showLogEmailBox && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-indigo-950">
              Log External Vendor Email Reply (Auto-Strips Quotes &amp; Routes by Question ID)
            </span>
            <button
              type="button"
              onClick={() => setShowLogEmailBox(false)}
              className="text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 text-xs bg-white flex-1 min-w-[200px]"
              placeholder="Vendor sender email (e.g. security@vendor.eu)"
              value={logSenderEmail}
              onChange={(e) => setLogSenderEmail(e.target.value)}
            />
            <label className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-white px-2.5 h-8 text-[11px] font-medium text-indigo-700 cursor-pointer hover:bg-indigo-50">
              <Upload className="h-3.5 w-3.5" />
              Load .eml / .txt
              <input
                type="file"
                accept=".eml,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setLogEmailText(String(reader.result || ""));
                  reader.readAsText(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <Textarea
            rows={4}
            className="text-xs bg-white"
            placeholder="Paste the vendor's email reply here (if they reference Question IDs like MVSP-ctl_1-1-mvsp or NIS2-03, GRCompliance automatically routes each point to the matching finding)…"
            value={logEmailText}
            onChange={(e) => setLogEmailText(e.target.value)}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              className="h-7 text-[11px] bg-indigo-600 hover:bg-indigo-700"
              disabled={!logSenderEmail.trim() || logEmailText.trim().length < 5 || logEmailMutation.isPending}
              onClick={() =>
                logEmailMutation.mutate({
                  clientId,
                  exchangeId,
                  senderEmail: logSenderEmail.trim(),
                  rawEmailText: logEmailText.trim(),
                })
              }
            >
              <Send className="h-3 w-3 mr-1" />
              {logEmailMutation.isPending ? "Routing Reply…" : "Log & Auto-Route to Findings"}
            </Button>
          </div>
        </div>
      )}

      {followups.map((f: any, idx: number) => {
        const effectiveStatus = f.status || (f.resolved ? "verified_closed" : "open");
        const isClosed = effectiveStatus === "verified_closed" || effectiveStatus === "risk_accepted";
        const isOverdue = !isClosed && f.dueDate && String(f.dueDate) < today;
        const messages = Array.isArray(f.messages)
          ? f.messages
          : f.note
            ? [{ id: "init", senderRole: "buyer", senderName: "Buyer", body: f.note, createdAt: f.updatedAt || "" }]
            : [];
        const replyText = replyByIdx[idx] ?? "";
        const planText = planByIdx[idx] ?? f.mitigationPlan ?? "";

        return (
          <div
            key={f.id || `${f.questionId}-${idx}`}
            className={`rounded-lg border p-3 space-y-2.5 text-xs ${
              isClosed
                ? "border-emerald-200 bg-emerald-50/40"
                : isOverdue
                  ? "border-red-300 bg-red-50/40"
                  : "border-amber-200 bg-amber-50/40"
            }`}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-bold text-slate-900">{f.questionId}</span>
                {f.severity && (
                  <Badge
                    variant="outline"
                    className={
                      f.severity === "High"
                        ? "border-red-300 text-red-700 bg-white text-[10px]"
                        : f.severity === "Medium"
                          ? "border-amber-300 text-amber-800 bg-white text-[10px]"
                          : "border-slate-300 text-slate-700 bg-white text-[10px]"
                    }
                  >
                    {f.severity} Risk
                  </Badge>
                )}
                {statusBadge(effectiveStatus, Boolean(f.resolved))}
                {isOverdue && (
                  <Badge className="bg-red-700 text-white text-[10px] gap-1">
                    <AlertTriangle className="h-3 w-3" /> OVERDUE
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isBuyer && f.replyUrl && !isClosed && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px] bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                    onClick={() => {
                      navigator.clipboard.writeText(f.replyUrl);
                      toast.success("Vendor 1-Click Mitigation Reply Link copied!");
                    }}
                  >
                    <Copy className="h-3 w-3 mr-1" /> Copy Vendor Reply Link
                  </Button>
                )}
                <span className="text-[11px] text-slate-600 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Due: <strong>{f.dueDate || "TBD"}</strong>
                </span>
              </div>
            </div>

            {/* Mitigation Plan */}
            {!isBuyer ? (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-slate-700">
                  Supplier Mitigation / Remediation Plan (CAPA)
                </div>
                <Input
                  className="h-8 text-xs bg-white"
                  placeholder="Describe your concrete remediation action or compensating control…"
                  value={planText}
                  onChange={(e) => setPlanByIdx((prev) => ({ ...prev, [idx]: e.target.value }))}
                />
              </div>
            ) : f.mitigationPlan ? (
              <div className="rounded border border-sky-200 bg-white px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                  Supplier Proposed Mitigation Plan
                </div>
                <p className="text-xs text-slate-800 mt-0.5">{f.mitigationPlan}</p>
              </div>
            ) : null}

            {/* Message Timeline */}
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {messages.map((m: any) => (
                <div
                  key={m.id}
                  className={`rounded px-2.5 py-1.5 border ${
                    m.senderRole === "buyer"
                      ? "bg-white border-indigo-200"
                      : "bg-emerald-50/70 border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-700">
                      {m.senderRole === "buyer" ? "Buyer" : "Supplier"} · {m.senderName}
                    </span>
                    {m.createdAt && <span>{new Date(m.createdAt).toLocaleString()}</span>}
                  </div>
                  <p className="text-xs text-slate-800 mt-0.5">{m.body}</p>
                </div>
              ))}
            </div>

            {/* Reply & Actions */}
            <div className="space-y-2 pt-1">
              <Textarea
                rows={2}
                className="text-xs bg-white"
                placeholder={
                  isBuyer
                    ? "Post a comment, request evidence, or add closure/risk-acceptance notes…"
                    : "Reply to the buyer with progress, evidence reference, or completion notes…"
                }
                value={replyText}
                onChange={(e) => setReplyByIdx((prev) => ({ ...prev, [idx]: e.target.value }))}
              />

              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] bg-white"
                  disabled={(!replyText.trim() && isBuyer) || updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      clientId,
                      exchangeId,
                      direction,
                      findingIndex: idx,
                      message: replyText.trim() || undefined,
                      mitigationPlan: !isBuyer ? planText.trim() : undefined,
                      status: !isBuyer ? "in_progress" : undefined,
                    })
                  }
                >
                  <Send className="h-3 w-3 mr-1" />
                  {isBuyer ? "Post Reply" : "Save In Progress"}
                </Button>

                {!isBuyer && !isClosed && (
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-sky-600 hover:bg-sky-700"
                    disabled={updateMutation.isPending || (!planText.trim() && !replyText.trim())}
                    onClick={() =>
                      updateMutation.mutate({
                        clientId,
                        exchangeId,
                        direction,
                        findingIndex: idx,
                        message: replyText.trim() || "Remediation completed — ready for buyer verification.",
                        mitigationPlan: planText.trim(),
                        status: "ready_for_review",
                      })
                    }
                  >
                    <ShieldCheck className="h-3 w-3 mr-1" /> Mark Mitigated · Ready for Review
                  </Button>
                )}

                {isBuyer && !isClosed && (
                  <>
                    <Button
                      size="sm"
                      className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          clientId,
                          exchangeId,
                          direction,
                          findingIndex: idx,
                          message: replyText.trim() || "Mitigation verified and closed.",
                          status: "verified_closed",
                        })
                      }
                    >
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Verify &amp; Close (Mitigated)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] border-indigo-300 text-indigo-700 bg-white"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          clientId,
                          exchangeId,
                          direction,
                          findingIndex: idx,
                          message: replyText.trim() || "Compensating control reviewed; residual risk formally accepted.",
                          closureReason: replyText.trim() || "Compensating control accepted by buyer.",
                          status: "risk_accepted",
                        })
                      }
                    >
                      Accept Risk
                    </Button>
                  </>
                )}

                {isBuyer && isClosed && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] bg-white"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        clientId,
                        exchangeId,
                        direction,
                        findingIndex: idx,
                        message: replyText.trim() || "Re-opened for further verification.",
                        status: "open",
                      })
                    }
                  >
                    <RefreshCw className="h-3 w-3 mr-1" /> Re-Open Finding
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
