/**
 * System SMTP settings from the process environment.
 *
 * Names are exactly SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM,
 * and SMTP_SECURE. When SMTP_HOST is set, SMTP is the system transport even
 * if RESEND_API_KEY or SENDGRID_API_KEY is also set.
 *
 * SMTP_SECURE unset means implicit TLS only on port 465. On port 587 it means
 * secure: false and STARTTLS required. Do not log the returned values.
 */

export type SystemTransport = "smtp" | "sendgrid" | "resend" | "none";

export type ParsedMailbox = {
    name?: string;
    address: string;
    formatted: string;
};

export type SmtpTls = {
    secure: boolean;
    requireTLS: boolean;
};

const SECRET_KEYS = ["SMTP_PASS", "SMTP_USER", "SMTP_HOST", "SMTP_FROM", "RESEND_API_KEY", "SENDGRID_API_KEY"] as const;

export function resolveSystemTransport(env: NodeJS.ProcessEnv = process.env): SystemTransport {
    if ((env.SMTP_HOST || "").trim()) return "smtp";
    if ((env.SENDGRID_API_KEY || "").trim()) return "sendgrid";
    if ((env.RESEND_API_KEY || "").trim()) return "resend";
    return "none";
}

export function smtpPort(env: NodeJS.ProcessEnv = process.env): number {
    const parsed = Number((env.SMTP_PORT || "").trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 587;
}

/** Missing SMTP_SECURE is false on 587, with STARTTLS required. */
export function smtpTls(env: NodeJS.ProcessEnv = process.env): SmtpTls {
    const port = smtpPort(env);
    const flag = (env.SMTP_SECURE ?? "").trim().toLowerCase();
    if (flag === "true" || flag === "1") return { secure: true, requireTLS: false };
    if (flag === "false" || flag === "0" || flag === "") {
        return { secure: port === 465 && flag === "", requireTLS: port === 587 };
    }
    return { secure: false, requireTLS: port === 587 };
}

export function parseSmtpFrom(raw: string | null | undefined): ParsedMailbox | null {
    const value = (raw || "").trim();
    if (!value) return null;
    const display = value.match(/^(?:"([^"]*)"|([^<]*?))?\s*<([^<>\s]+)>\s*$/);
    if (display) {
        const name = (display[1] ?? display[2] ?? "").trim();
        const address = display[3].trim();
        if (!address.includes("@")) return null;
        return { name: name || undefined, address, formatted: name ? formatMailbox(name, address) : address };
    }
    if (value.includes("@") && !/\s/.test(value)) {
        return { address: value, formatted: value };
    }
    return null;
}

export function formatMailbox(name: string, address: string): string {
    const quoted = /[",<>]/.test(name) ? `"${name.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : name;
    return `${quoted} <${address}>`;
}

export function smtpFromAddress(env: NodeJS.ProcessEnv = process.env, override?: string | null): string {
    const chosen = (override || "").trim() || (env.SMTP_FROM || "").trim();
    const parsed = parseSmtpFrom(chosen);
    if (parsed) return parsed.formatted;
    return chosen || "system@compliance-os.com";
}

/** Nodemailer options. Callers must not log this object. */
export function smtpTransportOptions(env: NodeJS.ProcessEnv = process.env): {
    host: string;
    port: number;
    secure: boolean;
    requireTLS: boolean;
    auth: { user: string; pass: string };
} {
    const tls = smtpTls(env);
    return {
        host: (env.SMTP_HOST || "").trim(),
        port: smtpPort(env),
        secure: tls.secure,
        requireTLS: tls.requireTLS,
        auth: {
            user: env.SMTP_USER || "",
            pass: env.SMTP_PASS || "",
        },
    };
}

export function redactSmtpSecrets(text: string, env: NodeJS.ProcessEnv = process.env): string {
    let out = text;
    for (const key of SECRET_KEYS) {
        const value = env[key];
        if (value && value.length >= 3) out = out.split(value).join("[redacted]");
    }
    return out;
}
