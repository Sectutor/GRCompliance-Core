import React, { useState } from "react";
import { Building2, Shield, Users, ArrowUpRight, CheckCircle2, AlertTriangle, Layers, Plus, Palette } from "lucide-react";
import { Button } from "@complianceos/ui/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@complianceos/ui/ui/tabs";
import { trpc } from "@/lib/trpc";
import PartnerBrandingStudio from "@/components/mssp/PartnerBrandingStudio";

import { ui } from "@/i18n/ui";
export default function MsspPartnerPortal() {
  const [activeTab, setActiveTab] = useState<"portfolio" | "branding">("portfolio");
  const { data: rollup, isLoading } = trpc.mssp.getPortfolioRollup.useQuery(
    { partnerId: 1 },
    { refetchOnWindowFocus: false }
  );

  if (isLoading) {
    return (
      <div className="p-8 space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded w-1/4" />
        <div className="grid grid-cols-4 gap-4">
          <div className="h-28 bg-muted rounded-xl" />
          <div className="h-28 bg-muted rounded-xl" />
          <div className="h-28 bg-muted rounded-xl" />
          <div className="h-28 bg-muted rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-full text-foreground">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <Building2 className="w-3.5 h-3.5" /> {ui("msspPartnerMultiTenantGovernancePortal")}
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
            {ui("clientPortfolioGovernance")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ui("aggregatedComplianceHealthScoresRiskRollupsAndCentralized")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={activeTab === "branding" ? "default" : "outline"}
            onClick={() => setActiveTab(activeTab === "branding" ? "portfolio" : "branding")}
          >
            <Palette className="w-4 h-4 mr-1.5" />
            White-Label Branding
          </Button>
          <Button variant="default">
            <Plus className="w-4 h-4" /> {ui("addClientSubOrganization")}
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "portfolio" | "branding")} className="space-y-6">
        <TabsList>
          <TabsTrigger value="portfolio" className="gap-1.5">
            <Building2 className="w-4 h-4" />
            Portfolio Governance
          </TabsTrigger>
          <TabsTrigger value="branding" className="gap-1.5">
            <Palette className="w-4 h-4" />
            White-Label Branding Studio
          </TabsTrigger>
        </TabsList>

        <TabsContent value="portfolio" className="space-y-6 mt-0">

      {/* Portfolio Top Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">{ui("managedClients")}</span>
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-3xl font-bold text-foreground">{rollup?.totalClients || 0}</div>
          <div className="text-xs text-muted-foreground">{ui("activeSubOrganizations")}</div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">{ui("averagePassRate")}</span>
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-emerald-400">{rollup?.averagePassRate || 100}%</div>
          <div className="text-xs text-muted-foreground">{ui("portfolioComplianceAverage")}</div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">{ui("controlsAssessed")}</span>
            <Layers className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-3xl font-bold text-sky-400">{rollup?.totalControlsAssessed || 0}</div>
          <div className="text-xs text-muted-foreground">{ui("totalActiveControlAssessments")}</div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-border shadow-sm space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wider">{ui("activeStatus")}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400">{ui("allSystemsHealthy")}</div>
          <div className="text-xs text-muted-foreground">{ui("realTimeContinuousAuditEngine")}</div>
        </div>
      </div>

      {/* Managed Client Table */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400" /> {ui("managedClientAccounts")}
          </h2>
          <span className="text-xs text-muted-foreground">{ui("common:pagination.showing")} {rollup?.clientSummaries?.length || 0} {ui("navigation:clients")}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-foreground">
            <thead className="bg-muted/60 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="py-3 px-4">{ui("clientName")}</th>
                <th className="py-3 px-4">{ui("passRate")}</th>
                <th className="py-3 px-4">{ui("implementedControls")}</th>
                <th className="py-3 px-4">{ui("openRisks")}</th>
                <th className="py-3 px-4 text-right">{ui("common:common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rollup?.clientSummaries?.map((client) => (
                <tr key={client.clientId} className="hover:bg-muted/50 transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-foreground flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold">
                      {client.clientName.substring(0, 2).toUpperCase()}
                    </div>
                    {client.clientName}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" /> {client.passRate}%
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-foreground">
                    {client.implementedControls} / {client.totalControls}
                  </td>
                  <td className="py-3.5 px-4">
                    {client.openRisksCount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 text-xs font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" /> {client.openRisksCount} {ui("open")}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">{ui("n0OpenRisks")}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <a
                      href={`/clients/${client.clientId}/dashboard`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                    >
                      {ui("openDashboard")} <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </TabsContent>

        <TabsContent value="branding" className="mt-0">
          <PartnerBrandingStudio partnerId={1} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
