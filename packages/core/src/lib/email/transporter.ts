
import nodemailer from 'nodemailer';
import { getDb } from '../../db';
import { clientIntegrations } from '../../schema';
import { eq, and } from 'drizzle-orm';
import { redactSmtpSecrets, resolveSystemTransport, smtpFromAddress, smtpTransportOptions } from './smtpSettings';
import { DEMO_LOCKED_USER_MESSAGE } from '../demoModeWriteGuard';
import { publicDemoRecipientBlocked, publicDemoSendBlocked } from '../publicDemoAccess';
import { publicDemoVisitorActive } from '../publicDemoContext';
import { appendViralEmailBranding, type ViralBrandingContext } from '../branding/viralBranding';

interface SendEmailAttachment {
    filename: string;
    content: Buffer | string;
    contentType?: string;
}

interface SendEmailOptions {
    to: string | string[];
    cc?: string | string[];
    subject: string;
    html: string;
    text?: string; // Plain-text alternative — improves rendering in clients that distrust HTML
    from?: string;
    replyTo?: string; // Email address for replies
    headers?: Record<string, string>; // Optional RFC 5322 threading headers (Message-ID, In-Reply-To, References)
    attachments?: SendEmailAttachment[];
    clientId?: number; // Context to find specific SMTP settings
    viralContext?: ViralBrandingContext; // Role-aware viral footer ('supplier' | 'buyer' | 'auditor' | 'general')
    whiteLabel?: boolean; // Only true for Enterprise Growth/Custom white-label licenses
}

/**
 * Send an email using either Client-Specific SMTP or System Default
 */
// Configure SendGrid if API key is present
import sgMail from '@sendgrid/mail';
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
if (SENDGRID_API_KEY) {
    sgMail.setApiKey(SENDGRID_API_KEY);
    console.log("[Email] SendGrid SDK initialized.");
}

export async function sendEmail({ to, cc, subject, html, text, from, replyTo, headers, attachments, clientId, viralContext, whiteLabel }: SendEmailOptions): Promise<{ success: boolean; messageId?: string; error?: any }> {
    if (publicDemoSendBlocked({ visitorActive: publicDemoVisitorActive() }) || publicDemoRecipientBlocked(to)) {
        return { success: false, error: DEMO_LOCKED_USER_MESSAGE };
    }
    const branded = appendViralEmailBranding(html, text, {
        context: viralContext ?? 'general',
        whiteLabel: Boolean(whiteLabel),
    });
    html = branded.html;
    text = branded.text;
    let transporter = null;
    let fromAddress = smtpFromAddress(process.env, from);
    // Default replyTo to the sender's email if not specified
    const replyToAddress = replyTo || process.env.SMTP_REPLY_TO || fromAddress;

    // Always provide a plain-text alternative: some webmail clients and
    // security gateways mishandle single-part text/html messages, showing
    // raw markup instead of the rendered email.
    const plainText = (text || (html || '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim())
        .slice(0, 5000);

    // 1. Try to load Client Integrations (Custom SMTP)
    // If a client has specific settings, they usually want to override everything.
    if (clientId) {
        const db = await getDb();
        if (db) {
            const integration = await db.query.clientIntegrations.findFirst({
                where: and(
                    eq(clientIntegrations.clientId, clientId),
                    eq(clientIntegrations.isEnabled, true),
                    eq(clientIntegrations.provider, 'smtp')
                )
            });

            if (integration && integration.settings) {
                console.log(`[Email] Using Custom SMTP for Client ${clientId}`);
                const settings = integration.settings as any;

                try {
                    transporter = nodemailer.createTransport({
                        host: settings.host,
                        port: Number(settings.port) || 587,
                        secure: Number(settings.port) === 465,
                        auth: {
                            user: settings.user,
                            pass: settings.pass,
                        },
                    });

                    if (settings.fromEmail) {
                        fromAddress = settings.fromName ? `"${settings.fromName}" <${settings.fromEmail}>` : settings.fromEmail;
                    }
                } catch (e) {
                    console.error(`[Email] Failed to create custom transport for Client ${clientId}`, e);
                }
            }
        }
    }

    const systemTransport = transporter ? null : resolveSystemTransport(process.env);

    // 2. SMTP wins over SendGrid and Resend when SMTP_HOST is set.
    if (!transporter && systemTransport === 'smtp') {
        try {
            transporter = nodemailer.createTransport(smtpTransportOptions(process.env));
        } catch (e) {
            console.error("[Email] Failed to create default transporter");
            return { success: false, error: e };
        }
    }

    // 3. Use SendGrid SDK if available and no custom client transporter
    if (!transporter && systemTransport === 'sendgrid' && SENDGRID_API_KEY) {
        try {
            console.log("[Email] Sending via SendGrid API");

            // SendGrid allows multiple recipients in an array
            const toArray = Array.isArray(to) ? to : [to];

            await sgMail.send({
                to: toArray,
                ...(cc ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
                from: fromAddress,
                replyTo: replyToAddress,
                ...(headers ? { headers } : {}),
                subject: subject,
                html: html,
                text: plainText,
                ...(attachments && attachments.length > 0
                    ? {
                        attachments: attachments.map((a) => ({
                            filename: a.filename,
                            content: Buffer.isBuffer(a.content)
                                ? a.content.toString('base64')
                                : Buffer.from(a.content).toString('base64'),
                            type: a.contentType || 'application/octet-stream',
                            disposition: 'attachment',
                        })),
                    }
                    : {}),
                // Track this as a system category
                categories: ['compliance-os-system'],
            });

            return { success: true, messageId: 'sendgrid-api-success' };
        } catch (error: any) {
            console.error(`[Email] SendGrid API failed: ${redactSmtpSecrets(String(error.message || "send failed"))}`);
            // Fallback to SMTP if SendGrid fails?
            // Only if SMTP config is present.
            if (!process.env.SMTP_HOST) {
                return { success: false, error };
            }
            console.log("[Email] Falling back to Default SMTP due to SendGrid failure.");
        }
    }

    // 3b. Resend only when SMTP is not configured.
    if (!transporter && systemTransport === 'resend' && process.env.RESEND_API_KEY) {
        try {
            console.log("[Email] Sending via Resend API");

            const toArray = Array.isArray(to) ? to : [to];
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    from: fromAddress,
                    to: toArray,
                    ...(cc ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
                    reply_to: replyToAddress,
                    ...(headers ? { headers } : {}),
                    subject: subject,
                    html: html,
                    text: plainText,
                    ...(attachments && attachments.length > 0
                        ? {
                            attachments: attachments.map((a) => ({
                                filename: a.filename,
                                content: Buffer.isBuffer(a.content)
                                    ? a.content.toString('base64')
                                    : Buffer.from(a.content).toString('base64'),
                            })),
                        }
                        : {}),
                }),
            });

            if (!response.ok) {
                const errText = await response.text().catch(() => '');
                throw new Error(`Resend error (HTTP ${response.status}): ${errText.slice(0, 300)}`);
            }

            const result = await response.json().catch(() => ({} as any));
            console.log(`[Email] Resend accepted message ${result?.id || ''}`);
            return { success: true, messageId: result?.id || 'resend-api-success' };
        } catch (error: any) {
            console.error(`[Email] Resend API failed: ${redactSmtpSecrets(String(error.message || "send failed"))}`);
            // Same policy as SendGrid: fall back to SMTP only if configured.
            if (!process.env.SMTP_HOST) {
                return { success: false, error };
            }
            console.log("[Email] Falling back to Default SMTP due to Resend failure.");
        }
    }

    // 4. Nothing configured: keep the historical simulated success.
    if (!transporter) {
        console.warn("[Email] No mail transport configured. Email simulated.");
        return { success: true, messageId: 'simulated-' + Math.random().toString(36).substring(7) };
    }

    // 4. Send via Nodemailer (Custom or System Default)
    try {
        const info = await transporter.sendMail({
            from: fromAddress,
            replyTo: replyToAddress,
            ...(headers ? { headers } : {}),
            to: Array.isArray(to) ? to.join(', ') : to,
            ...(cc ? { cc: Array.isArray(cc) ? cc.join(', ') : cc } : {}),
            subject,
            html,
            text: plainText,
            ...(attachments && attachments.length > 0
                ? {
                    attachments: attachments.map((a) => ({
                        filename: a.filename,
                        content: a.content,
                        contentType: a.contentType,
                    })),
                }
                : {}),
        });
        console.log(`[Email] Sent (SMTP): ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error(`[Email] Send Failed (SMTP): ${redactSmtpSecrets(error instanceof Error ? error.message : "send failed")}`);
        return { success: false, error };
    }
}

