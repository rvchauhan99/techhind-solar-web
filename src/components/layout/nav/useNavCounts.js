"use client";

/**
 * "Needs action" count badges for sidebar items.
 *
 * All counts come from ONE call, GET /nav-counts. The API applies each screen's own permission and
 * visibility rules, so a badge equals the total on that screen.
 *
 * This runs on every page, so it must stay cheap:
 * - the last result is kept in localStorage per user + branch and shared by all tabs,
 * - it is refreshed only when older than REFRESH_MS (page load, focus and timer all use that check),
 * - the call waits until the page's own requests have had time to go first.
 * To add a badge: add the route here and its counter in the API (modules/navCounts).
 */
import { useEffect, useMemo, useState } from "react";
import apiClient from "@/services/apiClient";
import { normalizePath } from "@/lib/permissionUtils";

const REFRESH_MS = 5 * 60 * 1000;
const CHECK_MS = 60 * 1000;
const START_DELAY_MS = 3000;
const CACHE_PREFIX = "solar-nav-counts:";

/** Menu items with a badge. `gate`: another route whose read access the count also needs. */
const COUNTERS = [
  { route: "/marketing-lead-followup" },
  { route: "/followup" },
  { route: "/quotation/manager-approval", gate: "/quotation" },
  { route: "/b2b-lead-followup" },
  { route: "/order" },
  { route: "/confirm-orders" },
  { route: "/document-audit" },
  { route: "/installation/manager-approval" },
  { route: "/payment-outstanding" },
  { route: "/commission-settlements/pending" },
  { route: "/commission-settlements/payout-approval" },
  { route: "/service/tickets" },
  { route: "/service/my-tickets" },
  { route: "/hrms/attendance-requests" },
  { route: "/hrms/leaves" },
  { route: "/hrms/compensatory" },
];

/** Routes the user can really read (own role_modules row, not a display-only menu group). */
function readableRoutes(modules) {
  const out = new Set();
  const walk = (nodes) => {
    for (const m of nodes || []) {
      if (m?.route && !m.nav_only && m.can_read !== false) out.add(normalizePath(m.route));
      walk(m?.submodules);
    }
  };
  walk(modules);
  return out;
}

/** Saved result: { at: last attempt, routes, counts }. Ignored when the user's badge list changed. */
function readCache(key, routes) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    return saved?.routes === routes && saved.counts ? saved : null;
  } catch {
    return null;
  }
}

function writeCache(key, entry) {
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    /* storage full / blocked: the in-memory copy still limits refreshes in this tab */
  }
}

/** @returns {Record<string, number>} counts keyed by normalized route */
export default function useNavCounts({ userId, modules, branchId }) {
  const [counts, setCounts] = useState({});
  const readable = useMemo(() => readableRoutes(modules), [modules]);
  const routes = useMemo(
    () =>
      COUNTERS.filter((c) => readable.has(c.route) && (!c.gate || readable.has(c.gate)))
        .map((c) => c.route)
        .join(","),
    [readable]
  );

  useEffect(() => {
    if (userId == null || !routes) {
      setCounts({});
      return undefined;
    }
    const key = `${CACHE_PREFIX}${userId}:${branchId ?? "all"}`;
    let cancelled = false;
    let inFlight = false;
    let last = null;

    // Newest of this tab's copy and the one another tab may have saved.
    const latest = () => {
      const saved = readCache(key, routes);
      if (saved && saved.at > (last?.at ?? 0)) {
        last = saved;
        setCounts(saved.counts);
      }
      return last;
    };

    const refreshIfOld = async () => {
      if (cancelled || inFlight || document.hidden) return;
      const age = Date.now() - (latest()?.at ?? 0);
      if (age >= 0 && age < REFRESH_MS) return;
      inFlight = true;
      let next = last?.counts ?? {};
      try {
        const res = await apiClient.get("/nav-counts", {
          params: { routes },
          headers: { "x-branch-id": String(branchId ?? "all") }, // match `key` even if another tab switched branch
          _silent403: true,
        });
        next = res.data?.result ?? {};
      } catch {
        /* keep the last numbers; the next attempt waits a full interval */
      } finally {
        inFlight = false;
      }
      if (cancelled) return;
      last = { at: Date.now(), routes, counts: next };
      writeCache(key, last);
      setCounts(next);
    };

    if (!latest()) setCounts({}); // e.g. first visit to this branch: never show another branch's numbers
    const start = setTimeout(refreshIfOld, START_DELAY_MS);
    const timer = setInterval(refreshIfOld, CHECK_MS);
    window.addEventListener("focus", refreshIfOld);
    document.addEventListener("visibilitychange", refreshIfOld);
    return () => {
      cancelled = true;
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("focus", refreshIfOld);
      document.removeEventListener("visibilitychange", refreshIfOld);
    };
  }, [userId, branchId, routes]);

  return counts;
}
