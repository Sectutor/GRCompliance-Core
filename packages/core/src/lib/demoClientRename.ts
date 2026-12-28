import { DEMO_TEMPLATE_CLIENT_ID, DEMO_TEMPLATE_DEPLOYMENT_TYPE, DEMO_TEMPLATE_NOTE_PREFIX, isDemoTemplateRow } from "../server/demoWorkspaceInstall";

/** Name shown for the shared demo workspace. */
export const DEMO_CLIENT_DISPLAY_NAME = "Brambleworth Parcel Co.";

/** Previous shared-template name. The rename matches this string exactly. */
export const PREVIOUS_DEMO_CLIENT_NAME = "LaTorre LTD";

/**
 * Exact names the hosted template may still have stored.
 * These strings exist only so startup can find that one row.
 */
export const LEGACY_DEMO_CLIENT_NAMES = [PREVIOUS_DEMO_CLIENT_NAME, "Northline Parcel Co."] as const;

/** Address domain stored by an earlier demo boot. Startup rewrites it on the template only. */
export const LEGACY_DEMO_EMAIL_DOMAIN = "@northline.example";

/** Fictional address domain for the shared demo workspace. */
export const DEMO_CLIENT_EMAIL_DOMAIN = "@brambleworth.example";

/** Rewrites a stored legacy demo address. Any other address is unchanged. */
export function fictionalDemoEmail(email: string): string {
    return email.split(LEGACY_DEMO_EMAIL_DOMAIN).join(DEMO_CLIENT_EMAIL_DOMAIN);
}

export type DemoClientRenameInput = {
    /** Baked product edition. Self-hosted never renames. */
    edition: "hosted" | "self-hosted";
    /** process.env.DEMO_INSTANCE === "true". */
    demoInstance: boolean;
    clientId: number;
    name: string | null;
    deploymentType: string | null;
    notes: string | null;
};

/**
 * True only for the hosted demo's shared template, and only while its name
 * is still the previous demo name. A self-hosted install is refused even
 * when DEMO_INSTANCE is set and client 7 carries the old name.
 * The template marker or DEMO_INSTANCE must identify the demo, and the row
 * must still be the marked template client.
 */
/** Hosted marked template, whatever its current display name is. */
export function demoTemplateRewriteAllowed(input: DemoClientRenameInput): boolean {
    if (input.edition === "self-hosted") return false;
    if (input.clientId !== DEMO_TEMPLATE_CLIENT_ID) return false;
    const marked = isDemoTemplateRow({
        deployment_type: input.deploymentType,
        notes: input.notes,
    });
    if (!marked) return false;
    return input.demoInstance || marked;
}

export function demoClientRenameAllowed(input: DemoClientRenameInput): boolean {
    if (!demoTemplateRewriteAllowed(input)) return false;
    return LEGACY_DEMO_CLIENT_NAMES.includes(input.name as (typeof LEGACY_DEMO_CLIENT_NAMES)[number]);
}

export function demoClientRenameSql(previousName: string = PREVIOUS_DEMO_CLIENT_NAME): {
    name: string;
    previousName: string;
    clientId: number;
    deploymentType: string;
    notePrefix: string;
    legacyEmailDomain: string;
    emailDomain: string;
} {
    return {
        name: DEMO_CLIENT_DISPLAY_NAME,
        previousName,
        clientId: DEMO_TEMPLATE_CLIENT_ID,
        deploymentType: DEMO_TEMPLATE_DEPLOYMENT_TYPE,
        notePrefix: `${DEMO_TEMPLATE_NOTE_PREFIX}%`,
        legacyEmailDomain: LEGACY_DEMO_EMAIL_DOMAIN,
        emailDomain: DEMO_CLIENT_EMAIL_DOMAIN,
    };
}
