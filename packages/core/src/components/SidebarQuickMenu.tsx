import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Pin, Star, X, Zap } from "lucide-react";
import {
  getQuickMenuItems,
  normalizePath,
  removeQuickMenuItem,
  subscribeNavHistory,
  toggleQuickMenuPin,
  type QuickMenuItem,
} from "@/lib/navigationHistory";

interface SidebarQuickMenuProps {
  location: string;
  setLocation: (path: string) => void;
  isCollapsed: boolean;
  hidden?: boolean;
}

export function SidebarQuickMenu({
  location,
  setLocation,
  isCollapsed,
  hidden = false,
}: SidebarQuickMenuProps) {
  const [open, setOpen] = useState(true);
  const [items, setItems] = useState<QuickMenuItem[]>(() => getQuickMenuItems(6, location));
  const currentPath = normalizePath(location);

  useEffect(() => {
    setItems(getQuickMenuItems(6, location));
    return subscribeNavHistory(() => {
      setItems(getQuickMenuItems(6, location));
    });
  }, [location]);

  if (isCollapsed || hidden || items.length === 0) return null;

  const isCurrentPinned = items.some((item) => item.path === currentPath && item.pinned);

  return (
    <div className="px-3 pb-2 border-b border-white/10">
      <div className="flex items-center justify-between py-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300/90 hover:text-sky-200 transition-colors cursor-pointer"
        >
          <Zap className="h-3.5 w-3.5 text-amber-400" />
          <span>Quick Menu</span>
          {open ? (
            <ChevronDown className="h-3 w-3 opacity-70" />
          ) : (
            <ChevronRight className="h-3 w-3 opacity-70" />
          )}
        </button>
        <button
          type="button"
          onClick={() => toggleQuickMenuPin(currentPath)}
          title={isCurrentPinned ? "Unpin current page" : "Pin current page to Quick Menu"}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
            isCurrentPinned
              ? "bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
              : "text-slate-400 hover:text-white hover:bg-white/10"
          }`}
        >
          <Pin className="h-2.5 w-2.5" />
          <span>{isCurrentPinned ? "Pinned" : "Pin"}</span>
        </button>
      </div>

      {open && (
        <ul className="space-y-0.5 mt-0.5">
          {items.map((item) => {
            const isActive = item.path === currentPath;
            return (
              <li
                key={item.path}
                className={`group flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs transition-colors ${
                  isActive
                    ? "bg-sky-500/20 text-white font-semibold"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setLocation(item.path)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  title={`${item.label} (${item.visitCount} visit${item.visitCount === 1 ? "" : "s"})`}
                >
                  <Star
                    className={`h-3 w-3 shrink-0 ${
                      item.pinned ? "text-amber-400 fill-amber-400" : "text-slate-500"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleQuickMenuPin(item.path, item.label);
                    }}
                    title={item.pinned ? "Unpin" : "Pin to top"}
                    className="p-0.5 rounded text-slate-400 hover:text-amber-300 cursor-pointer"
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeQuickMenuItem(item.path);
                    }}
                    title="Remove from Quick Menu"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
