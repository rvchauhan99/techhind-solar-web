# Flows

## Auth Entry Flow
1. User opens app root (`/`).
2. Middleware redirects to `/auth/login`.
3. Root page logic checks user/token state.
4. Authenticated user is routed to `/home`; unauthenticated user stays in auth flow.

## Inquiry To Quotation Flow
1. User creates or updates inquiry and lead details.
2. Follow-up and qualification details are managed.
3. User opens quotation module and creates quotation from inquiry context.
4. BOM lines with substitutes show "Select Item" (`src/app/quotation/components/quotation/SubstituteSelector.jsx`, `bomSubstituteSelection.js`). The screen previews the price; the API recalculates it from the BOM.
   The Bill of Material form groups its rows with the quotation form's sections and sequence (`sortTechnicalSections` in `quotationConfig.js`, `bill-of-material/components/bomCategories.js`). Display only: never re-order `bom_detail`, saved quotations point to a line by its position.
   Item Kits (`src/app/item-kit`) reuse `BillOfMaterialForm` with `isItemKit`; in a BOM they are added through `ItemKitPicker.jsx` / `itemKitLinks.js`. Kit parts show only when the company has a kit (`hasItemKits`). `BomImpactList.jsx` is the tick list for both the kit update and Replace Item.
   Project options (with/without structure, excluded commissions, combinations) are priced in `project-price/components/ProjectPriceOptions.jsx` and chosen in the quotation form. Changing the option reloads items and price from the API. Orders show `project_option_name`; the option master form is part of `masters/components/MasterForm.js`.
5. Quotation moves through edit/review/approval states.
6. Quotation PDF calls use a 120 s timeout (`quotationService.js`); the shared client default is 30 s.

## Order Execution Flow
1. Approved quotation moves into order module.
2. Order is confirmed and tracked through confirm/closed/cancelled states.
3. Delivery challan/execution pages manage delivery progress and docs.
4. Related payment and outstanding views surface collection status.

## Procurement And Inventory Flow
1. User manages suppliers and purchase orders.
2. PO inward and purchase return screens update incoming/return stock.
3. Stocks, ledger, transfers, and adjustments maintain inventory movement visibility.

## Reporting And Notification Flow
1. User navigates report routes for delivery, payments, and inventory visibility.
2. Notification context and floating widget provide cross-module event updates.
3. Audit-oriented pages expose payment/document tracking details.

## Product Master Flow
1. The product form loads product types plus reference masters (panel technology, inverter type, inverter phase).
2. Picking a type shows its sub-fields: Panel -> Panel Type + Product Technology; Inverter -> Inverter Type + Inverter Phase (both required).
3. Values save into `properties.<type>` and prefill on edit; the product list shows the standard columns only.

## Selected Branch (top bar) Flow
1. Options come from `profile.selectable_branches` + "All branches"; a single branch is shown fixed.
2. Picking a branch saves it and remounts the page; every API call carries `x-branch-id` (`all` = no focus).
3. Lists and dropdowns are narrowed by the API. Configuration pickers that must list every branch pass `ignore_selected_branch: 1` to `getReferenceOptionsSearch`.
4. On `/new`, `/add`, `/create` or `/edit` routes the switcher asks for confirmation first.
5. `companyService.listBranches` / `listWarehouses` / `listBankAccounts` follow the selection. Use `listAllBranches()`, `listWarehouses(id, { allBranches: true })`, `listBankAccounts({ allBranches: true })` on admin / assignment screens (Company Profile, User Master, employee / candidate branch assignment) and for Stock Transfer "To".
