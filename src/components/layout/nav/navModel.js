/**
 * Turns the /auth/profile module tree (user.modules) into the dual-rail menu model:
 *   domains (rail icons) → groups (panel sections) → items (links).
 * Design: docs/design/navigation-redesign/idea-A-dual-rail-context-panel.html
 *
 * Fully data-driven — any tree shape works:
 * - root with children → rail domain; root without children (orphan / new module) → "More" domain
 * - domain child with children → group; domain child without children → "General" group
 * - a domain child whose children are ALL containers (e.g. `hrms` inside People & Field) is a
 *   pass-through: its children become the groups
 * - deeper levels are flattened into their group ("Sub › Screen")
 * - containers (nodes with children) are never links, matching the previous accordion
 * - CROSS_LINKS also list a screen in a second group (e.g. dashboards under Home, reports under
 *   Reports) — only when the user already has that screen, so permissions never widen.
 */
import { findBestMatchingRoute, normalizePath } from "@/lib/permissionUtils";

export const MORE_DOMAIN_KEY = "__more";

/** Rail area look & copy (keyed by module key; unknown areas get the default). */
export const DOMAIN_META = {
  nav_home: { blurb: "Dashboards and your daily work", hue: 210 },
  nav_sales: { blurb: "Lead to quotation", hue: 28 },
  nav_orders: { blurb: "Confirm, deliver, install, close", hue: 152 },
  nav_b2b: { blurb: "Quote, ship and invoice trade customers", hue: 262 },
  nav_supply: { blurb: "Catalog, purchasing, stock, production", hue: 190 },
  nav_finance: { blurb: "Payments, receivables, commission", hue: 45 },
  nav_service: { blurb: "After-sales, warranty and helpdesk", hue: 340 },
  nav_people: { blurb: "HRMS, payroll, field force", hue: 300 },
  nav_reports: { blurb: "Every report in one place", hue: 175 },
  nav_admin: { blurb: "Access, masters, integrations", hue: 220 },
  [MORE_DOMAIN_KEY]: { blurb: "Other screens", hue: 215 },
};
const DEFAULT_META = { blurb: "", hue: 215 };

/**
 * Second listing of existing screens. Group is created inside its area when the user has none of its
 * own screens but has a cross-listed one (e.g. Home › My Work showing only My Service Tickets).
 */
const CROSS_LINKS = {
  nav_home_dashboards: { domain: "nav_home", name: "Dashboards", routes: ["/service/dashboard", "/b2b-sales-planning/dashboard", "/production-dashboard"] },
  nav_home_work: { domain: "nav_home", name: "My Work", routes: ["/service/my-tickets", { route: "/hrms/attendance", label: "My Attendance" }] },
  nav_supply_inventory: { domain: "nav_supply", name: "Inventory", routes: ["/reports/serialized-inventory", "/reports/stock-ledger"] },
  nav_finance_payments: { domain: "nav_finance", name: "Payments", routes: ["/reports/payments"] },
  nav_finance_b2b: { domain: "nav_finance", name: "B2B Receivables", routes: ["/reports/b2b-payments"] },
  nav_reports_finance: { domain: "nav_reports", name: "Finance Reports", routes: ["/commission-settlements/report", "/commission-settlements/ledger-report"] },
  nav_reports_people: { domain: "nav_reports", name: "People & Field Reports", routes: ["/hrms/reports/attendance", "/hrms/reports/leave", "/hrms/reports/leave-balance", "/hrms/reports/payout"] },
};
/** Display order of groups inside an area when a cross-link group has to be created. */
const GROUP_ORDER = ["nav_home_dashboards", "nav_home_work", "nav_home_find"];

const hasRoute = (m) => {
  const r = String(m?.route || "").trim();
  return !!r && !/^#*$/.test(r);
};
const kids = (m) => (Array.isArray(m?.submodules) ? m.submodules : []);
const itemKey = (m) => String(m?.key || m?.id || m?.route);

function toItem(m, domain, groupName, label) {
  return {
    key: itemKey(m),
    canonicalKey: itemKey(m),
    id: m.id,
    name: label || m.name,
    route: m.route,
    icon: m.icon,
    domainKey: domain.key,
    domainName: domain.name,
    domainIcon: domain.icon,
    hue: domain.hue,
    groupName,
  };
}

function collectLeaves(nodes, domain, groupName, prefix, out) {
  for (const n of nodes) {
    const label = prefix ? `${prefix} › ${n.name}` : n.name;
    if (kids(n).length) collectLeaves(kids(n), domain, groupName, label, out);
    else if (hasRoute(n)) out.push(toItem(n, domain, groupName, label));
  }
  return out;
}

/**
 * @param {Array} modules user.modules
 * @param {{ extraItems?: Array<{domainKey, groupKey, groupName, key, name, route}> }} [opts]
 * @returns {{domains: Array, items: Array, panelItems: Array}}
 *   items = each screen once (palette, recents, pins); panelItems = every rendered entry incl. cross-links
 */
export function buildNavModel(modules, opts = {}) {
  const domains = [];
  const more = { key: MORE_DOMAIN_KEY, name: "More", icon: "view_module", groups: [] };
  const moreItems = [];

  for (const root of modules || []) {
    if (!kids(root).length) {
      if (hasRoute(root)) moreItems.push(root);
      continue;
    }
    const key = itemKey(root);
    const domain = { key, name: root.name, icon: root.icon || root.key, ...(DOMAIN_META[key] || DEFAULT_META), groups: [] };
    const general = { key: `${domain.key}::general`, name: "General", items: [] };
    const addGroup = (node) => {
      const group = { key: itemKey(node), name: node.name, items: [] };
      collectLeaves(kids(node), domain, group.name, "", group.items);
      if (group.items.length) domain.groups.push(group);
    };
    for (const child of kids(root)) {
      const grand = kids(child);
      if (!grand.length) {
        if (hasRoute(child)) general.items.push(toItem(child, domain, general.name));
      } else if (grand.every((g) => kids(g).length)) {
        grand.forEach(addGroup); // pass-through container
      } else {
        addGroup(child);
      }
    }
    if (general.items.length) domain.groups.unshift(general);
    if (domain.groups.length) domains.push(domain);
  }

  if (moreItems.length) {
    Object.assign(more, DOMAIN_META[MORE_DOMAIN_KEY]);
    more.groups.push({
      key: `${MORE_DOMAIN_KEY}::general`,
      name: "General",
      items: moreItems.map((m) => toItem(m, more, "General")),
    });
    domains.push(more);
  }

  // Extra (non-module) entries, e.g. Support Tickets / Global Search — skipped if the screen is already listed.
  const listed = new Set(domains.flatMap((d) => d.groups.flatMap((g) => g.items.map((i) => normalizePath(i.route)))));
  for (const x of opts.extraItems || []) {
    const d = domains.find((dd) => dd.key === x.domainKey);
    if (!d || listed.has(normalizePath(x.route))) continue;
    let g = d.groups.find((gg) => gg.key === x.groupKey);
    if (!g) {
      g = { key: x.groupKey, name: x.groupName, items: [] };
      d.groups.push(g);
    }
    g.items.push({ key: x.key, canonicalKey: x.key, name: x.name, route: x.route, domainKey: d.key, domainName: d.name, domainIcon: d.icon, hue: d.hue, groupName: g.name });
  }

  // Snapshot before cross-links; keep each screen once (palette / recents / pins).
  const seenItem = new Set();
  const items = [];
  for (const i of domains.flatMap((d) => d.groups.flatMap((g) => g.items))) {
    if (seenItem.has(i.canonicalKey)) continue;
    seenItem.add(i.canonicalKey);
    items.push(i);
  }
  const byRoute = new Map(items.map((i) => [normalizePath(i.route), i]));

  // Cross-links: same screen listed again in another group (group created if the area exists).
  for (const [groupKey, cfg] of Object.entries(CROSS_LINKS)) {
    const d = domains.find((dd) => dd.key === cfg.domain);
    if (!d || d.groups.some((g) => g.key === groupKey)) continue;
    if (!cfg.routes.some((spec) => byRoute.has(normalizePath(typeof spec === "string" ? spec : spec.route)))) continue;
    d.groups.push({ key: groupKey, name: cfg.name, items: [] });
    const rank = (k) => (GROUP_ORDER.includes(k) ? GROUP_ORDER.indexOf(k) : GROUP_ORDER.length);
    d.groups.sort((a, b) => rank(a.key) - rank(b.key));
  }
  for (const d of domains) {
    for (const g of d.groups) {
      for (const spec of CROSS_LINKS[g.key]?.routes || []) {
        const { route, label } = typeof spec === "string" ? { route: spec } : spec;
        const base = byRoute.get(normalizePath(route));
        if (!base || g.items.some((i) => i.canonicalKey === base.canonicalKey)) continue;
        g.items.push({
          ...base,
          key: `${base.canonicalKey}@${g.key}`,
          name: label || base.name,
          domainKey: d.key,
          domainName: d.name,
          domainIcon: d.icon,
          hue: d.hue,
          groupName: g.name,
          crossLink: true,
        });
      }
    }
    d.count = new Set(d.groups.flatMap((g) => g.items.map((i) => i.canonicalKey))).size;
  }

  const panelItems = domains.flatMap((d) => d.groups.flatMap((g) => g.items));
  return { domains, items, panelItems };
}

/**
 * The menu entry for the current path (e.g. /order/view/12 → Pending Orders). When a screen is listed
 * in several areas, the one in `preferDomainKey` (the open area) wins, else its home listing.
 */
export function findActiveItem(pathname, panelItems, preferDomainKey) {
  if (!pathname || !panelItems?.length) return null;
  const best = findBestMatchingRoute(pathname, panelItems.map((i) => i.route));
  if (!best) return null;
  const hits = panelItems.filter((i) => normalizePath(i.route) === best);
  return hits.find((i) => i.domainKey === preferDomainKey) || hits.find((i) => !i.crossLink) || hits[0] || null;
}
