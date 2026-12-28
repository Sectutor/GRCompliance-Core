import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, History, X, ChevronDown } from "lucide-react";
import { Button } from "@complianceos/ui/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@complianceos/ui/ui/dropdown-menu";
import {
  clearReturnAnchor,
  getRecentPages,
  getReturnAnchor,
  normalizePath,
  recordVisitedPage,
  subscribeNavHistory,
  type NavHistoryEntry,
  type ReturnAnchor,
} from "@/lib/navigationHistory";

interface GlobalReturnNavProps {
  fallbackTitle?: string;
}

export function GlobalReturnNav({ fallbackTitle }: GlobalReturnNavProps) {
  const [location, setLocation] = useLocation();
  const currentPath = normalizePath(location);
  const [anchor, setAnchor] = useState<ReturnAnchor | null>(() => getReturnAnchor());
  const [recentPages, setRecentPages] = useState<NavHistoryEntry[]>(() => getRecentPages());

  useEffect(() => {
    recordVisitedPage(location, fallbackTitle);
    setAnchor(getReturnAnchor());
    setRecentPages(getRecentPages());
  }, [location, fallbackTitle]);

  useEffect(() => {
    return subscribeNavHistory(() => {
      setAnchor(getReturnAnchor());
      setRecentPages(getRecentPages());
    });
  }, []);

  const otherRecent = recentPages.filter((p) => p.path !== currentPath).slice(0, 8);
  const showAnchor = Boolean(anchor && anchor.path !== currentPath);

  if (!showAnchor && otherRecent.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {showAnchor && anchor && (
        <div className="inline-flex items-center rounded-full border border-[#1C4D8D] bg-[#1C4D8D] text-white shadow-xs max-w-[260px] sm:max-w-[340px]">
          <button
            type="button"
            onClick={() => {
              const target = anchor.path;
              clearReturnAnchor();
              setLocation(target);
            }}
            className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 text-xs font-semibold hover:bg-[#163e73] rounded-l-full transition-colors truncate cursor-pointer"
            title={`Return to ${anchor.label}`}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-sky-200" />
            <span className="truncate">Return to {anchor.label}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              clearReturnAnchor();
            }}
            className="p-1 pr-2 text-sky-200 hover:text-white hover:bg-[#163e73] rounded-r-full transition-colors cursor-pointer"
            title="Dismiss return shortcut"
            aria-label="Dismiss return shortcut"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {otherRecent.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs font-semibold rounded-full bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100 hover:text-sky-900 gap-1 shrink-0 cursor-pointer"
              title="Jump back to a recently visited page"
            >
              <History className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden md:inline">Recent</span>
              <ChevronDown className="h-3 w-3 text-sky-600" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Recent Pages
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {otherRecent.map((entry) => (
              <DropdownMenuItem
                key={entry.path}
                onClick={() => setLocation(entry.path)}
                className="flex flex-col items-start gap-0.5 cursor-pointer py-2"
              >
                <span className="text-xs font-semibold text-foreground truncate w-full">
                  {entry.label}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono truncate w-full">
                  {entry.path}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
