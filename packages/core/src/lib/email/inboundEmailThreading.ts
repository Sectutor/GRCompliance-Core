/**
 * Inbound Email Threading & Smart Point-by-Point Reply Router
 * for the Zero-Trust EU Questionnaire Exchange.
 *
 * Powers Layer 1 (Tokenized Reply-To + RFC 5322 Threading + Inbound Webhook)
 * and Layer 3 (Manual / Air-Gapped Email Reply Logging).
 */

import * as crypto from "crypto";

const DEFAULT_INBOUND_DOMAIN = "inbound.grcompliance.com";

export function getInboundEmailDomain(): string {
  const configured = (process.env.INBOUND_EMAIL_DOMAIN || "").trim().toLowerCase();
  return configured || DEFAULT_INBOUND_DOMAIN;
}

/**
 * Generates a tokenized Reply-To address (`reply+<token>@inbound.grcompliance.com`)
 * so vendors who simply hit "Reply" in Outlook/Gmail automatically route their
 * response into the exact GRCompliance Mitigation Thread.
 */
export function buildTokenizedReplyTo(replyToken: string): string {
  const cleanToken = String(replyToken || "").trim().replace(/[^a-f0-9_-]/gi, "");
  return `reply+${cleanToken}@${getInboundEmailDomain()}`;
}

/**
 * Extracts the mitigation reply token from an inbound recipient address like:
 * - "GRCompliance <reply+abc123def456@inbound.grcompliance.com>"
 * - "reply+abc123def456@inbound.grcompliance.com"
 */
export function extractReplyTokenFromAddress(rawAddress: string): string | null {
  const match = String(rawAddress || "").match(/reply\+([a-f0-9_-]{16,128})@/i);
  return match ? match[1] : null;
}

/**
 * Builds deterministic RFC 5322 threading headers (`Message-ID`, `In-Reply-To`, `References`)
 * so Gmail, Outlook, and Apple Mail group every back-and-forth message into one thread.
 */
export function buildThreadHeaders(opts: {
  exchangeId: string;
  replyToken?: string;
  isFollowUpReply?: boolean;
}): Record<string, string> {
  const domain = getInboundEmailDomain();
  const rootId = `<grc-ex-${opts.exchangeId.replace(/[^a-z0-9-]/gi, "")}@${domain}>`;
  if (!opts.isFollowUpReply) {
    return {
      "Message-ID": rootId,
      "X-GRC-Exchange-ID": opts.exchangeId,
    };
  }
  const msgId = `<grc-msg-${crypto.randomBytes(6).toString("hex")}@${domain}>`;
  return {
    "Message-ID": msgId,
    "In-Reply-To": rootId,
    References: rootId,
    "X-GRC-Exchange-ID": opts.exchangeId,
  };
}

/**
 * Strips quoted reply history ("On Sat, Dec 26... wrote:", "-----Original Message-----",
 * "> quoted lines", and "-- " signature blocks) so only the vendor's fresh response
 * is persisted into the Mitigation Thread audit log.
 */
export function stripQuotedEmailReply(rawText: string): string {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const lines = normalized.split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    // Stop at standard email quote boundaries
    if (
      /^On\s.+wrote:\s*$/i.test(trimmed) ||
      /^-{3,}\s*Original Message\s*-{3,}$/i.test(trimmed) ||
      /^_{5,}$/.test(trimmed) ||
      /^From:\s.+@.+$/i.test(trimmed) ||
      /^Sent:\s.+$/i.test(trimmed) ||
      trimmed === "--"
    ) {
      break;
    }
    // Skip inline quoted lines
    if (trimmed.startsWith(">")) continue;
    kept.push(line);
  }

  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface RoutedFindingReply {
  findingId: string;
  questionId: string;
  body: string;
  matchedExplicitly: boolean;
}

/**
 * Smart Point-by-Point Email Router:
 * Inspects a cleaned vendor email reply for explicit Question IDs (e.g. `MVSP-ctl_1-1-mvsp`,
 * `NIS2-03`, `DORA-02`) and routes each section to the matching finding.
 * If the vendor replied in one unified block without repeating Question IDs, routes the
 * reply cleanly to all open findings in the thread.
 */
export function routeReplyToFindings(
  cleanedText: string,
  findings: Array<{ id: string; questionId: string; resolved?: boolean; status?: string }>
): RoutedFindingReply[] {
  const text = String(cleanedText || "").trim();
  if (!text || findings.length === 0) return [];

  const openFindings = findings.filter(
    (f) => !f.resolved && f.status !== "verified_closed" && f.status !== "risk_accepted"
  );
  const targets = openFindings.length > 0 ? openFindings : findings;

  // Find positions of every target Question ID mentioned in the vendor's email
  const matches: Array<{ finding: (typeof targets)[number]; index: number; len: number }> = [];
  const lower = text.toLowerCase();

  for (const f of targets) {
    const qLower = f.questionId.toLowerCase();
    const pos = lower.indexOf(qLower);
    if (pos !== -1) {
      matches.push({ finding: f, index: pos, len: qLower.length });
    }
  }

  if (matches.length === 0) {
    // Unified reply — attach to all open findings in this batch
    return targets.map((f) => ({
      findingId: f.id,
      questionId: f.questionId,
      body: text.slice(0, 1500),
      matchedExplicitly: false,
    }));
  }

  // Sort by appearance order and slice each section cleanly
  matches.sort((a, b) => a.index - b.index);
  const routed: RoutedFindingReply[] = [];

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const start = cur.index + cur.len;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const slice = text
      .slice(start, end)
      .replace(/^[\s:–—-]+/, "")
      .trim();
    const body = slice.length >= 3 ? slice : text.slice(cur.index, end).trim();
    routed.push({
      findingId: cur.finding.id,
      questionId: cur.finding.questionId,
      body: body.slice(0, 1500),
      matchedExplicitly: true,
    });
  }

  return routed;
}

export interface NormalizedInboundEmail {
  to: string;
  from: string;
  text: string;
  provider: "brevo" | "generic";
}

/**
 * Normalizes inbound email webhook payloads across providers:
 * - **Brevo Inbound Parsing**: `{ items: [{ From: { Address, Name }, To: [{ Address }], ExtractedMarkdownMessage, RawTextBody, RawHtmlBody }] }`
 * - **Resend / Postmark / Mailgun / SendGrid / Generic JSON**: `{ to, from, text, html }`
 */
export function parseInboundWebhookPayload(body: Record<string, any>): NormalizedInboundEmail[] {
  if (!body || typeof body !== "object") return [];

  const htmlToText = (html: string) =>
    String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, " ");

  // 1. Brevo Inbound Parsing format (`items[]`)
  if (Array.isArray(body.items) && body.items.length > 0) {
    return body.items.map((item: any) => {
      const toList = Array.isArray(item?.To)
        ? item.To.map((t: any) => (typeof t === "string" ? t : t?.Address || "")).filter(Boolean)
        : [String(item?.To?.Address || item?.To || "")];
      const fromObj = item?.From;
      const fromStr =
        typeof fromObj === "string"
          ? fromObj
          : fromObj?.Name && fromObj?.Address
            ? `${fromObj.Name} <${fromObj.Address}>`
            : String(fromObj?.Address || "External Vendor");
      const text = String(
        item?.ExtractedMarkdownMessage ||
          item?.RawTextBody ||
          (item?.RawHtmlBody ? htmlToText(item.RawHtmlBody) : "")
      );
      return {
        to: toList.join(", "),
        from: fromStr.trim(),
        text,
        provider: "brevo" as const,
      };
    });
  }

  // 2. Resend / Postmark / Mailgun / SendGrid / Generic JSON
  const data = body.data && typeof body.data === "object" ? body.data : body;
  const rawTo = Array.isArray(data.to)
    ? data.to.map((t: any) => (typeof t === "string" ? t : t?.Address || t?.Email || "")).join(", ")
    : String(data.to || data.To || data.recipient || data.OriginalRecipient || "");
  const rawFrom =
    typeof data.from === "object" && data.from
      ? String(data.from.Address || data.from.Email || "External Vendor")
      : String(data.from || data.From || data.sender || "External Vendor").trim();
  const rawText = String(
    data.text ||
      data.TextBody ||
      data["stripped-text"] ||
      data["body-plain"] ||
      (data.html || data.HtmlBody ? htmlToText(data.html || data.HtmlBody) : "")
  );

  return [{ to: rawTo, from: rawFrom, text: rawText, provider: "generic" }];
}
