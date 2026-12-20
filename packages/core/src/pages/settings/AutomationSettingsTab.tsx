import { accountDateLocale } from "@/i18n/formatLocale";
import { ui } from "@/i18n/ui";
/**
 * Automation Settings tab — configure the sentinel agent runtime per client
 * and review the bot action inbox (approve / reject proposals).
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Button } from "@complianceos/ui/ui/button";
import { Badge } from "@complianceos/ui/ui/badge";
import { Switch } from "@complianceos/ui/ui/switch";
import { Label } from "@complianceos/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { RadioGroup, RadioGroupItem } from "@complianceos/ui/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Play,
  Plug,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";

const BOT_LABELS: Record<string, string> = {
  get complianceSentinel() { return ui("complianceSentinelEvidenceExpiryControlRegressionsScoreDrops"); },
  get slaHound() { return ui("slaHoundQuestionnairesDsarDeadlinesContractsPolicyReviews"); },
  get riskWatchdog() { return ui("riskWatchdogOverdueTreatmentsAppetiteBreaches"); },
  get vulnerabilitySentinel() { return ui("vulnerabilitySentinelRemediationSlaBreaches"); },
  get policySteward() { return ui("policyStewardStuckReviews"); },
  get bcGuardian() { return ui("bcGuardianPlanTestDatesTrainingExpiry"); },
  get anomalySpotter() { return ui("anomalySpotterActivityPatternSpikesHeuristic"); },
  appsecSbomSentinel: "AppSec & SBOM Sentinel — 24/7 Git repo OSV.dev Critical/High CVE & missing SBOM watch",
  incidentCrisisWatchdog: "Incident & NIS2/DORA Crisis Watchdog — 24h/72h NIS2 & 4h DORA clocks + untriggered BCP alerts",
};

const PRIORITY_VARIANT: Record<string, string> = {
  critical: "bg-red-100 text-red-700 border-red-200",
  high: "bg-amber-100 text-amber-700 border-amber-200",
  medium: "bg-blue-100 text-blue-700 border-blue-200",
  low: "bg-slate-100 text-slate-600 border-slate-200",
};

export function AutomationSettingsTab({ clientId }: { clientId: number }) {
  const utils = trpc.useUtils();
  const { data: config, isLoading } = trpc.autopilot.getConfig.useQuery({ clientId });
  const { data: health, refetch: refetchHealth } = trpc.sentinel.getRuntimeHealth.useQuery(
    { clientId },
    { enabled: !!clientId, refetchInterval: 30_000 }
  );

  const [enabled, setEnabled] = useState(true);
  const [schedule, setSchedule] = useState("daily");
  const [approvalMode, setApprovalMode] = useState<"review" | "auto">("review");
  const [modules, setModules] = useState<Record<string, boolean>>({});
  const [mcpClientPreset, setMcpClientPreset] = useState<"claude" | "cursor" | "windsurf">("claude");

  // Properly hydrate local form state when config loads from server
  useEffect(() => {
    if (!config) return;
    setEnabled(config.enabled ?? true);
    setSchedule(config.schedule ?? "daily");
    setApprovalMode(config.approvalMode === "auto" ? "auto" : "review");
    setModules(typeof config.modules === "object" && config.modules ? { ...(config.modules as Record<string, boolean>) } : {});
  }, [config]);

  const updateConfig = trpc.autopilot.updateConfig.useMutation({
    onSuccess: () => {
      toast.success("24/7 Autonomous Sentinel configuration saved");
      utils.autopilot.getConfig.invalidate({ clientId });
      utils.sentinel.listActions.invalidate({ clientId });
      refetchHealth();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save automation configuration"),
  });

  const runNow = trpc.sentinel.runNow.useMutation({
    onSuccess: (r: any) => {
      toast.success(`Full 9-bot sweep completed: ${r?.findings ?? 0} observation(s) (${r?.executed ?? 0} auto-executed, ${r?.proposed ?? 0} pending review)`);
      utils.sentinel.listActions.invalidate({ clientId });
      refetchHealth();
    },
    onError: (err: any) => toast.error(err?.message || "Sweep failed"),
  });

  const { data: actions, isLoading: actionsLoading } = trpc.sentinel.listActions.useQuery(
    { clientId, status: "pending_review", limit: 50 },
    { enabled: !!clientId }
  );

  const reviewAction = trpc.sentinel.reviewSentinelAction.useMutation({
    onSuccess: () => {
      utils.sentinel.listActions.invalidate({ clientId });
      refetchHealth();
    },
  });

  const handleSave = () => {
    updateConfig.mutate({
      clientId,
      enabled,
      schedule: schedule as any,
      approvalMode: approvalMode as any,
      modules,
    });
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.grcompliance.com";
  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        grcompliance: {
          url: `${origin}${health?.mcp?.v2Endpoint || "/mcp/v2"}`,
          headers: {
            Authorization: "Bearer <YOUR_GRCOMPLIANCE_MCP_TOKEN>",
            "X-Workspace-Id": String(clientId),
          },
        },
      },
    },
    null,
    2
  );

  if (isLoading) return <div className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <div className="space-y-6">
      {/* Agent Command Center Banner */}
      <Card className="bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 border-indigo-800 text-white shadow-md">
        <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600 rounded-xl text-white shadow-lg shadow-indigo-500/30 shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                {ui("agentSentinelCommandCenter")}
                <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px]">
                  {ui("liveOnAgent")}
                </Badge>
              </h4>
              <p className="text-xs text-indigo-200/80 mt-0.5">
                {ui("manageAll7SentinelBotsTriggerLiveSweeps")}
              </p>
            </div>
          </div>
          <Link href="/agents?tab=sentinel">
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap shadow-sm font-semibold">
              {ui("openAgentCenter")} <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
            </Button>
          </Link>
        </CardContent>
      </Card>

      {/* Live 24/7 Autonomous Operations Heartbeat */}
      {health && (
        <Card className="border-slate-300 bg-white shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                24/7 Autonomous Operations Center
                <Badge className={health.runtime.running ? "bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px]" : "bg-rose-100 text-rose-800 border border-rose-200 text-[10px]"}>
                  {health.runtime.running ? "LIVE · 24/7 ACTIVE" : "PAUSED"}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Server uptime: <strong>{Math.floor(health.serverUptimeSeconds / 60)}m</strong> · Heartbeat ticks: <strong>{health.runtime.ticksCompleted}</strong> · Last tick: <strong>{health.runtime.lastTickAt ? new Date(health.runtime.lastTickAt).toLocaleTimeString() : "Booting"}</strong> · Executed (24h): <strong>{health.executedActions24h}</strong>
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => refetchHealth()} className="h-8 text-xs gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Telemetry
            </Button>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {health.schedulers.map((sch: any) => (
                <div key={sch.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{sch.name}</span>
                    <Badge
                      variant="outline"
                      className={sch.active ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]" : "bg-slate-100 text-slate-500 text-[10px]"}
                    >
                      {sch.active ? "Running" : "Stopped"}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-500">{sch.cadence} · {sch.detail}</div>
                </div>
              ))}
            </div>

            {health.recentRuns.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Recent Autonomous Sweeps</div>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden text-xs">
                  {health.recentRuns.slice(0, 5).map((run: any) => (
                    <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className={`h-3.5 w-3.5 ${run.status === "completed" ? "text-emerald-600" : "text-amber-600"}`} />
                        <span className="font-mono text-[11px] text-slate-600">Run #{run.id}</span>
                        <Badge variant="outline" className="text-[10px]">{run.status}</Badge>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {run.startedAt ? new Date(run.startedAt).toLocaleString(accountDateLocale()) : ""}
                        {typeof run.duration === "number" ? ` · ${run.duration}ms` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Runtime configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-indigo-600" />
            {ui("sentinelAgentRuntime")}
          </CardTitle>
          <CardDescription>
            {ui("autonomousBotsThatContinuouslyObserveYourCompliancePosture")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <Label className="font-semibold">{ui("enableSentinelBots")}</Label>
              <p className="text-xs text-muted-foreground">{ui("botsWakeOnTheirScheduleAndScanYour")}</p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{ui("runFrequency")}</Label>
              <Select value={schedule} onValueChange={setSchedule}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="hourly">{ui("hourly")}</SelectItem>
                  <SelectItem value="daily">{ui("daily")}</SelectItem>
                  <SelectItem value="weekly">{ui("weekly")}</SelectItem>
                  <SelectItem value="manual">{ui("manualOnly2")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{ui("actionAutonomy")}</Label>
              <RadioGroup value={approvalMode} onValueChange={setApprovalMode} className="flex gap-4 pt-1">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="review" id="mode-review" />
                  <Label htmlFor="mode-review" className="font-normal">{ui("proposeForReview")}</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="auto" id="mode-auto" />
                  <Label htmlFor="mode-auto" className="font-normal">{ui("autoExecuteNonCritical")}</Label>
                </div>
              </RadioGroup>
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border p-4 bg-muted/20">
            <Label className="font-semibold">{ui("activeBots")} (9 Autonomous Sentinels)</Label>
            <div className="space-y-2">
              {Object.entries(BOT_LABELS).map(([key, label]) => {
                const isBotOn = modules[key] !== false;
                return (
                  <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant={isBotOn ? "default" : "outline"} className="shrink-0 text-[10px]">
                        {isBotOn ? "ON" : "OFF"}
                      </Badge>
                      <span className="text-slate-700">{label}</span>
                    </div>
                    <Switch
                      checked={isBotOn}
                      onCheckedChange={(checked) => setModules((prev) => ({ ...prev, [key]: checked }))}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex gap-3">
            <Button onClick={handleSave} disabled={updateConfig.isPending} className="bg-blue-600 hover:bg-blue-700 text-white">
              {updateConfig.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {ui("saveConfiguration")}
            </Button>
            <Button
              variant="outline"
              onClick={() => runNow.mutate({ clientId })}
              disabled={runNow.isPending}
            >
              {runNow.isPending
                ? <Loader2 className="h-4 w-4 animate-spin mr-2" />
                : <Play className="h-4 w-4 mr-2" />}
              {ui("runAllBotsNow")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 1-Click MCP Connection Hub for External AI Agents */}
      <Card className="border-slate-300 bg-white shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Plug className="h-4 w-4 text-indigo-600" />
              MCP Connections &amp; External AI Agent Access
              <Badge
                variant="outline"
                className={
                  health?.mcp?.v2Enabled
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                    : "bg-amber-50 text-amber-800 border-amber-200 text-[10px]"
                }
              >
                {health?.mcp?.v2Enabled ? "MCP v2 Active (/mcp/v2)" : "MCP v1 Active · Set MCP_V2_ENABLED=true for Streamable HTTP"}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Connect Claude Desktop, Cursor, Windsurf, or autonomous CI/CD agents directly to Workspace #{clientId} via Model Context Protocol.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs gap-1.5"
            onClick={() => {
              navigator.clipboard?.writeText(mcpConfigJson);
              toast.success("Copied MCP client configuration JSON to clipboard");
            }}
          >
            <Copy className="h-3.5 w-3.5" />
            Copy MCP Config JSON
          </Button>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(["claude", "cursor", "windsurf"] as const).map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant={mcpClientPreset === preset ? "default" : "outline"}
                onClick={() => setMcpClientPreset(preset)}
                className={`h-7 text-xs ${mcpClientPreset === preset ? "bg-[#1C4D8D] text-white" : "bg-white"}`}
              >
                {preset === "claude" ? "Claude Desktop" : preset === "cursor" ? "Cursor IDE" : "Windsurf / Custom Agent"}
              </Button>
            ))}
            <span className="text-[11px] text-slate-500 ml-auto font-mono">
              {mcpClientPreset === "claude"
                ? "claude_desktop_config.json"
                : mcpClientPreset === "cursor"
                  ? ".cursor/mcp.json"
                  : "mcp_config.json"}
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3.5 text-xs font-mono text-slate-100 leading-relaxed">
            {mcpConfigJson}
          </pre>
        </CardContent>
      </Card>

      {/* Action inbox */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            {ui("actionInboxAwaitingYourDecision")}
            {actions && <Badge variant="secondary">{actions.length}</Badge>}
          </CardTitle>
          <CardDescription>
            {ui("findingsTheBotsFlaggedApprovingCreatesATracked")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {actionsLoading && <Loader2 className="h-5 w-5 animate-spin" />}
          {!actionsLoading && (!actions || actions.length === 0) && (
            <div className="text-center py-8 text-muted-foreground border border-dashed rounded-lg">
              <Bot className="h-8 w-8 mx-auto mb-2 opacity-40" />
              {ui("noPendingActionsTheSentinelsAreWatchingAnd")}
            </div>
          )}
          {actions?.map((a: any) => {
            const meta = typeof a.metadata === "string" ? JSON.parse(a.metadata || "{}") : a.metadata || {};
            return (
              <div key={a.id} className="rounded-lg border p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className={PRIORITY_VARIANT[a.priority] || PRIORITY_VARIANT.medium}>
                        {a.priority}
                      </Badge>
                      <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(a.createdAt).toLocaleString(accountDateLocale())}
                      </span>
                      {meta.botId && (
                        <Badge variant="outline" className="text-[10px] font-mono">{meta.botId}</Badge>
                      )}
                    </div>
                    <p className="font-semibold text-sm">{a.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{a.aiRationale}</p>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => reviewAction.mutate({ clientId, actionId: a.id, decision: "approved" })}
                    >
                      <Check className="h-3.5 w-3.5 mr-1" /> {ui("approveCreateTask")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => reviewAction.mutate({ clientId, actionId: a.id, decision: "rejected" })}
                    >
                      <X className="h-3.5 w-3.5 mr-1" /> {ui("dismiss")}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
