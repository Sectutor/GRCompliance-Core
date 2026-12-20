import { getDb } from '../../db';
import { eq } from 'drizzle-orm';
import { users, emailTemplates, emailTriggers } from '../../schema';
import { sendEmail } from './transporter';
import { publicAppBaseUrl } from '../publicAppUrl';
import { pickSendEventData } from '../../server/notificationAccess';
import { resolveClientBranding } from '../branding/brandingResolver';

interface EmailTemplate {
    subject: string;
    html: string;
}

/** Templates an editor must not be able to send through notifications.sendEvent. */
const AUTH_TEMPLATE_SLUGS = new Set([
    "password-reset",
    "welcome-email",
    "magic-link",
]);

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Platform-owned template values. These are written after caller data so a
 * caller cannot replace the app link or any other platform field.
 */
export function buildEmailTemplateData(
    callerData: Record<string, unknown> | undefined,
    platform: Record<string, string>,
): Record<string, unknown> {
    const merged: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(callerData ?? {})) {
        if (Object.prototype.hasOwnProperty.call(platform, key)) continue;
        if (value === undefined || value === null) continue;
        merged[key] = value;
    }
    for (const [key, value] of Object.entries(platform)) {
        merged[key] = value;
    }
    return merged;
}

/** Replace {{var}} with an HTML-escaped data value. Missing keys stay as placeholders. */
export function interpolateEmailTemplate(text: string, data: Record<string, unknown>): string {
    return text.replace(/\{\{(.+?)\}\}/g, (match, key) => {
        const value = data[key.trim()];
        return value !== undefined && value !== null ? escapeHtml(String(value)) : match;
    });
}

export class EmailService {
    /**
     * Send a templated email to a user
     */
    static async sendToUser(userId: number, template: EmailTemplate, options: { clientId?: number } = {}) {
        const db = await getDb();
        if (!db) throw new Error("Database connection failed");

        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        if (!user || !user.email) {
            console.error(`[EmailService] User ${userId} not found or has no email`);
            return { success: false, error: 'User not found' };
        }

        return this.send({
            to: user.email,
            ...template,
            clientId: options.clientId
        });
    }

    /**
     * Send a direct email
     */
    static async send(options: {
        to: string | string[],
        subject: string,
        html: string,
        from?: string,
        clientId?: number
    }) {
        console.log(`[EmailService] Dispatching email to ${options.to}: "${options.subject}"`);

        try {
            let resolvedFrom = options.from;
            if (!resolvedFrom) {
                try {
                    const branding = await resolveClientBranding(options.clientId);
                    if (branding.emailSenderAddress) {
                        resolvedFrom = branding.emailSenderName
                            ? `"${branding.emailSenderName.replace(/"/g, '')}" <${branding.emailSenderAddress}>`
                            : branding.emailSenderAddress;
                    }
                } catch {
                    // Non-fatal: fall back to transporter default sender
                }
            }

            const result = await sendEmail({
                to: options.to,
                subject: options.subject,
                html: options.html,
                from: resolvedFrom,
                clientId: options.clientId
            });

            if (result.success) {
                console.log(`[EmailService] Successfully sent email to ${options.to}`);
            } else {
                console.error(`[EmailService] Failed to send email to ${options.to}:`, result.error);
            }

            return result;
        } catch (error) {
            console.error(`[EmailService] Critical failure sending email to ${options.to}:`, error);
            return { success: false, error };
        }
    }

    /**
     * Example helper for common system notification
     */
    static async sendSystemNotification(to: string, subject: string, message: string, clientId?: number) {
        const branding = await resolveClientBranding(clientId);
        const brandName = escapeHtml(branding.appName || "GRCompliance");
        const accent = /^#[0-9a-fA-F]{3,8}$/.test(branding.primaryColor || "") ? branding.primaryColor : "#3B82F6";
        const logoHtml = branding.logoUrl && /^https?:\/\//i.test(branding.logoUrl)
            ? `<div style="margin-bottom: 16px;"><img src="${escapeHtml(branding.logoUrl)}" alt="${brandName}" style="max-height: 36px; width: auto;" /></div>`
            : "";
        const html = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-top: 4px solid ${accent}; border-radius: 8px;">
                ${logoHtml}
                <h2 style="color: #1a1a1a; margin-top: 0;">System Notification</h2>
                <p style="font-size: 16px; line-height: 1.5; color: #444;">${message}</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                <p style="color: #888; font-size: 12px;">This is an automated message from ${brandName}.</p>
            </div>
        `;

        return this.send({ to, subject, html, clientId });
    }
    /**
     * Trigger an email event (resolved via email_triggers table)
     */
    static async triggerEvent(options: {
        event: string,
        to: string | string[],
        data: Record<string, any>,
        clientId?: number,
        from?: string,
        /**
         * notifications.sendEvent sets this false so an unknown event cannot
         * fall through to an auth template slug such as password-reset.
         */
        allowSlugFallback?: boolean,
    }) {
        const db = await getDb();
        const [trigger] = await db.select({
            templateSlug: emailTemplates.slug
        })
            .from(emailTriggers)
            .leftJoin(emailTemplates, eq(emailTriggers.templateId, emailTemplates.id))
            .where(eq(emailTriggers.eventSlug, options.event))
            .limit(1);

        if (!trigger || !trigger.templateSlug) {
            if (options.allowSlugFallback === false) {
                return { success: false, error: "Template not found" };
            }
            console.warn(`[EmailService] No template assigned to trigger: ${options.event}. Falling back to slug search if possible.`);
            // Optional: fallback to using event slug as template slug
            return this.sendTemplatedEmail({
                slug: options.event.toLowerCase().replace(/_/g, '-'),
                to: options.to,
                data: options.data,
                clientId: options.clientId,
                from: options.from
            });
        }

        if (options.allowSlugFallback === false && AUTH_TEMPLATE_SLUGS.has(trigger.templateSlug)) {
            return { success: false, error: "Template not allowed" };
        }

        const callerData = options.allowSlugFallback === false
            ? pickSendEventData(options.event, options.data)
            : (options.data || {});

        return this.sendTemplatedEmail({
            slug: trigger.templateSlug,
            to: options.to,
            data: callerData,
            clientId: options.clientId,
            from: options.from
        });
    }

    /**
     * Send an email using a database template
     */
    static async sendTemplatedEmail(options: {
        slug: string,
        to: string | string[],
        data: Record<string, any>,
        from?: string,
        clientId?: number
    }) {
        const db = await getDb();
        const [template] = await db.select()
            .from(emailTemplates)
            .where(eq(emailTemplates.slug, options.slug))
            .limit(1);

        if (!template) {
            console.error(`[EmailService] Template not found: ${options.slug}`);
            return { success: false, error: 'Template not found' };
        }

        const data = buildEmailTemplateData(options.data, { appUrl: publicAppBaseUrl() });
        const subject = interpolateEmailTemplate(template.subject, data);
        const html = interpolateEmailTemplate(template.content, data);

        return this.send({
            to: options.to,
            subject,
            html,
            from: options.from,
            clientId: options.clientId
        });
    }

}
