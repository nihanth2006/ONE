# NEW_SUPPLIER_SCREEN_FUNCTIONALITY — Supplier Role Technical Audit (Section 4)

Scope: supplier role.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

Sections A–K group the screens by functional area of the role. For every screen the table gives facts extracted from the source (controls = `onPress` handlers, inputs = `<TextInput>` count, data access = direct table/RPC/Edge calls inside the screen file plus the service modules it imports, navigation targets = literal route strings in the file). The narrative above each table describes behaviour that was **read in the code**; it is not a claim that the behaviour was exercised at runtime. "Runtime status" is always one of: *Not live-tested by this audit* (default), or a documented test noted in the narrative.

---

## A. Verification and profile

**What it does (CODE).** A new supplier registers through RPC `register_supplier_onboarding` (organisation, contact, bank and ID details; SECURITY DEFINER, no anon EXECUTE — direct INSERT into `supplier_profiles` is blocked by a trigger). `newVerificationStatus` shows the application state, uploads documents to the private bucket `supplier-documents` (own-uid folder, only while `supplier_application_editable`), submits with RPC `submit_supplier_application`, and shows the review timeline. Until approved, `resolveSectionAccess` allows only `/supplier/newVerificationStatus` and `/supplier/profile`. `newSupplierProfile` masks bank and tax identifiers (CODE header comment); `newFpoProfile` shows registration details, documents and review history; `newSupplierSettings` shows the signed-in identity and signs out.
**Live data (LIVE-DB):** `supplier_profiles` 3 (APPROVED 2, DRAFT 1), `supplier_documents` 12; roles `supplier` 3 active.
**Runtime status:** DOCUMENTED rolled-back tests cover the guard triggers (`new_supplier_01_tests` 78/78); screens not driven in this audit.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newVerificationStatus.tsx` | 438 | Verification status, document upload, resubmission | 6 | 0 | via: newSupplierVerificationRepository, supabaseStorage, newVerificationStatusRules | (tabs) | — |
| `newSupplierProfile.tsx` | 61 | Supplier profile (bank/tax masked) | 1 | 0 | via: newSupplierOpsService | newVerificationStatus | — |
| `profile.tsx` | 3 | Legacy alias -> newSupplierProfile | 0 | 0 | — | — | — |
| `newFpoProfile.tsx` | 63 | FPO/organisation profile, documents and review history | 1 | 0 | via: newSupplierOpsService | newVerificationStatus | — |
| `newSupplierSettings.tsx` | 29 | Account identity and sign out | 1 | 0 | via: newAuthSessionHelper | — | — |

---

## B. Shell, home and menus

**What it does (CODE).** `(tabs)/index.tsx` is Home: verification state, shortcut buttons (Open Supplier Hub, Add Ingredient, Manage Godowns, Business Chat) and a hub list (Business Chat Inbox, Incoming Manufacturer Requests …) with Realtime refresh. `newSupplierHubDashboard` is the Supplier Hub: it loads Edge Function `new-supplier-hub` `supplier_dashboard` and offers stock modal (`adjust_stock`), mark sold out, delete listing (`delete_ingredient`), incoming requirement actions (confirm / reject / fulfil via `respond_requirement`), open chat with the manufacturer. `(tabs)/more.tsx` lists 9 menu entries plus a profile card; `_layout.tsx` guards the section.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `_layout.tsx` | 56 | Stack layout + useProtectedRoleGuard('supplier') + floating role navigation | 0 | 0 | via: newAuthSecurityGuard | — | — |
| `(tabs)/_layout.tsx` | 15 | Tab group shell (navigation is the shared floating menu) | 0 | 0 | — | — | — |
| `(tabs)/index.tsx` | 121 | Home: supplier overview, verification state, realtime refresh | 5 | 0 | via: newAuthSecurityGuard, newSupplierOpsService, newSupplierRealtimeService | newAddIngredient, newGodowns, newIncomingRequests, newSupplierChatInbox… | — |
| `(tabs)/more.tsx` | 65 | More menu: profile, FPO, godowns, quotations, invoices, analytics, quality, notifications, audit, settings | 2 | 0 | — | /shared/notifications, analytics, invoices, newFpoProfile… | — |
| `newSupplierHubDashboard.tsx` | 868 | Supplier Hub: listings, stock actions, requirements, godowns (Edge Function new-supplier-hub) | 17 | 0 | via: newSupplierHubRules, newSupplierHubService | newAddIngredient, newDirectManufacturerChat, newGodowns, newSupplierChatInbox | — |

---

## C. Ingredient listings

**What it does (CODE).** `newAddIngredient` is a long form (ingredient, category, grade/specs, quantity, price per kg, MOQ, godown, up to several photos). Photos upload to the public bucket `fpo-marketplace-media` (own folder) and the listing is created/updated through Edge Function `new-supplier-hub` (`create_ingredient`, `update_ingredient`), with MOQ set through RPC `new_supplier_set_min_order`. The trigger `new_supplier_ingredient_guard` (LIVE-DB source) raises 42501 unless the supplier is approved, forces `supplier_user_id = auth.uid()`, and prevents the supplier from changing reserved/sold quantities. `publish-raw-material` is an alias.
**Live data (LIVE-DB):** 7 listings.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newAddIngredient.tsx` | 589 | Create/edit ingredient listing (15-field form, images, MOQ) | 4 | 0 | via: newMarketplaceMoqService, newSupplierHubRules, newSupplierHubService, newSupplierOpsService | newSupplierHubDashboard | — |
| `publish-raw-material.tsx` | 4 | Legacy alias -> newAddIngredient | 0 | 0 | — | — | — |

---

## D. Godowns and stock transfers

**What it does (CODE).** `newGodowns` lists and creates godowns; `newGodownDetail` shows godown-wise inventory (view `new_godown_inventory`), the stock ledger (view `new_godown_stock_ledger`), transfers to another godown (RPC `new_transfer_stock`), edit with RPC `new_update_godown_and_sync_ingredients`, and up to a few godown photos. RLS requires an approved supplier to write godowns; a delete guard trigger exists.
**Live data (LIVE-DB):** 1 godown, 21 ledger rows. A transfer needs two godowns, so none can have happened.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newGodowns.tsx` | 278 | List/create godowns | 5 | 0 | via: newSupplierHubRules, newSupplierHubService | newAddIngredient, newGodownDetail | — |
| `newGodownDetail.tsx` | 179 | Godown inventory, stock ledger, transfers, edit godown | 7 | 0 | via: newSupplierHubService, newSupplierOpsRules, newSupplierOpsService | — | — |

---

## E. Incoming requests

**What it does (CODE).** `newIncomingRequests` shows two kinds of work: private manufacturer requirements (actions via `newSupplierHubService.respondToRequirement`: confirm, reject, fulfil, in discussion) and open (broadcast) requests where the supplier submits an offer with quantity and price (`newOpenRequestService.submitResponse`, table `new_open_request_offers`); it can open a chat with the manufacturer. Trigger `new_open_request_offer_guard` requires an approved supplier, forces ownership and status `submitted`, and only allows later changes to `withdrawn`.
**Live data (LIVE-DB):** 7 requirements (all fulfilled); open requests 2 (open 1, cancelled 1); offers 1 (`submitted`, never accepted).

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newIncomingRequests.tsx` | 725 | Incoming manufacturer requests and open-request offers; confirm/reject/quote | 14 | 4 | via: newOpenRequestService, newSupplierHubRules, newSupplierHubService, newSupplierRealtimeService | newDirectManufacturerChat | — |
| `newIncomingRequestDetails.tsx` | 239 | Incoming/open request detail | 3 | 3 | via: newOpenRequestService | newDirectManufacturerChat | — |
| `incoming-requests.tsx` | 7 | Legacy alias -> newIncomingRequests | 0 | 0 | — | — | — |

---

## F. Chat and quotations

**What it does (CODE).** `newSupplierChatInbox` uses the shared chat workspace (Edge `new-business-chat`: conversations, messages, attachments to bucket `business-chat-attachments`, quotations create/respond, payment-request modal that calls `new-b2b-payments` `create`). `newSupplierQuotations` lists the quotations the supplier sent (RLS: own rows). `newDirectManufacturerChat` opens one conversation.
**Live data (LIVE-DB):** 14 conversations, 88 messages, 12 quotations (Accepted 11, Rejected 1), 14 quotation versions.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newSupplierChatInbox.tsx` | 438 | Supplier business chat inbox | 3 | 1 | via: newBusinessChatIdentity, newBusinessChatService | newDirectManufacturerChat | — |
| `newDirectManufacturerChat.tsx` | 43 | Wrapper that opens one chat with a manufacturer | 0 | 0 | — | — | — |
| `newSupplierQuotations.tsx` | 63 | Quotations the supplier sent | 1 | 0 | via: newSupplierOpsRules, newSupplierOpsService | newDirectManufacturerChat | — |
| `quotations.tsx` | 3 | Legacy alias -> newSupplierQuotations | 0 | 0 | — | — | — |
| `quotation/[id].tsx` | 3 | Legacy alias -> quotation list | 0 | 0 | — | — | — |

---

## G. Purchase orders

**What it does (CODE).** `(tabs)/orders` lists purchase orders from Supabase only (no mock rows) in buckets NEW (awaiting payment) → CONFIRMED (payment verified; no separate accept step) → PREPARING → COMPLETED / CANCELLED, with Realtime. `newSupplierOrderDetail` offers: Open business chat, **Grant credit terms** (`new_po_grant_credit`), **Decline order** (`declinePurchaseOrder` → RPC `new_po_update_status`), **Start preparing** (creates a shipment, `new_ship_create`, partial shipments allowed), link to Manage delivery, and **Generate invoice** (`new_supplier_generate_invoice`).
**Live data (LIVE-DB):** 12 purchase orders — CONFIRMED/PAID 1, DISPATCHED/PAID 2, PARTIALLY_RECEIVED/PAID 6, RECEIVED/CREDIT 1, RECEIVED/UNPAID 1, RECEIVED/PAID 1.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `(tabs)/orders.tsx` | 92 | Purchase orders from manufacturers (Supabase only, Realtime) | 1 | 0 | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService | order/[id] | — |
| `newSupplierOrderDetail.tsx` | 235 | PO detail: credit terms, shipments, invoice generation | 8 | 0 | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService | invoices, newDirectManufacturerChat, newManageDelivery | — |
| `order/[id].tsx` | 3 | Legacy alias -> newSupplierOrderDetail | 0 | 0 | — | — | — |

---

## H. Deliveries and shipments

**What it does (CODE).** `(tabs)/deliveries` shows shipments from PREPARING to DELIVERED plus accepted orders that still need a shipment. `newManageDelivery` advances one shipment through its next valid stage (`new_ship_advance`; the rules in `services/newSupplierOpsRules.ts` require a proof of delivery file before DELIVERED), attaches a proof file (bucket `new-shipment-proofs`, own-uid folder, approved suppliers only), can cancel a shipment and open the proofs. Stages (LIVE-DB CHECK constraint): PREPARING, ORDER_PREPARED, PACKAGING_COMPLETED, READY_FOR_DISPATCH, DISPATCHED, IN_TRANSIT, OUT_FOR_DELIVERY, REACHED_DESTINATION, DELIVERED, CANCELLED. `newDeliveryDetails` shows details (reads `new_purchase_orders`, `new_material_receipts`, `new_purchase_order_history` and calls `new_po_update_status`).
**Live data (LIVE-DB):** 10 shipments (all DELIVERED), 82 stage-history rows.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `(tabs)/deliveries.tsx` | 108 | Shipments PREPARING to DELIVERED plus accepted orders awaiting shipment | 2 | 0 | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService | newManageDelivery, order/[id] | — |
| `newManageDelivery.tsx` | 149 | Move one shipment through valid delivery stages with proof upload | 5 | 0 | via: newChatFilePicker, newSupplierOpsRules, newSupplierOpsService | — | — |
| `newDeliveryDetails.tsx` | 108 | Delivery detail view | 1 | 2 | tables: new_material_receipts, new_purchase_order_history, new_purchase_orders; RPC: new_po_update_status; via: newPoDeliveryStages | — | — |
| `dispatch/[id].tsx` | 4 | Legacy alias -> newSupplierOrderDetail | 0 | 0 | — | — | — |

---

## I. Invoices and receivables

**What it does (CODE).** `newSupplierInvoices` lists invoices and receivables (view `new_supplier_receivables`), records a receipt against an invoice (`new_supplier_record_receipt`: amount, mode, reference, date) and prints/saves a PDF built from the real invoice row (web). `invoices` is an alias.
**Live data (LIVE-DB):** 11 invoices (all ISSUED), 0 receipts.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newSupplierInvoices.tsx` | 157 | Invoices and receivables; record receipt; print/save PDF (web) | 5 | 0 | via: newSupplierOpsRules, newSupplierOpsService | order/[id] | — |
| `invoices.tsx` | 3 | Legacy alias -> newSupplierInvoices | 0 | 0 | — | — | — |

---

## J. Quality documents

**What it does (CODE).** `newSupplierQuality` lists quality and compliance documents the supplier holds in `supplier_documents` (private bucket `supplier-documents`, signed URLs); it no longer shows invented inspection records (header comment). `quality`, `quality-certificates/[id]` are aliases.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newSupplierQuality.tsx` | 63 | Quality/compliance documents on file | 2 | 0 | via: newSupplierOpsService | — | — |
| `quality.tsx` | 3 | Legacy alias -> newSupplierQuality | 0 | 0 | — | — | — |
| `quality-certificates/[id].tsx` | 3 | Legacy alias -> quality documents | 0 | 0 | — | — | — |

---

## K. Analytics and audit

**What it does (CODE).** `analytics` calls RPC `new_supplier_analytics(p_from, p_to)` (derives the supplier from `auth.uid()`) and renders view models (`newAnalyticsViewModels`). `newSupplierAuditLogs` shows the supplier's own audit trail (`supplier_audit_logs`, RLS own rows; LIVE-DB 126 rows).

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `analytics.tsx` | 27 | Supplier analytics (RPC new_supplier_analytics) | 0 | 0 | via: newAnalyticsAccess, newAnalyticsService, newAnalyticsViewModels | — | — |
| `newSupplierAuditLogs.tsx` | 32 | Audit log (own rows) | 0 | 0 | via: newSupplierOpsService | — | — |

---

## Coverage check

Screens in the folder: 36; screens placed in a section above: 36; not placed: none.

## Cross-cutting UI behaviour (CODE)

* All supplier screens use the shared `Ops*` UI kit (`components/common/newSupplierOpsUi.tsx`) and import React Native through `@/theme/newThemedReactNative`.
* The supplier module reads Supabase only: `services/newSupplierOpsService.ts` header states "No mock data and no local fallback: when Supabase has no rows the screens show real empty states" (CODE; confirmed by a search of `app/supplier` for mock imports — none).
* Loading/empty/error states per screen: NOT VERIFIED at runtime.
