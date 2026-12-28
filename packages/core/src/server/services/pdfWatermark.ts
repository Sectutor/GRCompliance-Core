import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { getViralPdfCallout, getViralPdfFooter } from "../../lib/branding/viralBranding";

function sanitizePdfText(input: string): string {
  // Standard PDF WinAnsi fonts reject some Unicode symbols (like em-dash or middle dot)
  return String(input || "")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u00b7/g, "|")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Stamps diagonal semi-transparent recipient watermarks + bottom audit footer
 * onto every page of an existing binary PDF buffer.
 */
export async function watermarkPdfBuffer(params: {
  pdfBytes: Uint8Array | Buffer;
  watermarkText: string;
  footerText?: string;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(params.pdfBytes, { ignoreEncryption: true });
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const safeWm = sanitizePdfText(params.watermarkText);
  const safeFooter = sanitizePdfText(params.footerText || params.watermarkText);
  const pages = pdfDoc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    const fontSize = Math.max(10, Math.min(15, Math.floor(width / Math.max(38, safeWm.length * 0.58))));
    const yPositions = [height * 0.22, height * 0.5, height * 0.78];

    for (const y of yPositions) {
      page.drawText(safeWm, {
        x: Math.max(24, width * 0.08),
        y,
        size: fontSize,
        font: boldFont,
        color: rgb(0.11, 0.3, 0.55),
        opacity: 0.14,
        rotate: degrees(28),
      });
    }

    page.drawText(safeFooter.slice(0, 120), {
      x: 28,
      y: 16,
      size: 7.5,
      font: regularFont,
      color: rgb(0.35, 0.42, 0.52),
      opacity: 0.85,
    });
  }

  return pdfDoc.save();
}

/**
 * Generates a standalone watermarked binary PDF assurance packet when a Trust Center
 * document does not have an attached raw PDF file on disk.
 */
export async function createWatermarkedAssurancePdf(params: {
  clientName: string;
  documentName: string;
  documentType: string;
  recipientName: string;
  recipientEmail: string;
  recipientCompany: string;
  ndaSignatureId: string;
  watermarkText: string;
  issuedAt: string;
  watermarkEnabled: boolean;
  whiteLabel?: boolean;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(`${params.documentName} - ${params.clientName}`));
  pdfDoc.setAuthor(sanitizePdfText(params.clientName));
  pdfDoc.setSubject(sanitizePdfText(`NDA-Gated Assurance Document (${params.ndaSignatureId})`));

  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Header Banner
  page.drawRectangle({
    x: 40,
    y: 710,
    width: 515,
    height: 92,
    color: rgb(0.94, 0.97, 1),
    borderColor: rgb(0.11, 0.3, 0.55),
    borderWidth: 1.5,
  });

  page.drawText("NDA-GATED & WATERMARKED ASSURANCE DOCUMENT", {
    x: 56,
    y: 780,
    size: 9,
    font: boldFont,
    color: rgb(0.11, 0.3, 0.55),
  });

  page.drawText(sanitizePdfText(params.documentName).slice(0, 62), {
    x: 56,
    y: 754,
    size: 16,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(sanitizePdfText(`Issued by ${params.clientName} | ${params.documentType}`), {
    x: 56,
    y: 730,
    size: 10,
    font: regularFont,
    color: rgb(0.28, 0.34, 0.42),
  });

  // Distribution Metadata Box
  const rows: [string, string][] = [
    ["Prepared For", `${params.recipientName} (${params.recipientCompany})`],
    ["Recipient Email", params.recipientEmail],
    ["NDA Reference", params.ndaSignatureId],
    ["Issued Timestamp", params.issuedAt],
    ["Watermark Mode", params.watermarkEnabled ? "Enabled (Traceable Per-Recipient)" : "Standard Release"],
  ];

  let cursorY = 670;
  page.drawText("Distribution & NDA Verification Details", {
    x: 40,
    y: cursorY,
    size: 12,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16),
  });
  cursorY -= 24;

  for (const [label, value] of rows) {
    page.drawText(sanitizePdfText(`${label}:`), {
      x: 48,
      y: cursorY,
      size: 10,
      font: boldFont,
      color: rgb(0.2, 0.25, 0.33),
    });
    page.drawText(sanitizePdfText(value).slice(0, 70), {
      x: 175,
      y: cursorY,
      size: 10,
      font: regularFont,
      color: rgb(0.1, 0.14, 0.2),
    });
    cursorY -= 20;
  }

  // Confidentiality Notice
  cursorY -= 16;
  page.drawText("Confidentiality & Authorized Use Notice", {
    x: 40,
    y: cursorY,
    size: 12,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16),
  });
  cursorY -= 20;

  const noticeLines = [
    `This assurance artifact was released exclusively to ${params.recipientName} (${params.recipientEmail})`,
    `under Mutual Non-Disclosure Agreement ${params.ndaSignatureId}.`,
    `Redistribution, publication, or unauthorized sharing outside ${params.recipientCompany} is strictly prohibited.`,
    `Every page carries a traceable watermark stamp linked to the Trust Center download audit log.`,
  ];

  for (const line of noticeLines) {
    page.drawText(sanitizePdfText(line), {
      x: 48,
      y: cursorY,
      size: 9.5,
      font: regularFont,
      color: rgb(0.25, 0.31, 0.4),
    });
    cursorY -= 16;
  }

  const viralCallout = getViralPdfCallout(params.whiteLabel);
  if (viralCallout) {
    page.drawRectangle({
      x: 40,
      y: 44,
      width: 515,
      height: 36,
      color: rgb(0.95, 0.98, 0.96),
      borderColor: rgb(0.06, 0.59, 0.4),
      borderWidth: 0.75,
    });
    page.drawText(sanitizePdfText(viralCallout).slice(0, 108), {
      x: 50,
      y: 59,
      size: 7.8,
      font: boldFont,
      color: rgb(0.04, 0.36, 0.25),
    });
  }

  const baseBytes = await pdfDoc.save();
  if (!params.watermarkEnabled) return baseBytes;

  return watermarkPdfBuffer({
    pdfBytes: baseBytes,
    watermarkText: params.watermarkText,
    footerText: getViralPdfFooter({
      whiteLabel: params.whiteLabel,
      ndaSignatureId: params.ndaSignatureId,
      recipientEmail: params.recipientEmail,
      issuedAt: params.issuedAt,
    }),
  });
}
