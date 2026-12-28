import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@complianceos/ui/ui/dialog";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Badge } from "@complianceos/ui/ui/badge";
import { Bell, CheckCircle2, MessageSquare, Plus, Send, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";

const MOAT_WEBHOOK_EVENTS = [
  { id: "vendor.questionnaire.submitted", label: "Vendor Questionnaire Submitted" },
  { id: "vendor.followup.replied", label: "Vendor Email / Portal Reply Received" },
  { id: "vendor.decision.recorded", label: "Assessment Approved / Conditional / Rejected" },
  { id: "passport.drift.detected", label: "Live Trust Passport Drift / Schrems II Alert" },
  { id: "sovereign.proof.failed", label: "Zero-Key Sovereign Collector Failure" },
];

type ChannelPreset = "teams" | "slack" | "generic";

function detectChannelLabel(url: string): { label: string; color: string } {
  const lower = url.toLowerCase();
  if (lower.includes("office.com") || lower.includes("logic.azure.com") || lower.includes("powerplatform.com")) {
    return { label: "Microsoft Teams (Adaptive Card)", color: "bg-indigo-100 text-indigo-800 border-indigo-200" };
  }
  if (lower.includes("hooks.slack.com") || lower.includes("hooks.slack-gov.com")) {
    return { label: "Slack (Block Kit)", color: "bg-emerald-100 text-emerald-800 border-emerald-200" };
  }
  return { label: "Signed JSON Webhook", color: "bg-slate-100 text-slate-700 border-slate-200" };
}

export default function TeamsSlackWebhookDialog({
  clientId,
  open,
  onOpenChange,
}: {
  clientId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [preset, setPreset] = useState<ChannelPreset>("teams");
  const [name, setName] = useState("Microsoft Teams — Security & TPRM");
  const [targetUrl, setTargetUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>(MOAT_WEBHOOK_EVENTS.map((e) => e.id));

  const subsQuery = trpc.webhooks.listSubscriptions.useQuery(
    { clientId },
    { enabled: open && Number.isFinite(clientId) && clientId > 0 }
  );

  const subscribeMutation = trpc.webhooks.subscribe.useMutation({
    onSuccess: () => {
      toast.success("Channel connected! Live Teams/Slack alerts are now active.");
      setTargetUrl("");
      subsQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = trpc.webhooks.deleteSubscription.useMutation({
    onSuccess: () => {
      toast.success("Channel disconnected");
      subsQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  const testMutation = trpc.webhooks.triggerTestEvent.useMutation({
    onSuccess: (res) => {
      if (res.successCount > 0) {
        toast.success(`Test card delivered to ${res.successCount} channel(s)!`);
      } else {
        toast.warning(`Dispatched to ${res.dispatchedCount} channel(s) (${res.failureCount} failed — verify webhook URL).`);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const applyPreset = (p: ChannelPreset) => {
    setPreset(p);
    if (p === "teams") setName("Microsoft Teams — Security & TPRM");
    else if (p === "slack") setName("Slack — #security-tprm");
    else setName("Jira / ServiceNow / n8n Webhook");
  };

  const toggleEvent = (evId: string) => {
    setSelectedEvents((prev) => (prev.includes(evId) ? prev.filter((x) => x !== evId) : [...prev, evId]));
  };

  const placeholderUrl =
    preset === "teams"
      ? "https://prod-xx.westeurope.logic.azure.com:443/workflows/... (Teams Workflow Webhook URL)"
      : preset === "slack"
        ? "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXX"
        : "https://your-n8n-or-jira-automation.company.eu/webhook/grcompliance";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-indigo-600" />
            Connect Microsoft Teams, Slack &amp; External Webhooks
          </DialogTitle>
          <DialogDescription className="text-xs">
            Push real-time Adaptive Cards to Microsoft Teams, Block Kit alerts to Slack, or signed HMAC-SHA256 JSON
            events to Jira, ServiceNow, and n8n — with zero broad OAuth permissions required.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Channel Selector Pills */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "teams", label: "Microsoft Teams", sub: "Adaptive Cards v1.4" },
                { id: "slack", label: "Slack", sub: "Block Kit" },
                { id: "generic", label: "Jira / ServiceNow / n8n", sub: "Signed HMAC JSON" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyPreset(opt.id)}
                className={`rounded-lg border p-2.5 text-left transition ${
                  preset === opt.id
                    ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{opt.label}</div>
                <div className="text-[10px] text-slate-500">{opt.sub}</div>
              </button>
            ))}
          </div>

          {/* Add Channel Form */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <Label className="text-xs">Channel Name</Label>
                <Input
                  className="h-9 text-xs bg-white mt-1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Webhook URL</Label>
                <Input
                  className="h-9 text-xs bg-white mt-1 font-mono"
                  placeholder={placeholderUrl}
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Events to Push Live</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {MOAT_WEBHOOK_EVENTS.map((ev) => (
                  <label
                    key={ev.id}
                    className="inline-flex items-center gap-2 rounded-md border bg-white px-2.5 py-1.5 text-xs cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedEvents.includes(ev.id)}
                      onChange={() => toggleEvent(ev.id)}
                    />
                    <span className="truncate">{ev.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-700 text-xs"
                disabled={!name.trim() || !targetUrl.trim() || selectedEvents.length === 0 || subscribeMutation.isPending}
                onClick={() =>
                  subscribeMutation.mutate({
                    clientId,
                    name: name.trim(),
                    targetUrl: targetUrl.trim(),
                    events: selectedEvents,
                  })
                }
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                {subscribeMutation.isPending ? "Connecting…" : "Connect Channel"}
              </Button>
            </div>
          </div>

          {/* Connected Channels List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Webhook className="h-3.5 w-3.5 text-indigo-600" />
                Connected Channels ({subsQuery.data?.length ?? 0})
              </span>
              {(subsQuery.data?.length ?? 0) > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={testMutation.isPending}
                  onClick={() => testMutation.mutate({ clientId, event: "test.ping" })}
                >
                  <Send className="h-3 w-3 mr-1" />
                  {testMutation.isPending ? "Sending Test…" : "Send Test Card to All"}
                </Button>
              )}
            </div>

            {!subsQuery.data?.length ? (
              <div className="rounded-lg border border-dashed py-6 text-center text-xs text-slate-500">
                No Teams, Slack, or Webhook channels connected yet. Paste a Workflow/Webhook URL above to start
                receiving real-time cards.
              </div>
            ) : (
              <div className="space-y-2">
                {subsQuery.data.map((sub: any) => {
                  const badge = detectChannelLabel(sub.targetUrl);
                  return (
                    <div
                      key={sub.id}
                      className="rounded-lg border bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="font-semibold text-slate-900">{sub.name}</span>
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.color}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 truncate">{sub.targetUrl}</div>
                        <div className="text-[10px] text-slate-500">
                          Subscribed to {sub.events.length} event(s)
                        </div>
                      </div>
                      <button
                        type="button"
                        title="Disconnect channel"
                        onClick={() => deleteMutation.mutate({ clientId, id: sub.id })}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
