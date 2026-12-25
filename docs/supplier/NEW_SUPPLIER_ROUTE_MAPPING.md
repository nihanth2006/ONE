# NEW_SUPPLIER_ROUTE_MAPPING — Supplier Role Technical Audit (Section 3)

Scope: the supplier role only. No file was changed by this audit.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Counts (computed from the file list)

* Route files under `app/supplier`: **36** = 34 screens + 2 layout files.
* Screens by kind: stack **26**, tab **4**, dynamic (`[id]`) **4**; of all screens, **10** are thin alias/wrapper files (≤ 8 lines) that re-export another screen.

## 2. Guard model

* **Layout guard (CODE `app/supplier/_layout.tsx:9`, `services/newAuthSecurityGuard.ts`)** — `useProtectedRoleGuard('supplier')` redirects signed-out users to `/auth/login` and calls `resolveSectionAccess` (`services/newVerificationStatusRules.ts`): the user must hold the `supplier` role; a supplier whose verification status is not approved can only open `/supplier/newVerificationStatus` and `/supplier/profile`; every other supplier route redirects to the verification screen. The Stack declares all screens and mounts the shared role navigation overlay.
* **Server is the authority:** listings, godowns, offers and documents are guarded by RLS plus triggers that require an approved supplier (`new_supplier_ingredient_guard`, `new_open_request_offer_guard`, `godowns_owner_all` with-check `is_approved_supplier()`), and Edge Functions re-check approval; see `NEW_SUPPLIER_AUTH_SECURITY_AUDIT.md`.
* **Navigation:** the floating menu (`services/newRoleNavigationRules.ts`) lists Home, Orders, Deliveries, Chat, More. The More menu has 10 entries (FPO profile, godowns, quotations, invoices, analytics, quality documents, notifications, audit logs, settings) plus the profile card.
* **Aliases:** 10 files are thin re-exports of another screen (`incoming-requests.tsx` → `newIncomingRequests.tsx`, `invoices.tsx` → `newSupplierInvoices.tsx`, `profile.tsx` → `newSupplierProfile.tsx`, `publish-raw-material.tsx` → `newAddIngredient.tsx`, `quality.tsx` → `newSupplierQuality.tsx`, `quotations.tsx` → `newSupplierQuotations.tsx`, `quotation/[id].tsx` → `newSupplierQuotations.tsx`, `quality-certificates/[id].tsx` → `newSupplierQuality.tsx`, `order/[id].tsx` → `newSupplierOrderDetail.tsx`, `dispatch/[id].tsx` → `newSupplierOrderDetail.tsx`); legacy links keep working.

## 3. Route table

"Inbound refs" = number of other source files containing the literal route string (pattern search over `app`, `components`, `services`, `store`, `constants`, `data`, `lib`; tests excluded). "none" means no code path navigates there by literal string; it can still be reached by a deep link or through a re-exporting alias.

| URL | File | Kind | Inbound refs | Purpose |
|---|---|---|---|---|
| `/supplier/deliveries` | `(tabs)/deliveries.tsx` | tab | 3 (pickleData, newAuthSessionRules…) | Shipments PREPARING to DELIVERED plus accepted orders awaiting shipment |
| `/supplier` | `(tabs)/index.tsx` | tab | 28 (register, chat…) | Home: supplier overview, verification state, realtime refresh |
| `/supplier/more` | `(tabs)/more.tsx` | tab | 2 (newAuthSessionRules, newRoleNavigationRules) | More menu: profile, FPO, godowns, quotations, invoices, analytics, quality, notifications, audit, settings |
| `/supplier/orders` | `(tabs)/orders.tsx` | tab | 2 (newAuthSessionRules, newRoleNavigationRules) | Purchase orders from manufacturers (Supabase only, Realtime) |
| `/supplier/analytics` | `analytics.tsx` | stack | 2 (more, TopBar) | Supplier analytics (RPC new_supplier_analytics) |
| `/supplier/dispatch/[id]` | `dispatch/[id].tsx` | dynamic / alias | 0 — none | Legacy alias -> newSupplierOrderDetail |
| `/supplier/incoming-requests` | `incoming-requests.tsx` | stack / alias | 1 (TopBar) | Legacy alias -> newIncomingRequests |
| `/supplier/invoices` | `invoices.tsx` | stack / alias | 3 (more, newSupplierOrderDetail…) | Legacy alias -> newSupplierInvoices |
| `/supplier/newAddIngredient` | `newAddIngredient.tsx` | stack | 3 (index, newGodowns…) | Create/edit ingredient listing (15-field form, images, MOQ) |
| `/supplier/newDeliveryDetails` | `newDeliveryDetails.tsx` | stack | 1 (newRoleNavigationRules) | Delivery detail view |
| `/supplier/newDirectManufacturerChat` | `newDirectManufacturerChat.tsx` | stack | 7 (newIncomingRequestDetails, newIncomingRequests…) | Wrapper that opens one chat with a manufacturer |
| `/supplier/newFpoProfile` | `newFpoProfile.tsx` | stack | 1 (more) | FPO/organisation profile, documents and review history |
| `/supplier/newGodownDetail` | `newGodownDetail.tsx` | stack | 1 (newGodowns) | Godown inventory, stock ledger, transfers, edit godown |
| `/supplier/newGodowns` | `newGodowns.tsx` | stack | 3 (index, more…) | List/create godowns |
| `/supplier/newIncomingRequestDetails` | `newIncomingRequestDetails.tsx` | stack | 0 — none | Incoming/open request detail |
| `/supplier/newIncomingRequests` | `newIncomingRequests.tsx` | stack | 1 (index) | Incoming manufacturer requests and open-request offers; confirm/reject/quote |
| `/supplier/newManageDelivery` | `newManageDelivery.tsx` | stack | 3 (deliveries, newSupplierOrderDetail…) | Move one shipment through valid delivery stages with proof upload |
| `/supplier/newSupplierAuditLogs` | `newSupplierAuditLogs.tsx` | stack | 1 (more) | Audit log (own rows) |
| `/supplier/newSupplierChatInbox` | `newSupplierChatInbox.tsx` | stack | 5 (chat, conversations…) | Supplier business chat inbox |
| `/supplier/newSupplierHubDashboard` | `newSupplierHubDashboard.tsx` | stack | 2 (index, newAddIngredient) | Supplier Hub: listings, stock actions, requirements, godowns (Edge Function new-supplier-hub) |
| `/supplier/newSupplierInvoices` | `newSupplierInvoices.tsx` | stack | 0 — none | Invoices and receivables; record receipt; print/save PDF (web) |
| `/supplier/newSupplierOrderDetail` | `newSupplierOrderDetail.tsx` | stack | 1 (newRoleNavigationRules) | PO detail: credit terms, shipments, invoice generation |
| `/supplier/newSupplierProfile` | `newSupplierProfile.tsx` | stack | 0 — none | Supplier profile (bank/tax masked) |
| `/supplier/newSupplierQuality` | `newSupplierQuality.tsx` | stack | 0 — none | Quality/compliance documents on file |
| `/supplier/newSupplierQuotations` | `newSupplierQuotations.tsx` | stack | 0 — none | Quotations the supplier sent |
| `/supplier/newSupplierSettings` | `newSupplierSettings.tsx` | stack | 1 (more) | Account identity and sign out |
| `/supplier/newVerificationStatus` | `newVerificationStatus.tsx` | stack | 4 (register, newFpoProfile…) | Verification status, document upload, resubmission |
| `/supplier/order/[id]` | `order/[id].tsx` | dynamic / alias | 3 (deliveries, orders…) | Legacy alias -> newSupplierOrderDetail |
| `/supplier/profile` | `profile.tsx` | stack / alias | 4 (more, TopBar…) | Legacy alias -> newSupplierProfile |
| `/supplier/publish-raw-material` | `publish-raw-material.tsx` | stack / alias | 0 — none | Legacy alias -> newAddIngredient |
| `/supplier/quality-certificates/[id]` | `quality-certificates/[id].tsx` | dynamic / alias | 0 — none | Legacy alias -> quality documents |
| `/supplier/quality` | `quality.tsx` | stack / alias | 1 (more) | Legacy alias -> newSupplierQuality |
| `/supplier/quotation/[id]` | `quotation/[id].tsx` | dynamic / alias | 0 — none | Legacy alias -> quotation list |
| `/supplier/quotations` | `quotations.tsx` | stack / alias | 3 (more, TopBar…) | Legacy alias -> newSupplierQuotations |

## 4. Observations from the route inventory

* **Dynamic routes:** `/supplier/order/[id]`, `/supplier/dispatch/[id]`, `/supplier/quotation/[id]`, `/supplier/quality-certificates/[id]` — all four are alias files; the app navigates only to `/supplier/order/[id]` (from Orders, Deliveries and Invoices).
* **Not reachable from any menu** (computed from literal routes and alias re-exports): `dispatch/[id].tsx`, `newIncomingRequestDetails.tsx`, `publish-raw-material.tsx`, `quality-certificates/[id].tsx`, `quotation/[id].tsx`. Four are legacy aliases (kept for old links); `newIncomingRequestDetails` has no inbound navigation at all and is a Stack-declared screen only (finding L-02).
* The legacy alias `invoices`, `profile`, `quality`, `quotations`, `incoming-requests` are used by the More menu and by internal links, so they are live entry points to the `new…` screens.
