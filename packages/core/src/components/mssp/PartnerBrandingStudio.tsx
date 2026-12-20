import React, { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Switch } from "@complianceos/ui/ui/switch";
import { Slider } from "@complianceos/ui/ui/slider";
import { Badge } from "@complianceos/ui/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { BRAND_PRESETS, CURATED_FONTS, getContrastColor, useBranding } from "@/config/branding";
import {
  Palette,
  Globe,
  Mail,
  FileText,
  Sparkles,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Upload,
  Layers,
  ShieldCheck,
  Eye,
  WifiOff,
  X,
} from "lucide-react";

interface PartnerBrandingStudioProps {
  partnerId?: number;
}

export default function PartnerBrandingStudio({ partnerId = 1 }: PartnerBrandingStudioProps) {
  const { updateBranding } = useBranding();
  const utils = trpc.useUtils();

  const { data: partnerBranding, isLoading } = trpc.mssp.getPartnerBranding.useQuery(
    { partnerId },
    { refetchOnWindowFocus: false }
  );

  const [form, setForm] = useState({
    name: "GRCompliance",
    appName: "GRCompliance",
    portalTitle: "GRCompliance Portal",
    whiteLabelDomain: "",
    logoUrl: "",
    logoDarkUrl: "",
    faviconUrl: "",
    primaryColor: "#3B82F6",
    logoSize: 100,
    sidebarBg: "#020617",
    headingFont: "Outfit",
    bodyFont: "Inter",
    baseFontSize: 16,
    disableExternalFonts: false,
    hidePoweredBy: false,
    poweredByText: "",
    loginWelcomeTitle: "",
    loginWelcomeSubtitle: "",
    supportEmail: "",
    supportUrl: "",
    privacyUrl: "",
    termsUrl: "",
    emailSenderName: "",
    emailSenderAddress: "",
    reportFooterText: "",
    isInstanceDefault: true,
  });

  const [dnsResult, setDnsResult] = useState<{
    domain: string;
    reachable: boolean;
    cnameRecords: string[];
    aRecords: string[];
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!partnerBranding) return;
    setForm({
      name: partnerBranding.name || "MSP Partner",
      appName: partnerBranding.appName || partnerBranding.name || "GRCompliance",
      portalTitle: partnerBranding.portalTitle || "GRCompliance Portal",
      whiteLabelDomain: partnerBranding.whiteLabelDomain || "",
      logoUrl: partnerBranding.logoUrl || "",
      logoDarkUrl: partnerBranding.logoDarkUrl || "",
      faviconUrl: partnerBranding.faviconUrl || "",
      primaryColor: partnerBranding.primaryColor || "#3B82F6",
      logoSize: partnerBranding.logoSize || 100,
      sidebarBg: partnerBranding.sidebarBg || "#020617",
      headingFont: partnerBranding.headingFont || "Outfit",
      bodyFont: partnerBranding.bodyFont || "Inter",
      baseFontSize: partnerBranding.baseFontSize || 16,
      disableExternalFonts: Boolean(partnerBranding.disableExternalFonts),
      hidePoweredBy: Boolean(partnerBranding.hidePoweredBy),
      poweredByText: partnerBranding.poweredByText || "",
      loginWelcomeTitle: partnerBranding.loginWelcomeTitle || "",
      loginWelcomeSubtitle: partnerBranding.loginWelcomeSubtitle || "",
      supportEmail: partnerBranding.supportEmail || "",
      supportUrl: partnerBranding.supportUrl || "",
      privacyUrl: partnerBranding.privacyUrl || "",
      termsUrl: partnerBranding.termsUrl || "",
      emailSenderName: partnerBranding.emailSenderName || "",
      emailSenderAddress: partnerBranding.emailSenderAddress || "",
      reportFooterText: partnerBranding.reportFooterText || "",
      isInstanceDefault: Boolean(partnerBranding.isInstanceDefault),
    });
  }, [partnerBranding]);

  const saveMutation = trpc.mssp.updatePartnerBranding.useMutation({
    onSuccess: (res) => {
      utils.mssp.getPartnerBranding.invalidate({ partnerId });
      // Immediately reflect saved partner branding in current session
      updateBranding(
        {
          appName: res.branding.appName,
          portalTitle: res.branding.portalTitle,
          logoUrl: res.branding.logoUrl,
          logoDarkUrl: res.branding.logoDarkUrl,
          faviconUrl: res.branding.faviconUrl,
          primaryColor: res.branding.primaryColor,
          logoSize: res.branding.logoSize,
          sidebarBg: res.branding.sidebarBg,
          headingFont: res.branding.headingFont,
          bodyFont: res.branding.bodyFont,
          baseFontSize: res.branding.baseFontSize,
          disableExternalFonts: res.branding.disableExternalFonts,
          hidePoweredBy: res.branding.hidePoweredBy,
          poweredByText: res.branding.poweredByText,
          loginWelcomeTitle: res.branding.loginWelcomeTitle,
          loginWelcomeSubtitle: res.branding.loginWelcomeSubtitle,
          supportEmail: res.branding.supportEmail,
          supportUrl: res.branding.supportUrl,
          privacyUrl: res.branding.privacyUrl,
          termsUrl: res.branding.termsUrl,
        },
        { persist: false }
      );
      toast.success("MSP white-label branding saved and applied.");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save partner branding.");
    },
  });

  const applyAllMutation = trpc.mssp.applyBrandingToClients.useMutation({
    onSuccess: (res) => {
      toast.success(`Partner branding cascaded to ${res.updatedCount} managed client workspace(s).`);
    },
    onError: (err) => {
      toast.error(err.message || "Failed to cascade branding to clients.");
    },
  });

  const verifyDnsMutation = trpc.mssp.verifyCustomDomain.useMutation({
    onSuccess: (res) => {
      setDnsResult(res);
      if (res.reachable) {
        toast.success(`DNS verified for ${res.domain}`);
      } else {
        toast.warning(res.error || "DNS records not found yet.");
      }
    },
    onError: (err) => {
      toast.error(err.message || "DNS check failed.");
    },
  });

  const handleFileToDataUrl = (
    field: "logoUrl" | "logoDarkUrl" | "faviconUrl",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) {
      toast.error("Image must be under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    saveMutation.mutate({
      partnerId,
      name: form.name,
      appName: form.appName || form.name,
      portalTitle: form.portalTitle || `${form.appName || form.name} Portal`,
      whiteLabelDomain: form.whiteLabelDomain || null,
      logoUrl: form.logoUrl || null,
      logoDarkUrl: form.logoDarkUrl || null,
      faviconUrl: form.faviconUrl || null,
      primaryColor: form.primaryColor,
      logoSize: form.logoSize,
      sidebarBg: form.sidebarBg,
      headingFont: form.headingFont,
      bodyFont: form.bodyFont,
      baseFontSize: form.baseFontSize,
      disableExternalFonts: form.disableExternalFonts,
      hidePoweredBy: form.hidePoweredBy,
      poweredByText: form.poweredByText || null,
      loginWelcomeTitle: form.loginWelcomeTitle || null,
      loginWelcomeSubtitle: form.loginWelcomeSubtitle || null,
      supportEmail: form.supportEmail || null,
      supportUrl: form.supportUrl || null,
      privacyUrl: form.privacyUrl || null,
      termsUrl: form.termsUrl || null,
      emailSenderName: form.emailSenderName || null,
      emailSenderAddress: form.emailSenderAddress || null,
      reportFooterText: form.reportFooterText || null,
      isInstanceDefault: form.isInstanceDefault,
    });
  };

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading Partner Branding Studio...
      </div>
    );
  }

  const sidebarContrast = getContrastColor(form.sidebarBg);

  return (
    <div className="space-y-6">
      {/* Sticky Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-card border border-border shadow-sm">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Palette className="h-5 w-5 text-indigo-500" />
            MSP White-Label Branding Studio
          </h2>
          <p className="text-xs text-muted-foreground">
            Configure once for your entire self-hosted install or custom domain, then cascade to all managed clients.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => applyAllMutation.mutate({ partnerId })}
            disabled={applyAllMutation.isPending || saveMutation.isPending}
          >
            {applyAllMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Layers className="h-4 w-4 mr-2" />
            )}
            Apply to All Managed Clients
          </Button>
          <Button onClick={handleSave} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Partner Branding
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 Columns: Controls */}
        <div className="xl:col-span-2 space-y-6">
          {/* 1. Identity & Logos */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Brand Identity & Logos
              </CardTitle>
              <CardDescription>
                Light logo is used on login screens, emails, and PDF reports. Dark logo is used on dark sidebars.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>MSP / Platform Brand Name</Label>
                  <Input
                    value={form.appName}
                    onChange={(e) => setForm({ ...form, appName: e.target.value, name: e.target.value })}
                    placeholder="Acme Cyber Advisory"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Browser Tab / Portal Title</Label>
                  <Input
                    value={form.portalTitle}
                    onChange={(e) => setForm({ ...form, portalTitle: e.target.value })}
                    placeholder="Acme Cyber Compliance Portal"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  [
                    { key: "logoUrl", label: "Primary / Light Logo", hint: "Login, emails & PDFs" },
                    { key: "logoDarkUrl", label: "Dark-Bg Sidebar Logo", hint: "Optional white/light variant" },
                    { key: "faviconUrl", label: "Browser Favicon", hint: "32×32 PNG, SVG, or ICO" },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="space-y-2 p-3 rounded-lg border border-border bg-muted/20">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">{item.label}</Label>
                      {form[item.key] && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, [item.key]: "" })}
                          className="text-muted-foreground hover:text-foreground"
                          title="Clear"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div
                      className={`h-14 rounded-md border flex items-center justify-center overflow-hidden ${
                        item.key === "logoDarkUrl" ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                      }`}
                    >
                      {form[item.key] ? (
                        <img src={form[item.key]} alt={item.label} className="max-h-10 max-w-full object-contain p-1" />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">{item.hint}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={form[item.key]}
                        onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                        placeholder="https://... or upload"
                        className="h-8 text-xs"
                      />
                      <label className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-input bg-background hover:bg-muted cursor-pointer shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/svg+xml,image/x-icon,image/webp"
                          className="hidden"
                          onChange={(e) => handleFileToDataUrl(item.key, e)}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Sidebar Logo Scale</Label>
                  <span className="text-xs font-mono text-muted-foreground">{form.logoSize}%</span>
                </div>
                <Slider
                  value={[form.logoSize]}
                  min={50}
                  max={200}
                  step={5}
                  onValueChange={(v) => setForm({ ...form, logoSize: v[0] })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 2. Theme, Colors & Typography */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Palette className="h-4 w-4 text-blue-500" />
                Colors, Presets & Self-Hosted Typography
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Quick Presets */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {Object.entries(BRAND_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        primaryColor: preset.primaryColor,
                        sidebarBg: preset.sidebarBg,
                        headingFont: preset.headingFont,
                        bodyFont: preset.bodyFont,
                        baseFontSize: preset.baseFontSize,
                      })
                    }
                    className="p-3 rounded-lg border border-border hover:border-primary/60 text-left transition-all bg-card"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold">{preset.name}</span>
                      <div className="flex gap-1">
                        <span className="h-3.5 w-3.5 rounded-full border" style={{ backgroundColor: preset.primaryColor }} />
                        <span className="h-3.5 w-3.5 rounded-full border" style={{ backgroundColor: preset.sidebarBg }} />
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">{preset.description}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Primary Brand Color</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                      className="h-10 w-12 rounded-md border cursor-pointer p-0.5 bg-background"
                    />
                    <Input
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Sidebar Background</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.sidebarBg}
                      onChange={(e) => setForm({ ...form, sidebarBg: e.target.value })}
                      className="h-10 w-12 rounded-md border cursor-pointer p-0.5 bg-background"
                    />
                    <Input
                      value={form.sidebarBg}
                      onChange={(e) => setForm({ ...form, sidebarBg: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Heading Font</Label>
                  <Select
                    value={form.headingFont}
                    onValueChange={(val) => setForm({ ...form, headingFont: val })}
                    disabled={form.disableExternalFonts}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURATED_FONTS.map((f) => (
                        <SelectItem key={f.name} value={f.family}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Body Font</Label>
                  <Select
                    value={form.bodyFont}
                    onValueChange={(val) => setForm({ ...form, bodyFont: val })}
                    disabled={form.disableExternalFonts}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURATED_FONTS.map((f) => (
                        <SelectItem key={f.name} value={f.family}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/20">
                <div className="flex items-start gap-2.5">
                  <WifiOff className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <Label className="text-sm font-medium">Air-Gapped / Offline System Fonts Only</Label>
                    <p className="text-xs text-muted-foreground">
                      Disables external Google Fonts requests for strict GDPR or air-gapped self-hosted environments.
                    </p>
                  </div>
                </div>
                <Switch
                  checked={form.disableExternalFonts}
                  onCheckedChange={(checked) => setForm({ ...form, disableExternalFonts: checked })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 3. Custom Domain & Self-Host Instance Default */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-500" />
                Custom Domain & Self-Hosted Routing
              </CardTitle>
              <CardDescription>
                Pre-auth pages (Login, Invite, Password Reset, Trust Center) automatically render this brand via hostname lookup or instance default.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>White-Label Custom Domain</Label>
                <div className="flex gap-2">
                  <Input
                    value={form.whiteLabelDomain}
                    onChange={(e) => setForm({ ...form, whiteLabelDomain: e.target.value })}
                    placeholder="portal.yourmsp.com"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => verifyDnsMutation.mutate({ domain: form.whiteLabelDomain })}
                    disabled={!form.whiteLabelDomain.trim() || verifyDnsMutation.isPending}
                  >
                    {verifyDnsMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Verify DNS"
                    )}
                  </Button>
                </div>
                {dnsResult && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                      dnsResult.reachable
                        ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                        : "bg-amber-50/70 border-amber-200 text-amber-800"
                    }`}
                  >
                    {dnsResult.reachable ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">
                        {dnsResult.reachable ? `DNS resolved for ${dnsResult.domain}` : dnsResult.error}
                      </div>
                      {dnsResult.cnameRecords.length > 0 && (
                        <div>CNAME: {dnsResult.cnameRecords.join(", ")}</div>
                      )}
                      {dnsResult.aRecords.length > 0 && (
                        <div>A Records: {dnsResult.aRecords.join(", ")}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/20">
                <div>
                  <Label className="text-sm font-medium">Set as Self-Hosted Instance Default Brand</Label>
                  <p className="text-xs text-muted-foreground">
                    Automatically serves this brand on any hostname hitting this self-hosted install (survives Docker updates).
                  </p>
                </div>
                <Switch
                  checked={form.isInstanceDefault}
                  onCheckedChange={(checked) => setForm({ ...form, isInstanceDefault: checked })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 4. Login, Attribution, Emails & Reports */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Mail className="h-4 w-4 text-purple-500" />
                Login Copy, Attribution, Emails & PDF Reports
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Login Welcome Heading</Label>
                  <Input
                    value={form.loginWelcomeTitle}
                    onChange={(e) => setForm({ ...form, loginWelcomeTitle: e.target.value })}
                    placeholder={`Sign in to ${form.appName}`}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Login Welcome Subtitle</Label>
                  <Input
                    value={form.loginWelcomeSubtitle}
                    onChange={(e) => setForm({ ...form, loginWelcomeSubtitle: e.target.value })}
                    placeholder="Managed Compliance & Security Governance"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/20">
                <div>
                  <Label className="text-sm font-medium">Hide &ldquo;Powered by GRCompliance&rdquo; Attribution</Label>
                  <p className="text-xs text-muted-foreground">
                    Removes platform attribution from Trust Center, Subprocessor tables, and public portals.
                  </p>
                </div>
                <Switch
                  checked={form.hidePoweredBy}
                  onCheckedChange={(checked) => setForm({ ...form, hidePoweredBy: checked })}
                />
              </div>

              {!form.hidePoweredBy && (
                <div className="space-y-2">
                  <Label>Custom Attribution Text (Optional)</Label>
                  <Input
                    value={form.poweredByText}
                    onChange={(e) => setForm({ ...form, poweredByText: e.target.value })}
                    placeholder={`Powered by ${form.appName}`}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
                <div className="space-y-2">
                  <Label>Email Sender Display Name</Label>
                  <Input
                    value={form.emailSenderName}
                    onChange={(e) => setForm({ ...form, emailSenderName: e.target.value })}
                    placeholder={`${form.appName} Compliance`}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email Sender / Reply-To Address</Label>
                  <Input
                    value={form.emailSenderAddress}
                    onChange={(e) => setForm({ ...form, emailSenderAddress: e.target.value })}
                    placeholder="compliance@yourmsp.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Support Email</Label>
                  <Input
                    value={form.supportEmail}
                    onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    placeholder="support@yourmsp.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Privacy Policy URL</Label>
                  <Input
                    value={form.privacyUrl}
                    onChange={(e) => setForm({ ...form, privacyUrl: e.target.value })}
                    placeholder="https://yourmsp.com/privacy"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Terms of Service URL</Label>
                  <Input
                    value={form.termsUrl}
                    onChange={(e) => setForm({ ...form, termsUrl: e.target.value })}
                    placeholder="https://yourmsp.com/terms"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <Label className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-slate-500" />
                  PDF / Executive Report Footer Disclaimer
                </Label>
                <Input
                  value={form.reportFooterText}
                  onChange={(e) => setForm({ ...form, reportFooterText: e.target.value })}
                  placeholder={`Confidential — Prepared by ${form.appName}`}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live White-Label Preview */}
        <div className="space-y-4">
          <Card className="sticky top-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Eye className="h-4 w-4 text-blue-500" />
                Live White-Label Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time preview of browser tab, portal shell, and PDF report header.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Browser Tab Mock */}
              <div className="rounded-lg border border-border overflow-hidden bg-slate-200/80 p-2">
                <div className="bg-white rounded-md px-3 py-1.5 flex items-center gap-2 max-w-[240px] shadow-sm text-xs">
                  {form.faviconUrl ? (
                    <img src={form.faviconUrl} alt="" className="h-3.5 w-3.5 object-contain shrink-0" />
                  ) : (
                    <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: form.primaryColor }} />
                  )}
                  <span className="truncate font-medium text-slate-800">{form.portalTitle || form.appName}</span>
                </div>
                {form.whiteLabelDomain && (
                  <div className="mt-1.5 bg-white/90 rounded px-2.5 py-1 text-[11px] font-mono text-slate-500 truncate">
                    https://{form.whiteLabelDomain}
                  </div>
                )}
              </div>

              {/* Portal Shell Mock */}
              <div className="rounded-xl border border-border overflow-hidden shadow-sm flex h-52 bg-white">
                <div
                  className="w-28 p-3 flex flex-col gap-2.5"
                  style={{ backgroundColor: form.sidebarBg, color: sidebarContrast }}
                >
                  <div className="flex items-center gap-1.5">
                    {form.logoDarkUrl || form.logoUrl ? (
                      <img
                        src={form.logoDarkUrl || form.logoUrl}
                        alt=""
                        className="h-6 max-w-full object-contain"
                      />
                    ) : (
                      <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: form.primaryColor }} />
                    )}
                    {!(form.logoDarkUrl || form.logoUrl) && (
                      <span className="text-[11px] font-bold truncate">{form.appName}</span>
                    )}
                  </div>
                  <div className="space-y-1.5 mt-2 opacity-80">
                    <div
                      className="h-5 rounded px-2 flex items-center text-[10px] font-semibold text-white"
                      style={{ backgroundColor: form.primaryColor }}
                    >
                      Dashboard
                    </div>
                    <div className="h-4 rounded px-2 text-[10px] opacity-70">Controls</div>
                    <div className="h-4 rounded px-2 text-[10px] opacity-70">Evidence</div>
                    <div className="h-4 rounded px-2 text-[10px] opacity-70">Audit Hub</div>
                  </div>
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between bg-slate-50/50">
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-900">
                      {form.loginWelcomeTitle || `${form.appName} Compliance`}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {form.loginWelcomeSubtitle || "Client Readiness Overview"}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <div className="p-2 rounded bg-white border text-[10px]">
                        <div className="text-slate-400">Readiness</div>
                        <div className="font-bold text-sm" style={{ color: form.primaryColor }}>
                          94%
                        </div>
                      </div>
                      <div className="p-2 rounded bg-white border text-[10px]">
                        <div className="text-slate-400">Controls</div>
                        <div className="font-bold text-sm text-slate-800">114</div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span
                      className="px-2.5 py-1 rounded text-[10px] font-semibold text-white"
                      style={{ backgroundColor: form.primaryColor }}
                    >
                      Export Board PDF
                    </span>
                    {!form.hidePoweredBy && (
                      <span className="text-[9px] text-slate-400 truncate max-w-[110px]">
                        {form.poweredByText || `Powered by ${form.appName}`}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status Badges */}
              <div className="flex flex-wrap gap-1.5">
                {form.isInstanceDefault && <Badge variant="secondary">Self-Host Default</Badge>}
                {form.disableExternalFonts && <Badge variant="secondary">Offline Fonts</Badge>}
                {form.hidePoweredBy && <Badge variant="secondary">Zero Attribution</Badge>}
                {form.whiteLabelDomain && <Badge variant="outline">{form.whiteLabelDomain}</Badge>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
