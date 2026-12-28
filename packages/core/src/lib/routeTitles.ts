/**
 * Header titles for routes that are not a sidebar match.
 * /profile is not in the menu. Settings paths are rewritten to
 * /clients/:id/settings when a workspace is selected, so the global
 * settings URLs otherwise fall through to the dashboard label.
 * Values are navigation-catalog keys.
 */
const SETTINGS_SEGMENT_KEYS: Record<string, string> = {
    security: "security",
    onboarding: "onboarding",
    users: "users",
    organization: "organization",
    invitations: "invitations",
    integrations: "integrations",
    license: "licenseplans",
    plugins: "plugins",
};

const SETTINGS_TAB_KEYS: Record<string, string> = {
    branding: "branding",
    nis2: "nis2",
    license: "license",
    "backup-restore": "backupRestore",
    billing: "billing",
    policy: "policies",
    team: "users",
    frameworks: "frameworksLibrary",
    automation: "workflows",
    integrations: "integrations",
};

/**
 * Top-bar title. Settings keep their own keys. Vendor concentration and a
 * vendor record are not sidebar items, so they must not fall through to Dashboard.
 */
export function headerRouteTitleKey(pathname: string, search = ""): string | null {
    const settings = settingsRouteTitleKey(pathname, search);
    if (settings) return settings;
    const path = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
    const withoutClient = path.replace(/^\/clients\/[^/]+/, "") || "/";
    if (withoutClient === "/vendors/concentration") return "doraConcentration";
    if (/^\/vendors\/\d+$/.test(withoutClient)) return "vendorDetail";
    return null;
}

export function settingsRouteTitleKey(pathname: string, search = ""): string | null {
    const [pathPart, pathQuery] = pathname.split("?");
    const path = (pathPart || "/").replace(/\/+$/, "") || "/";
    const params = new URLSearchParams(search || (pathQuery ? `?${pathQuery}` : ""));
    const tab = params.get("tab");
    const withoutClient = path.replace(/^\/clients\/[^/]+/, "") || "/";

    if (withoutClient === "/profile") return "profile";

    const isSettings = withoutClient === "/settings" || withoutClient.startsWith("/settings/");
    if (!isSettings) return null;

    const rest = withoutClient === "/settings" ? "" : withoutClient.slice("/settings/".length);
    const segment = rest.split("/").filter(Boolean)[0] ?? "";

    if (!segment) {
        if (tab && SETTINGS_TAB_KEYS[tab]) return SETTINGS_TAB_KEYS[tab];
        return path.startsWith("/clients/") ? "clientsettings" : "settings";
    }

    return SETTINGS_SEGMENT_KEYS[segment] ?? "settings";
}
