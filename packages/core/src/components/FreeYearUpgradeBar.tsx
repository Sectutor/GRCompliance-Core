import { useEffect, useState } from "react";

import { ui } from "@/i18n/ui";
type Notice = { show?: boolean; message?: string };

/**
 * Quiet in-app note shown about a month before the next free-year price step.
 * The key is the one this browser received from the free-year sign-up.
 */
export default function FreeYearUpgradeBar() {
    const [message, setMessage] = useState("");

    useEffect(() => {
        let key = "";
        try {
            key = localStorage.getItem("grc-free-year-key") || "";
        } catch {
            key = "";
        }
        if (!key) return;
        const controller = new AbortController();
        fetch(`/api/license/free-year/${encodeURIComponent(key)}/notice`, { signal: controller.signal })
            .then((response) => (response.ok ? response.json() : null))
            .then((body: Notice | null) => {
                if (body?.show && body.message) setMessage(body.message);
            })
            .catch(() => {});
        return () => controller.abort();
    }, []);

    if (!message) return null;

    return (
        <div className="mx-4 mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 md:mx-8" data-testid="free-year-notice">
            <p>{message}</p>
            <a className="mt-2 inline-flex font-semibold text-slate-900 underline" href="/upgrade">{ui("upgradeNow")}</a>
        </div>
    );
}
