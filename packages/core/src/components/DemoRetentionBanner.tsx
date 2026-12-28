import { demoRetentionBannerText } from "../lib/demoRetentionPolicy";

/**
 * Non-dismissible notice for demo accounts. The date is the account's
 * demo_expires_at (or, on the signup form, today + the retention window).
 */
export default function DemoRetentionBanner({ deletesOn }: { deletesOn: Date | string }) {
    const date = new Date(deletesOn);
    if (Number.isNaN(date.getTime())) return null;
    return (
        <div
            role="status"
            className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-950"
        >
            {demoRetentionBannerText(date)}
        </div>
    );
}
