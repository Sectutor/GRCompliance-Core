import { useState } from "react";
import { useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@complianceos/ui/ui/card";
import { Badge } from "@complianceos/ui/ui/badge";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Label } from "@complianceos/ui/ui/label";
import { Progress } from "@complianceos/ui/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@complianceos/ui/ui/dialog";
import { CheckCircle2, Download, FileText, Globe, Loader2, Lock, ShieldCheck, PackageCheck, GitBranch, Building2 } from "lucide-react";
import { toast } from "sonner";

export default function PublicTrustPortal() {
  const [, params] = useRoute("/trust/:slug");
  const slugOrId = params?.slug || "";

  const { data: portal, isLoading, error } = trpc.trustCenter.getPublicPortal.useQuery(
    { slugOrId },
    { enabled: slugOrId.length > 0, retry: false }
  );

  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [ndaOpen, setNdaOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [signatureText, setSignatureText] = useState("");
  const [verifiedSession, setVerifiedSession] = useState<{
    clientId: number;
    visitorId: number;
    ndaSignatureId: string;
  } | null>(null);

  const downloadPdf = trpc.trustCenter.publicDownloadWatermarkedPdf.useMutation({
    onSuccess: (res) => {
      const bin = atob(res.pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: res.mimeType || "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded watermarked PDF (${res.ndaSignatureId})`);
      setNdaOpen(false);
    },
    onError: (err) => toast.error(err.message || "Download failed"),
  });

  const signNda = trpc.trustCenter.publicSignNda.useMutation({
    onSuccess: (res) => {
      setVerifiedSession({
        clientId: res.clientId,
        visitorId: res.visitorId,
        ndaSignatureId: res.ndaSignatureId,
      });
      toast.success(`Mutual NDA signed (${res.ndaSignatureId}) — generating watermarked PDF...`);
      if (selectedDoc) {
        downloadPdf.mutate({
          clientId: res.clientId,
          visitorId: res.visitorId,
          documentName: selectedDoc.name,
          documentType: selectedDoc.type,
        });
      }
    },
    onError: (err) => toast.error(err.message || "NDA signing failed"),
  });

  const handleRequestDoc = (doc: any) => {
    setSelectedDoc(doc);
    if (verifiedSession) {
      downloadPdf.mutate({
        clientId: verifiedSession.clientId,
        visitorId: verifiedSession.visitorId,
        documentName: doc.name,
        documentType: doc.type,
      });
      return;
    }
    setNdaOpen(true);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center gap-2 text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-[#1C4D8D]" />
        Loading Trust Center...
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center p-6">
          <ShieldCheck className="h-10 w-10 text-slate-400 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-slate-900">Trust Center Not Found</h1>
          <p className="text-sm text-muted-foreground mt-1">
            We couldn&apos;t locate a public Trust Center for <code>{slugOrId}</code>.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50" data-testid="public-trust-portal">
      {/* Hero */}
      <header className="bg-[#0F294A] text-white py-14 px-6">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-semibold">
            <Globe className="h-3.5 w-3.5" />
            Live Security & Compliance Trust Center
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{portal.companyName}</h1>
          <p className="text-slate-300 max-w-2xl text-sm md:text-base">
            Real-time security posture, audited compliance frameworks, and self-service NDA-gated assurance reports.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Live Control Readiness</p>
              <p className="text-2xl font-bold">{portal.complianceScore}%</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Verified Controls</p>
              <p className="text-2xl font-bold">
                {portal.implementedControls} / {portal.totalControls}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold flex items-center gap-1">
                <PackageCheck className="h-3.5 w-3.5" /> Verified SBOMs
              </p>
              <p className="text-2xl font-bold">{(portal as any).verifiedSbomCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold flex items-center gap-1">
                <GitBranch className="h-3.5 w-3.5" /> Code Assurance
              </p>
              <p className="text-2xl font-bold">{(portal as any).gitVerifiedCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-amber-200 font-semibold flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" /> Subprocessors
              </p>
              <p className="text-2xl font-bold">{(portal as any).subprocessorsCount ?? 0}</p>
            </div>
            {verifiedSession && (
              <Badge className="bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 px-3 py-1.5 text-xs gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                NDA Verified ({verifiedSession.ndaSignatureId})
              </Badge>
            )}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-5xl mx-auto px-6 py-10 space-y-8">
        {/* Frameworks */}
        {portal.frameworks.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Active Compliance Frameworks</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {portal.frameworks.map((fw: any) => (
                <Card key={fw.name}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">{fw.name}</span>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
                        {fw.score}%
                      </Badge>
                    </div>
                    <Progress value={fw.score} className="h-1.5" />
                    <p className="text-xs text-muted-foreground">
                      {fw.passing} of {fw.total} controls verified
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Public Subprocessors Directory */}
        {Array.isArray((portal as any).subprocessors) && (portal as any).subprocessors.length > 0 && (
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Authorized Subprocessors</h2>
              <p className="text-xs text-muted-foreground">
                Live directory of third-party service providers authorized to process customer data under GDPR Art. 28.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(portal as any).subprocessors.map((sp: any, idx: number) => (
                <Card key={`${sp.name}-${idx}`}>
                  <CardContent className="p-3.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-sm text-slate-900 truncate">{sp.name}</span>
                    <Badge variant="outline" className="text-[11px] shrink-0">
                      {sp.category}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* NDA-Gated Assurance Documents */}
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Assurance Reports & Security Documentation</h2>
            <p className="text-xs text-muted-foreground">
              Restricted reports unlock immediately after signing our click-wrap Mutual NDA and are dynamically watermarked per recipient.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {portal.documents.map((doc: any) => (
              <Card key={doc.id} className="hover:border-blue-300 transition-colors">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#1C4D8D] shrink-0" />
                      <CardTitle className="text-sm font-bold">{doc.name}</CardTitle>
                    </div>
                    {doc.locked ? (
                      <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] gap-1 shrink-0">
                        <Lock className="h-2.5 w-2.5" /> NDA Gated
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] shrink-0">
                        Public
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="text-xs">{doc.type}</CardDescription>
                </CardHeader>
                <CardContent className="pt-2 flex justify-end">
                  <Button
                    size="sm"
                    className="bg-[#1C4D8D] hover:bg-[#163d70] text-white text-xs gap-1.5"
                    disabled={downloadPdf.isPending}
                    onClick={() => handleRequestDoc(doc)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {verifiedSession ? "Download Watermarked PDF" : "Sign NDA & Download PDF"}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      {/* Click-Wrap Mutual NDA Modal */}
      <Dialog open={ndaOpen} onOpenChange={setNdaOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#1C4D8D]" />
              Click-Wrap Mutual NDA
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sign below to immediately unlock a watermarked PDF copy of <strong>{selectedDoc?.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              signNda.mutate({ slugOrId, name, email, company, signatureText });
            }}
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Full Name *</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alice Auditor" className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Company *</Label>
                <Input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Corp" className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Work Email *</Label>
              <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alice@acme.com" className="h-9 text-xs" />
            </div>
            <div className="rounded-lg border bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed">
              By typing your full name below, you agree to treat all downloaded security reports from <strong>{portal.companyName}</strong> as Confidential Information for a period of three (3) years and acknowledge that every page is watermarked with your identity and IP timestamp.
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Electronic Signature (Type Full Name) *</Label>
              <Input
                required
                value={signatureText}
                onChange={(e) => setSignatureText(e.target.value)}
                placeholder="Alice Auditor"
                className="h-10 font-serif italic text-base"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-[#1C4D8D] hover:bg-[#163d70] text-white"
              disabled={signNda.isPending || downloadPdf.isPending}
            >
              {(signNda.isPending || downloadPdf.isPending) && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Accept Mutual NDA & Download Watermarked PDF
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
