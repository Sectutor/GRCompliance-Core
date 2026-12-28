import React, { useEffect, useState } from "react";
import { SlidersHorizontal, Check, EyeOff, Eye, Sparkles } from "lucide-react";
import { Button } from "@complianceos/ui/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@complianceos/ui/ui/popover";
import { Badge } from "@complianceos/ui/ui/badge";
import {
  ALL_DOMAIN_MODULES,
  WORKSPACE_PERSONAS,
  loadWorkspaceUxPreferences,
  saveWorkspaceUxPreferences,
  subscribeWorkspaceUxPreferences,
  type DomainModuleKey,
  type WorkspacePersonaId,
  type WorkspaceUxPreferences,
} from "@/lib/persona/workspacePersona";

export function PersonaSwitcher({ clientId }: { clientId: number }) {
  const [prefs, setPrefs] = useState<WorkspaceUxPreferences>(() =>
    loadWorkspaceUxPreferences(clientId),
  );

  useEffect(() => {
    setPrefs(loadWorkspaceUxPreferences(clientId));
    return subscribeWorkspaceUxPreferences(() => {
      setPrefs(loadWorkspaceUxPreferences(clientId));
    });
  }, [clientId]);

  const setPersona = (persona: WorkspacePersonaId) => {
    const next: WorkspaceUxPreferences = { ...prefs, persona };
    setPrefs(next);
    saveWorkspaceUxPreferences(clientId, next);
  };

  const toggleModule = (modKey: DomainModuleKey) => {
    const exists = prefs.hiddenModules.includes(modKey);
    const hiddenModules = exists
      ? prefs.hiddenModules.filter((k) => k !== modKey)
      : [...prefs.hiddenModules, modKey];
    const next: WorkspaceUxPreferences = { ...prefs, hiddenModules };
    setPrefs(next);
    saveWorkspaceUxPreferences(clientId, next);
  };

  const activeDef = WORKSPACE_PERSONAS[prefs.persona];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs font-medium"
          title="Switch role-based workspace view and visible compliance modules"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{activeDef.shortLabel} View</span>
          {prefs.hiddenModules.length > 0 && (
            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
              -{prefs.hiddenModules.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="end">
        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Role-Based Workspace View
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Collapse navigation to what your role needs right now.
            </p>
          </div>

          <div className="space-y-1">
            {(Object.keys(WORKSPACE_PERSONAS) as WorkspacePersonaId[]).map((id) => {
              const def = WORKSPACE_PERSONAS[id];
              const selected = prefs.persona === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPersona(id)}
                  className={`w-full text-left rounded-md px-2.5 py-2 text-xs transition-colors border ${
                    selected
                      ? "bg-primary/10 border-primary/40 text-foreground"
                      : "border-transparent hover:bg-muted/60 text-muted-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between font-medium text-foreground">
                    <span>{def.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <div className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                    {def.description}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t pt-2.5">
            <div className="text-xs font-semibold text-foreground mb-1.5">
              Visible Domain Modules
            </div>
            <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto pr-1">
              {ALL_DOMAIN_MODULES.map((mod) => {
                const hidden = prefs.hiddenModules.includes(mod.key);
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => toggleModule(mod.key)}
                    className="flex items-center justify-between rounded px-2 py-1 text-[11px] hover:bg-muted/60 transition-colors"
                  >
                    <span className={hidden ? "line-through text-muted-foreground" : "text-foreground"}>
                      {mod.label}
                    </span>
                    {hidden ? (
                      <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
