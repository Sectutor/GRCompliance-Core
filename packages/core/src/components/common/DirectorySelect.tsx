import React, { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@complianceos/ui/ui/select";
import { trpc } from "@/lib/trpc";
import {
  COMMON_VENDOR_OPTIONS,
  DEPARTMENT_OPTIONS,
  ENVIRONMENT_LOCATION_OPTIONS,
} from "@/lib/formOptions";
import { cn } from "@/lib/utils";

export type DirectorySelectMode =
  | "person"
  | "department"
  | "ownerOrDepartment"
  | "vendor"
  | "location";

interface DirectorySelectProps {
  clientId: number;
  mode: DirectorySelectMode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
}

/**
 * Reusable data-backed dropdown for People, Departments, Vendors/Companies, and Locations.
 * Pulls live records from the organization's directory (stakeholders, vendors, assets)
 * merged with standardized enterprise defaults so users pick consistent values instead of
 * typing inconsistent free text. Preserves any legacy value already saved on a record.
 */
export function DirectorySelect({
  clientId,
  mode,
  value,
  onChange,
  placeholder,
  className,
  disabled,
  id,
}: DirectorySelectProps) {
  const needsPeople = mode === "person" || mode === "department" || mode === "ownerOrDepartment";
  const needsVendors = mode === "vendor";
  const needsAssets = mode === "location" || mode === "vendor";

  const { data: stakeholders } = trpc.risks.getStakeholders.useQuery(
    { clientId },
    { enabled: clientId > 0 && needsPeople, staleTime: 60_000 }
  );

  const { data: workspaceUsers } = trpc.clients.getUsers.useQuery(
    { clientId },
    { enabled: clientId > 0 && needsPeople, staleTime: 60_000 }
  );

  const { data: vendors } = trpc.vendors.list.useQuery(
    { clientId },
    { enabled: clientId > 0 && needsVendors, staleTime: 60_000 }
  );

  const { data: assets } = trpc.risks.getAssets.useQuery(
    { clientId },
    { enabled: clientId > 0 && needsAssets, staleTime: 60_000 }
  );

  const { primaryGroup, secondaryGroup, allValues } = useMemo(() => {
    const dedupe = (items: string[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of items) {
        const s = raw.trim();
        if (!s) continue;
        const key = s.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
      }
      return out;
    };

    const peopleList: string[] = [];
    const orgDepartments: string[] = [];

    if (Array.isArray(stakeholders)) {
      for (const s of stakeholders as any[]) {
        const fullName = `${s.firstName || ""} ${s.lastName || ""}`.trim();
        const label = fullName || s.name || s.email || "";
        if (label) {
          const suffix = s.jobTitle || s.role;
          peopleList.push(suffix ? `${label} (${suffix})` : label);
        }
        if (s.department && String(s.department).trim()) {
          orgDepartments.push(String(s.department).trim());
        }
      }
    }

    if (Array.isArray(workspaceUsers)) {
      for (const u of workspaceUsers as any[]) {
        const name = (u.user?.name || u.name || "").trim();
        const email = (u.user?.email || u.email || "").trim();
        const role = (u.role || "").trim();
        const label = name || email;
        if (label) {
          peopleList.push(role ? `${label} (${role})` : label);
        }
      }
    }

    if (mode === "person") {
      const people = dedupe(peopleList);
      return {
        primaryGroup: { label: "Organization People", items: people },
        secondaryGroup:
          people.length === 0
            ? { label: "Standard Roles / Departments", items: [...DEPARTMENT_OPTIONS] }
            : null,
        allValues: dedupe([...people, ...(people.length === 0 ? DEPARTMENT_OPTIONS : [])]),
      };
    }

    if (mode === "department") {
      const depts = dedupe([...orgDepartments, ...DEPARTMENT_OPTIONS]);
      return {
        primaryGroup: { label: "Departments", items: depts },
        secondaryGroup: null,
        allValues: depts,
      };
    }

    if (mode === "ownerOrDepartment") {
      const people = dedupe(peopleList);
      const depts = dedupe([...orgDepartments, ...DEPARTMENT_OPTIONS]);
      return {
        primaryGroup: { label: "People / Owners", items: people },
        secondaryGroup: { label: "Departments", items: depts },
        allValues: dedupe([...people, ...depts]),
      };
    }

    if (mode === "vendor") {
      const orgVendors = Array.isArray(vendors)
        ? (vendors as any[]).map((v) => String(v.name || "").trim()).filter(Boolean)
        : [];
      const assetVendors = Array.isArray(assets)
        ? (assets as any[]).map((a) => String(a.vendor || "").trim()).filter(Boolean)
        : [];
      const existing = dedupe([...orgVendors, ...assetVendors]);
      const defaults = dedupe([...COMMON_VENDOR_OPTIONS]).filter(
        (d) => !existing.some((e) => e.toLowerCase() === d.toLowerCase())
      );
      return {
        primaryGroup: { label: "Registered Vendors / Companies", items: existing },
        secondaryGroup: { label: "Common Enterprise Vendors", items: defaults },
        allValues: dedupe([...existing, ...defaults]),
      };
    }

    // mode === "location"
    const existingLocs = Array.isArray(assets)
      ? dedupe((assets as any[]).map((a) => String(a.location || "").trim()).filter(Boolean))
      : [];
    const defaultLocs = dedupe([...ENVIRONMENT_LOCATION_OPTIONS]).filter(
      (d) => !existingLocs.some((e) => e.toLowerCase() === d.toLowerCase())
    );
    return {
      primaryGroup: { label: "Existing Locations / Environments", items: existingLocs },
      secondaryGroup: { label: "Standard Environments", items: defaultLocs },
      allValues: dedupe([...existingLocs, ...defaultLocs]),
    };
  }, [mode, stakeholders, vendors, assets]);

  const trimmedValue = (value || "").trim();
  const hasLegacyCustomValue =
    trimmedValue.length > 0 &&
    !allValues.some((opt) => opt.toLowerCase() === trimmedValue.toLowerCase());

  const defaultPlaceholder =
    mode === "person"
      ? "Select person / owner..."
      : mode === "department"
        ? "Select department..."
        : mode === "ownerOrDepartment"
          ? "Select owner or department..."
          : mode === "vendor"
            ? "Select vendor / company..."
            : "Select location / environment...";

  return (
    <Select
      value={trimmedValue || undefined}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        className={cn("w-full bg-background border-border text-foreground", className)}
      >
        <SelectValue placeholder={placeholder || defaultPlaceholder} />
      </SelectTrigger>
      <SelectContent className="max-h-72 bg-popover text-popover-foreground border-border">
        {hasLegacyCustomValue && (
          <SelectGroup>
            <SelectLabel>Current Value</SelectLabel>
            <SelectItem value={trimmedValue}>{trimmedValue}</SelectItem>
          </SelectGroup>
        )}
        {primaryGroup.items.length > 0 && (
          <SelectGroup>
            <SelectLabel>{primaryGroup.label}</SelectLabel>
            {primaryGroup.items.map((item) => (
              <SelectItem key={`p-${item}`} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
        {secondaryGroup && secondaryGroup.items.length > 0 && (
          <SelectGroup>
            <SelectLabel>{secondaryGroup.label}</SelectLabel>
            {secondaryGroup.items.map((item) => (
              <SelectItem key={`s-${item}`} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  );
}
