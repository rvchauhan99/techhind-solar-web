/* ===== TechHind Solar CRM — shared menu model + helpers (inlined into both designs) =====
   Item: [name, route, badge?, tag?]   tag: "new" | "gated"
   Every module found in: local DB module tree + HRMS / Field Trips / Support migrations + web app routes. */
const ICONS = {
  home: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  sales: "M3 4h18l-7 8v7l-4 2v-9z",
  orders: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  b2b: "M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M14 9h5a1 1 0 0 1 1 1v11M3 21h18M8 8h2M8 12h2M8 16h2",
  supply: "M12 2l9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5",
  finance: "M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2zM16 14h2",
  service: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  reports: "M3 3v18h18M7 15v3M12 10v8M17 6v12",
  admin: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4",
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.3-4.3",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
  chevron: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  panel: "M3 4h18v16H3zM9 4v16",
  menu: "M4 6h16M4 12h16M4 18h16",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  x: "M6 6l12 12M18 6L6 18",
  help: "M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  plus: "M12 5v14M5 12h14",
  corner: "M9 10l-5 5 5 5M20 4v7a4 4 0 0 1-4 4H4"
};
const ico = (n, s = 18) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[n]}"/></svg>`;

const MENU = [
  { id: "home", name: "Home", icon: "home", hue: 210, blurb: "Dashboards and your daily work", sections: [
    { t: "Dashboards", items: [["Operations Dashboard", "/erp-dashboard"], ["Service Dashboard", "/service/dashboard"], ["Sales Planning Dashboard", "/b2b-sales-planning/dashboard"], ["Production Dashboard", "/production-dashboard"]] },
    { t: "My work", items: [["Task Planner", "/task-planner", 6], ["Execution Planner", "/execution-planner"], ["My Service Tickets", "/service/my-tickets", 3], ["My Attendance", "/hrms/attendance", null, "gated"]] },
    { t: "Find anything", items: [["Global Search", "/search"]] }
  ]},
  { id: "sales", name: "Sales & Leads", short: "Sales", icon: "sales", hue: 28, blurb: "Lead to quotation", sections: [
    { t: "Marketing leads", items: [["Leads", "/marketing-leads"], ["Lead Follow-ups", "/marketing-lead-followup", 18]] },
    { t: "Inquiry pipeline", items: [["Inquiry", "/inquiry"], ["Site Visit", "/site-visit"], ["Follow-up", "/followup", 11], ["Site Survey", "/site-survey"], ["Inquiry Documents", "/inquiry-documents"]] },
    { t: "Quotations", items: [["Quotation", "/quotation"], ["Manager Approval", "/quotation/manager-approval", 3], ["Quotation Templates", "/quotation/templates"]] },
    { t: "B2B leads", items: [["B2B Leads", "/b2b-leads"], ["B2B Lead Follow-ups", "/b2b-lead-followup", 5]] }
  ]},
  { id: "orders", name: "Orders & Delivery", short: "Orders", icon: "orders", hue: 152, blurb: "Confirm, deliver, install, close", sections: [
    { t: "Order lifecycle", items: [["Pending Orders", "/order", 12], ["Confirm Orders", "/confirm-orders", 5], ["Completed Orders", "/closed-orders"], ["Cancelled Orders", "/cancelled-orders"], ["Order Import", "/order-import"]] },
    { t: "Execution", items: [["Delivery Execution", "/delivery-execution", 4], ["Fabrication & Installation", "/fabrication-installation"], ["Delivery Challans", "/delivery-challans"], ["Add Quick Service", "/add-quick-service"]] },
    { t: "Documents & audit", items: [["Order Documents", "/order-documents"], ["Document Audit", "/document-audit", 2], ["Installation Audit", "/installation/manager-approval", 1], ["Third-Party Payment Audit", "/third-party-payment-audit"]] }
  ]},
  { id: "b2b", name: "B2B Trading", short: "B2B", icon: "b2b", hue: 262, blurb: "Quote, ship and invoice trade customers", sections: [
    { t: "Trade flow", items: [["B2B Clients", "/b2b-clients"], ["B2B Sales Quotes", "/b2b-sales-quotes"], ["B2B Sales Orders", "/b2b-sales-orders"], ["B2B Shipments", "/b2b-shipments"], ["B2B Invoices", "/b2b-invoices"], ["B2B Shipment Returns", "/b2b-shipment-returns"]] },
    { t: "Planning", items: [["B2B Sales Planning", "/b2b-sales-planning"], ["Planning Dashboard", "/b2b-sales-planning/dashboard"]] }
  ]},
  { id: "supply", name: "Supply Chain", short: "Supply", icon: "supply", hue: 190, blurb: "Catalog, purchasing, stock, production", sections: [
    { t: "Catalog & pricing", items: [["Product", "/product"], ["Bill of Materials", "/bill-of-material"], ["Project Price List", "/project-price"]] },
    { t: "Purchasing", items: [["Suppliers", "/supplier"], ["Purchase Orders", "/purchase-orders"], ["PO Inwards", "/po-inwards"], ["Purchase Return", "/purchase-returns"], ["PO Lines", "/purchase-orders/lines"]] },
    { t: "Inventory", items: [["Available Stock", "/stocks"], ["Stock Qty", "/stocks-qty"], ["Inventory Ledger", "/inventory-ledger"], ["Stock Transfers", "/stock-transfers"], ["Stock Adjustments", "/stock-adjustments"], ["Serialized Inventory", "/reports/serialized-inventory"], ["Stock Ledger", "/reports/stock-ledger"]] },
    { t: "Production / assembly", items: [["Production Dashboard", "/production-dashboard"], ["BOM Master", "/production-bom"], ["Work Orders", "/production-orders"], ["New Booking", "/production-bookings/new"], ["Booking History", "/production-bookings"]] }
  ]},
  { id: "finance", name: "Finance", icon: "finance", hue: 45, blurb: "Payments, receivables, commission", sections: [
    { t: "Payments", items: [["Payment Audit", "/payment-audit"], ["Payments Report", "/reports/payments"], ["Payment Outstanding", "/payment-outstanding", 8]] },
    { t: "B2B receivables", items: [["B2B Payment Outstanding", "/b2b-payment-outstanding"], ["B2B Payments Report", "/reports/b2b-payments"]] },
    { t: "Commission", items: [["Pending Commission", "/commission-settlements/unsettled"], ["Pending Approval", "/commission-settlements/pending", 7], ["Payout", "/commission-settlements/payout"], ["Payout Approval", "/commission-settlements/payout-approval", 2], ["Settled History", "/commission-settlements/history"], ["Settlement Report", "/commission-settlements/report"], ["Ledger Report", "/commission-settlements/ledger-report"]] },
    { t: "Setup", items: [["Billing", "/billing"], ["User Order Commission", "/user-order-commission-rates"]] }
  ]},
  { id: "service", name: "Service & Support", short: "Service", icon: "service", hue: 340, blurb: "After-sales, warranty and helpdesk", sections: [
    { t: "After-sales service", items: [["Service Tickets", "/service/tickets", 9], ["My Service Tickets", "/service/my-tickets", 3], ["Service Project Search", "/service/search"], ["Warranty Claims", "/service/warranty-claims"], ["Service Dashboard", "/service/dashboard"]] },
    { t: "Platform helpdesk", items: [["Support Tickets", "/support-tickets"]] }
  ]},
  { id: "people", name: "People & Field", short: "People", icon: "people", hue: 300, blurb: "HRMS, payroll, field force", sections: [
    { t: "Organisation", items: [["Employees", "/hrms/employees", null, "gated"], ["Departments", "/hrms/departments", null, "gated"], ["Designations", "/hrms/designations", null, "gated"], ["Open Positions", "/hrms/positions", null, "gated"]] },
    { t: "Time & leave", items: [["Attendance", "/hrms/attendance", null, "gated"], ["Attendance Requests", "/hrms/attendance-requests", 4, "gated"], ["Holidays", "/hrms/holidays", null, "gated"], ["Leave Types", "/hrms/leave-types", null, "gated"], ["Leaves", "/hrms/leaves", 2, "gated"], ["Leave Balance Approvals", "/hrms/leave-balance-approvals", null, "gated"], ["Compensatory Off", "/hrms/compensatory", null, "gated"]] },
    { t: "Payroll", items: [["Payroll", "/hrms/payroll", null, "gated"], ["Penalties", "/hrms/penalties", null, "gated"], ["Penalty Issues", "/hrms/penalty-issues", null, "gated"], ["Annexure", "/hrms/annexure", null, "gated"]] },
    { t: "Recruitment", items: [["Candidates", "/hrms/candidates", null, "gated"], ["Interviews", "/hrms/interviews", null, "gated"], ["Letter Templates", "/hrms/letter-templates", null, "gated"]] },
    { t: "Company", items: [["Announcements", "/hrms/announcements", null, "gated"], ["Policies", "/hrms/policies", null, "gated"], ["HRMS Settings", "/hrms/settings", null, "gated"]] },
    { t: "Field force", items: [["Field Trips", "/field-trips", null, "new"], ["Live Map", "/location-tracking/live"], ["Tracking Logs", "/location-tracking/logs"], ["Timesheet", "/location-tracking/timesheet"], ["Tracking Settings", "/location-tracking/settings"]] }
  ]},
  { id: "reports", name: "Reports", icon: "reports", hue: 175, blurb: "Every report in one place", sections: [
    { t: "Sales & delivery", items: [["Delivery Report", "/reports/deliveries"], ["B2B Sales Order Lines", "/reports/b2b-sales-order-lines"]] },
    { t: "Finance", items: [["Payments Report", "/reports/payments"], ["B2B Payments Report", "/reports/b2b-payments"], ["Commission Settlement Report", "/commission-settlements/report"], ["Commission Ledger Report", "/commission-settlements/ledger-report"]] },
    { t: "Inventory", items: [["Serialized Inventory", "/reports/serialized-inventory"], ["Stock Ledger", "/reports/stock-ledger"]] },
    { t: "People & field", items: [["Attendance Report", "/hrms/reports/attendance", null, "gated"], ["Leave Report", "/hrms/reports/leave", null, "gated"], ["Leave Balance Report", "/hrms/reports/leave-balance", null, "gated"], ["Payout Report", "/hrms/reports/payout", null, "gated"], ["Tracking Reports", "/location-tracking/reports"]] }
  ]},
  { id: "admin", name: "Admin & Automation", short: "Admin", icon: "admin", hue: 220, blurb: "Access, masters, integrations", sections: [
    { t: "Access control", items: [["Users", "/user-master"], ["Roles", "/role-master"], ["Modules", "/module-master"], ["Role Modules", "/role-module"]] },
    { t: "Configuration", items: [["Company Profile", "/company-profile"], ["Masters", "/masters"], ["Serial Master", "/serial-master"], ["Tenant Admin", "/admin"]] },
    { t: "Automation & integrations", items: [["Meta Lead Ads", "/meta-setup"], ["WhatsApp Setup", "/whatsapp-setup"], ["WhatsApp Logs", "/whatsapp-agent-logs"], ["Agent Master", "/agent-master"], ["Agent Logs", "/agent-logs"]] }
  ]}
];

/* ---------- derived helpers ---------- */
const FLAT = [];
MENU.forEach(d => d.sections.forEach(s => s.items.forEach(([name, route, badge, tag]) => FLAT.push({ name, route, badge, tag, dom: d, sec: s.t, key: d.id + "|" + name }))));
const byKey = k => FLAT.find(i => i.key === k);
const LS = { get: (k, f) => { try { return JSON.parse(localStorage.getItem("th_" + k)) ?? f } catch { return f } }, set: (k, v) => localStorage.setItem("th_" + k, JSON.stringify(v)) };
let favs = LS.get("favs", ["orders|Pending Orders", "sales|Follow-up", "service|Service Tickets"]);
let recents = LS.get("recents", []);
const isFav = k => favs.includes(k);
function toggleFav(k) { favs = isFav(k) ? favs.filter(x => x !== k) : [...favs, k]; LS.set("favs", favs); window.onNavState && window.onNavState(); }
function pushRecent(k) { recents = [k, ...recents.filter(x => x !== k)].slice(0, 6); LS.set("recents", recents); }

/* ---------- theme ---------- */
function applyTheme(t) { document.documentElement.dataset.theme = t; LS.set("theme", t); }
applyTheme(LS.get("theme", "light"));
const toggleTheme = () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

/* ---------- mock page body (so the shell looks real) ---------- */
function renderPage(it) {
  const rows = ["SO-24118|Mehta Residency|₹4,82,000|Confirmed", "SO-24117|Patel Industries|₹12,40,000|Pending", "SO-24115|Shah Farms|₹2,15,500|Delivered", "SO-24112|Gokul Dairy|₹9,05,000|Confirmed", "SO-24109|Desai Textiles|₹6,78,000|Pending"];
  const kpi = [["Open", "128", "+6%"], ["This month", "₹48.2L", "+12%"], ["Needs action", String(it.badge || 7), ""], ["Avg. cycle", "9.4 d", "−0.8 d"]];
  return `<div class="pg-head"><div><div class="pg-crumb">${it.dom.name} <span>/</span> ${it.sec}</div><h1>${it.name}</h1></div>
    <div class="pg-actions"><button class="btn">Export</button><button class="btn pri">${ico("plus", 15)} New</button></div></div>
    <div class="kpis">${kpi.map(k => `<div class="kpi"><small>${k[0]}</small><b>${k[1]}</b><em>${k[2]}</em></div>`).join("")}</div>
    <div class="tbl"><div class="tbl-bar"><div class="chip on">All</div><div class="chip">Mine</div><div class="chip">Needs action</div><div class="filt">${ico("search", 14)} Filter…</div></div>
    <table><thead><tr><th>Ref</th><th>Customer</th><th>Value</th><th>Status</th></tr></thead><tbody>${rows.map(r => { const c = r.split("|"); return `<tr><td>${c[0]}</td><td>${c[1]}</td><td>${c[2]}</td><td><span class="pill ${c[3].toLowerCase()}">${c[3]}</span></td></tr>`; }).join("")}</tbody></table></div>
    <p class="route">Route: <code>${it.route}</code> — mock content, navigation is the subject of this prototype.</p>`;
}

/* ---------- command palette (⌘K) ---------- */
function initPalette(onGo) {
  const el = document.createElement("div"); el.className = "pal"; el.hidden = true;
  el.innerHTML = `<div class="pal-box"><div class="pal-in">${ico("search", 18)}<input placeholder="Jump to any screen… try “pending”, “payroll”, “stock”" autocomplete="off"><kbd>esc</kbd></div><div class="pal-list"></div><div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>⌘</kbd><kbd>K</kbd> toggle</span></div></div>`;
  document.body.appendChild(el);
  const inp = el.querySelector("input"), list = el.querySelector(".pal-list"); let sel = 0, cur = [];
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    cur = q ? FLAT.filter(i => (i.name + " " + i.dom.name + " " + i.sec + " " + i.route).toLowerCase().includes(q)).slice(0, 40)
      : [...recents.map(byKey).filter(Boolean), ...favs.map(byKey).filter(Boolean)].filter((v, i, a) => a.indexOf(v) === i);
    sel = Math.min(sel, Math.max(cur.length - 1, 0));
    list.innerHTML = (q ? "" : `<div class="pal-h">${cur.length ? "Recent & pinned" : "Start typing to search all " + FLAT.length + " screens"}</div>`) +
      cur.map((i, n) => `<div class="pal-it ${n === sel ? "on" : ""}" data-n="${n}"><span class="pal-ic" style="--h:${i.dom.hue}">${ico(i.dom.icon, 15)}</span><b>${i.name}</b><i>${i.dom.name} › ${i.sec}</i>${i.badge ? `<u>${i.badge}</u>` : ""}</div>`).join("") || `<div class="pal-h">No match</div>`;
  };
  const open = () => { el.hidden = false; inp.value = ""; sel = 0; draw(); inp.focus(); };
  const close = () => el.hidden = true;
  const go = n => { const i = cur[n]; if (i) { close(); onGo(i); } };
  inp.addEventListener("input", () => { sel = 0; draw(); });
  list.addEventListener("click", e => { const r = e.target.closest(".pal-it"); if (r) go(+r.dataset.n); });
  el.addEventListener("mousedown", e => { if (e.target === el) close(); });
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); el.hidden ? open() : close(); return; }
    if (e.key === "/" && el.hidden && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); open(); return; }
    if (el.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") { sel = Math.min(sel + 1, cur.length - 1); draw(); e.preventDefault(); list.querySelector(".on")?.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); list.querySelector(".on")?.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Enter") go(sel);
  });
  return { open, close };
}
