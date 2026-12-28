import { ui } from "@/i18n/ui";

/** Shown when a page has no selected workspace. It does not load another client's data. */
export function WorkspaceRequiredNotice() {
  return (
    <div
      className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"
      data-testid="workspace-required"
    >
      <h2 className="text-lg font-semibold text-slate-800">{ui("noClientSelected2")}</h2>
      <p className="mt-2 text-sm text-slate-500">{ui("noClientSelectedPleaseSelectAClientWorkspace")}</p>
    </div>
  );
}
