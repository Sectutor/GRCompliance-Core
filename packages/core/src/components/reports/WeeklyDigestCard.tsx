import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Calendar, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";

export function WeeklyDigestCard({ clientId }: { clientId: number }) {
  const { data, refetch, isLoading } = trpc.executiveDigest.getConfigAndPreview.useQuery(
    { clientId },
    { enabled: clientId > 0 }
  );

  const [enabled, setEnabled] = useState(false);
  const [dayOfWeek, setDayOfWeek] = useState<"monday" | "tuesday" | "wednesday" | "thursday" | "friday">("monday");
  const [sendHourUtc, setSendHourUtc] = useState("8");
  const [recipientsText, setRecipientsText] = useState("");

  useEffect(() => {
    if (!data?.config) return;
    setEnabled(data.config.enabled);
    setDayOfWeek((data.config.dayOfWeek as any) || "monday");
    setSendHourUtc(String(data.config.sendHourUtc ?? 8));
    setRecipientsText((data.config.recipients || []).join(", "));
  }, [data?.config]);

  const saveConfig = trpc.executiveDigest.saveConfig.useMutation({
    onSuccess: () => {
      toast.success("Saved Weekly CISO / Board Digest schedule");
      refetch();
    },
    onError: (err) => toast.error(err.message || "Failed to save digest schedule"),
  });

  const sendNow = trpc.executiveDigest.sendNow.useMutation({
    onSuccess: (res) => {
      toast.success(`Executive digest dispatched to ${res.recipients.join(", ")}`);
      refetch();
    },
    onError: (err) => toast.error(err.message || "Failed to send digest"),
  });

  if (isLoading) return null;

  return (
    <Card className="border-t-[3px] border-t-[#1C4D8D]" data-testid="weekly-digest-card">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#1C4D8D]" />
            Scheduled Weekly CISO &amp; Board Digest
          </CardTitle>
          <CardDescription className="text-xs">
            Automatically email a crisp executive posture briefing (Control Readiness, Automated Monitors, MDM Devices, and Open PBCs) every week.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {enabled ? (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs gap-1">
              <CheckCircle2 className="h-3 w-3" /> Active ({dayOfWeek})
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs">Paused</Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs gap-1.5"
            disabled={sendNow.isPending}
            onClick={() =>
              sendNow.mutate({
                clientId,
                recipients: recipientsText.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          >
            {sendNow.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send Digest Now
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="flex items-center gap-2 pb-2">
            <input
              id="digest-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#1C4D8D]"
            />
            <Label htmlFor="digest-enabled" className="text-xs font-semibold cursor-pointer">
              Enable Weekly Email
            </Label>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold flex items-center gap-1">
              <Calendar className="h-3 w-3" /> Day of Week
            </Label>
            <Select value={dayOfWeek} onValueChange={(v: any) => setDayOfWeek(v)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monday">Monday</SelectItem>
                <SelectItem value="tuesday">Tuesday</SelectItem>
                <SelectItem value="wednesday">Wednesday</SelectItem>
                <SelectItem value="thursday">Thursday</SelectItem>
                <SelectItem value="friday">Friday</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Send Hour (UTC)</Label>
            <Select value={sendHourUtc} onValueChange={setSendHourUtc}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">07:00 UTC</SelectItem>
                <SelectItem value="8">08:00 UTC (Recommended)</SelectItem>
                <SelectItem value="9">09:00 UTC</SelectItem>
                <SelectItem value="13">13:00 UTC</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            className="bg-[#1C4D8D] hover:bg-[#163d70] text-white h-9"
            disabled={saveConfig.isPending}
            onClick={() =>
              saveConfig.mutate({
                clientId,
                enabled,
                dayOfWeek,
                sendHourUtc: Number(sendHourUtc),
                recipients: recipientsText.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          >
            {saveConfig.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
            Save Schedule
          </Button>
        </div>

        <div className="space-y-1">
          <Label className="text-xs font-semibold">Executive / Board Recipients (comma-separated)</Label>
          <Input
            value={recipientsText}
            onChange={(e) => setRecipientsText(e.target.value)}
            placeholder="ciso@company.com, board-audit@company.com, ceo@company.com"
            className="h-9 text-xs"
          />
        </div>

        {data?.preview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">Control Readiness</p>
              <p className="font-bold text-slate-900">{data.preview.metrics.controlReadinessPct}% ({data.preview.metrics.implementedControls}/{data.preview.metrics.totalControls})</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Automated Monitors</p>
              <p className="font-bold text-slate-900">{data.preview.metrics.monitorsPassing} pass · {data.preview.metrics.monitorsFailing} fail</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">MDM Endpoints</p>
              <p className="font-bold text-slate-900">{data.preview.metrics.mdmCompliant} ok · {data.preview.metrics.mdmFailing} fail</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Open Audit PBCs</p>
              <p className="font-bold text-slate-900">{data.preview.metrics.openPbcs} open</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
