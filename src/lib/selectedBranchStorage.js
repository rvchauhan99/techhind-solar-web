// Top-bar branch switcher: the selected branch, saved per user in localStorage.
// The axios interceptor reads it on every request (header `x-branch-id`), so pages need no wiring.
import { getStoredProfile } from "@/lib/authStorage";

const KEY_PREFIX = "solar-selected-branch:";
export const ALL_BRANCHES = "all";

function keyFor(userId) {
  return userId != null ? `${KEY_PREFIX}${userId}` : null;
}

/** @returns {number|null} selected branch id, or null for "All branches". */
export function getSelectedBranchId(userId) {
  if (typeof window === "undefined") return null;
  const uid = userId ?? getStoredProfile()?.id;
  const key = keyFor(uid);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    const n = Number(raw);
    return raw && raw !== ALL_BRANCHES && Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function setSelectedBranchId(userId, branchId) {
  if (typeof window === "undefined") return;
  const key = keyFor(userId);
  if (!key) return;
  try {
    const n = Number(branchId);
    localStorage.setItem(key, Number.isInteger(n) && n > 0 ? String(n) : ALL_BRANCHES);
  } catch {
    /* storage full / blocked: selection just won't persist */
  }
}

export function clearSelectedBranches() {
  if (typeof window === "undefined") return;
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
