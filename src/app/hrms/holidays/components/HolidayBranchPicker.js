"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import FormField from "@/components/common/FormField";
import MultiSelect from "@/components/common/MultiSelect";
import Select, { MenuItem } from "@/components/common/Select";

export const ALL_BRANCHES = "all";
export const CHOSEN_BRANCHES = "chosen";

/** Error text when "Selected branches" is on but none is chosen, else null. */
export const branchScopeError = (scope, branchIds) =>
  scope === CHOSEN_BRANCHES && !branchIds.length ? "Select at least one branch" : null;

/** What the API expects: an empty list means all branches. */
export const branchIdsPayload = (scope, branchIds) =>
  scope === CHOSEN_BRANCHES ? branchIds.map(Number) : [];

/**
 * "Applies to" of a holiday: all branches, or chosen ones. A state button adds all its branches.
 *
 * @param {Array<{id:number,name:string,state:string,is_active:boolean}>} branches
 * @param {"all"|"chosen"} scope
 * @param {number[]} branchIds
 * @param {function({scope: string, branchIds: number[]}): void} onChange
 */
export default function HolidayBranchPicker({
  branches = [],
  scope = ALL_BRANCHES,
  branchIds = [],
  onChange,
  error = null,
  disabled = false,
}) {
  const usable = useMemo(
    () => branches.filter((b) => b.is_active || branchIds.includes(b.id)),
    [branches, branchIds]
  );
  const options = useMemo(
    () => usable.map((b) => ({ value: b.id, label: b.state ? `${b.name} (${b.state})` : b.name })),
    [usable]
  );
  const states = useMemo(() => {
    const map = new Map();
    for (const b of usable) {
      if (!b.state || !b.is_active) continue;
      const key = b.state.toLowerCase();
      if (!map.has(key)) map.set(key, { label: b.state, ids: [] });
      map.get(key).ids.push(b.id);
    }
    return [...map.values()];
  }, [usable]);

  return (
    <>
      <FormField>
        <Select
          label="Applies to"
          name="branch_scope"
          value={scope}
          onChange={(e) => onChange?.({ scope: e.target.value || ALL_BRANCHES, branchIds })}
          disabled={disabled}
        >
          <MenuItem value={ALL_BRANCHES}>All branches</MenuItem>
          <MenuItem value={CHOSEN_BRANCHES}>Selected branches</MenuItem>
        </Select>
      </FormField>
      {scope === CHOSEN_BRANCHES && (
        <FormField className="sm:col-span-2">
          <MultiSelect
            label="Branches"
            name="branch_ids"
            options={options}
            value={branchIds}
            onChange={(e) => onChange?.({ scope, branchIds: e.target.value.map(Number) })}
            placeholder="Select branches"
            searchable
            required
            disabled={disabled}
            error={!!error}
            helperText={error}
          />
          {states.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Add a whole state:</span>
              {states.map((s) => (
                <Button
                  key={s.label}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || s.ids.every((id) => branchIds.includes(id))}
                  onClick={() => onChange?.({ scope, branchIds: [...new Set([...branchIds, ...s.ids])] })}
                >
                  {s.label} ({s.ids.length})
                </Button>
              ))}
            </div>
          )}
        </FormField>
      )}
    </>
  );
}
