"use client";

/**
 * "Needs action" count badges for sidebar items.
 *
 * Each counter calls the SAME list API the screen uses (limit 1) and reads its total, so the number
 * respects the user's own visibility rules (listing criteria, warehouses, my-team…). A counter only runs
 * when the user has a real read grant on every route the backend checks (`gate`), and uses
 * `_silent403` so a permission miss can never redirect to Access Denied.
 */
import { useEffect, useMemo, useState } from "react";
import apiClient from "@/services/apiClient";
import { normalizePath } from "@/lib/permissionUtils";

const REFRESH_MS = 120000;

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Total from any of the list response shapes used across the API. */
export function readTotal(body) {
  const d = body ?? {};
  const candidates = [
    d?.result?.meta?.total,
    d?.meta?.total,
    d?.result?.pagination?.total,
    d?.pagination?.total,
    d?.result?.total,
    d?.total,
    d?.data?.meta?.total,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (c != null && Number.isFinite(n)) return n;
  }
  if (Array.isArray(d?.result)) return d.result.length;
  if (Array.isArray(d)) return d.length;
  return null;
}

const get = (url, params) =>
  apiClient.get(url, { params, _silent403: true }).then((r) => r.data);
const total = (url, params) => get(url, params).then(readTotal);
const sum = (url, statuses, extra = {}) =>
  Promise.all(statuses.map((status) => total(url, { ...extra, status, limit: 1 }))).then((ns) =>
    ns.reduce((a, n) => a + (n || 0), 0)
  );

/** route (menu item) → { gate: routes needing real read access, load } */
const COUNTERS = [
  { route: "/marketing-lead-followup", load: () => total("/marketing-lead-followup", { reminder_view: "today", page: 1, limit: 1 }) },
  { route: "/followup", load: () => total("/followup", { followup_next_reminder_from: today(), followup_next_reminder_to: today(), page: 1, limit: 1 }) },
  { route: "/quotation/manager-approval", gate: ["/quotation"], load: () => total("/quotation", { approval_status: "Pending Approval", include_converted: true, page: 1, limit: 1 }) },
  { route: "/b2b-lead-followup", load: () => total("/b2b-lead-followup", { reminder_view: "today", page: 1, limit: 1 }) },
  { route: "/order", load: () => total("/order", { status: "pending", page: 1, limit: 1 }) },
  { route: "/confirm-orders", load: () => total("/confirm-orders", { page: 1, limit: 1 }) },
  { route: "/document-audit", load: () => total("/document-audit", { status: "pending", page: 1, limit: 1 }) },
  { route: "/installation/manager-approval", load: () => total("/order/fabrication-installation", { tab: "installation_pending_approval" }) },
  { route: "/payment-outstanding", load: () => total("/payment-outstanding", { page: 1, limit: 1 }) },
  { route: "/commission-settlements/pending", gate: ["/commission-settlements"], load: () => total("/commission-settlements", { status: "pending_approval", page: 1, limit: 1 }) },
  { route: "/commission-settlements/payout-approval", gate: ["/commission-settlements"], load: () => total("/commission-settlements/payout", { status: "pending_approval", page: 1, limit: 1 }) },
  { route: "/service/tickets", load: () => total("/service-tickets", { status: "open", page: 1, limit: 1 }) },
  { route: "/service/my-tickets", load: () => total("/service-tickets", { my_tickets_only: true, status: "assigned", page: 1, limit: 1 }) },
  { route: "/hrms/attendance-requests", load: () => sum("/hrms/attendance-requests", ["pending_l1", "pending_l2"]) },
  { route: "/hrms/leaves", load: () => sum("/hrms/leaves", ["pending_l1", "pending_l2"]) },
  {
    route: "/hrms/compensatory",
    load: () =>
      get("/hrms/compensatory", { status: "pending", limit: 1 }).then((b) => {
        const s = b?.result?.summary?.pending ?? b?.summary?.pending;
        return s != null ? Number(s) : readTotal(b);
      }),
  },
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

/** @returns {Record<string, number>} counts keyed by normalized route */
export default function useNavCounts(modules, enabled = true) {
  const [counts, setCounts] = useState({});
  const readable = useMemo(() => readableRoutes(modules), [modules]);
  const active = useMemo(
    () =>
      COUNTERS.filter(
        (c) => readable.has(normalizePath(c.route)) && (c.gate || []).every((g) => readable.has(normalizePath(g)))
      ),
    [readable]
  );
  const activeKey = active.map((c) => c.route).join("|");

  useEffect(() => {
    if (!enabled || !active.length) {
      setCounts({});
      return undefined;
    }
    let cancelled = false;
    let inFlight = false; // per effect run, so a restarted effect never waits on a cancelled load
    const run = async (force = false) => {
      if (inFlight || (!force && typeof document !== "undefined" && document.hidden)) return;
      inFlight = true;
      try {
        const results = await Promise.allSettled(active.map((c) => c.load()));
        if (cancelled) return;
        const next = {};
        results.forEach((r, i) => {
          if (r.status === "fulfilled" && Number.isFinite(r.value)) next[normalizePath(active[i].route)] = r.value;
        });
        setCounts(next);
      } finally {
        inFlight = false;
      }
    };
    run(true); // first load always runs; periodic refresh pauses while the tab is hidden
    const timer = setInterval(run, REFRESH_MS);
    const onFocus = () => run();
    const onVisible = () => !document.hidden && run();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, enabled]);

  return counts;
}
