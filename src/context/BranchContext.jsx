"use client";

/**
 * Top-bar branch switcher state.
 *
 * Options: "All branches" + the user's selectable branches (profile.selectable_branches;
 * SuperAdmin gets every active branch from the API). The choice is saved per user in
 * localStorage and sent on every API call as `x-branch-id` (see lib/api/axios.js), so
 * listings and dropdowns follow it without page changes. DashboardLayout keys the page on
 * `branchVersion`, so changing the branch reloads the screen's data.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  getSelectedBranchId as readSelected,
  setSelectedBranchId as writeSelected,
} from "@/lib/selectedBranchStorage";

const BranchContext = createContext({
  options: [],
  selectedBranchId: null,
  selectedBranch: null,
  setSelectedBranchId: () => {},
  branchVersion: "all",
  locked: false,
});

export function BranchProvider({ children }) {
  const { user } = useAuth() || {};
  const userId = user?.id ?? null;

  const options = useMemo(() => {
    const list = Array.isArray(user?.selectable_branches)
      ? user.selectable_branches
      : Array.isArray(user?.branches)
        ? user.branches
        : [];
    return list
      .filter((b) => b && Number.isInteger(Number(b.id)))
      .map((b) => ({ id: Number(b.id), name: b.name || `Branch #${b.id}` }));
  }, [user?.selectable_branches, user?.branches]);

  // Only one branch: it is always selected and the switcher is read-only.
  const locked = options.length === 1;

  // Start from the saved value so the first data load already uses it (no double fetch).
  const [selectedBranchId, setSelectedState] = useState(() => readSelected());

  // Re-check the saved choice once the user (and options) are known; drop stale values.
  useEffect(() => {
    if (userId == null) {
      setSelectedState(null);
      return;
    }
    const saved = readSelected(userId);
    // Profile not loaded with branches yet (e.g. old cached profile): keep the saved value.
    if (!options.length) {
      setSelectedState(null);
      return;
    }
    let next = saved;
    if (locked) next = options[0].id;
    else if (next != null && !options.some((o) => o.id === next)) next = null;
    if (next !== saved) writeSelected(userId, next);
    setSelectedState(next);
  }, [userId, options, locked]);

  const setSelectedBranchId = useCallback(
    (branchId) => {
      if (userId == null || locked) return;
      const n = Number(branchId);
      const next = Number.isInteger(n) && options.some((o) => o.id === n) ? n : null;
      writeSelected(userId, next);
      setSelectedState(next);
    },
    [userId, options, locked]
  );

  // Pages are keyed on this, so a change reloads the screen's data.
  const branchVersion = selectedBranchId ?? "all";

  const selectedBranch = useMemo(
    () => options.find((o) => o.id === selectedBranchId) || null,
    [options, selectedBranchId]
  );

  const value = useMemo(
    () => ({ options, selectedBranchId, selectedBranch, setSelectedBranchId, branchVersion, locked }),
    [options, selectedBranchId, selectedBranch, setSelectedBranchId, branchVersion, locked]
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export const useBranch = () => useContext(BranchContext);
