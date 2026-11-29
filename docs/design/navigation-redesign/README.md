# TechHind Solar CRM — navigation redesign ideas

Open the two files directly in a browser (no server needed):

- `idea-A-dual-rail-context-panel.html` — icon rail for domains + context panel with grouped sections
- `idea-B-top-mega-menu.html` — top domain bar, mega-menu map, sibling page tabs (full-width content)

Both: ⌘K / `/` palette over all screens, ☆ pins, recents, role-aware badges, dark mode, same menu model.
Edit `src/common.js` (menu model), then `node build.js` to regenerate the two HTML files.

## What is wrong today (techhind-solar-web `Sidebar.jsx`, DB-driven `modules` tree)

| Finding | Evidence |
|---|---|
| ~20 root menus, ~115 screens, accordion up to 3 levels | local DB `solar-local` module tree + HRMS / Field Trips migrations |
| Roots mix domains and single screens | Task Planner, Execution Planner, Add Quick Service, Global Search, Meta Lead Ads, B2B Sales Planning, Sales Planning Dashboard are all roots |
| Same domain split across roots | Procurement vs Purchasing vs Inventory-Management; Payments vs Commission vs B2B payments; Service vs Support Tickets |
| Reports scattered | `/reports/*` pages live under 5 different parents |
| Raw/inconsistent labels | `quotation/manager-approval`, `order-import`, `payment-outstanding`, `Po-Inwards`, `Quatation Templates`, `Po Lines`, `Approval` root with 1 child |
| Orphans | `Approval > Installation Audit`; Document Audit / Third-Party Payment Audit under Orders |
| No wayfinding aids | no pins, recents, in-menu filter, or counts; global search is a menu item, not a shortcut |
| Tenant drift | HRMS is gated; module sets differ per tenant DB (solar_forex 91, solar-local 110) |

## Proposed IA: 10 domains, 2 levels (domain → group → screen)

Home · Sales & Leads · Orders & Delivery · B2B Trading · Supply Chain (catalog, purchasing, inventory, production) ·
Finance (payments, receivables, commission) · Service & Support · People & Field (HRMS + field force) · Reports hub · Admin & Automation.

## Migration notes (when we implement)

- Keep `modules.key` / RBAC untouched; add a presentation layer (`nav_domain`, `nav_group`, `short_label`) or a static map keyed by `modules.key`. No route changes.
- Domain/group visibility = "any child visible to this role", so existing role_modules keep working.
- Reports hub is a view over existing report modules (aliases), not new permissions.
- Pins/recents: per-user, localStorage first, DB later.
