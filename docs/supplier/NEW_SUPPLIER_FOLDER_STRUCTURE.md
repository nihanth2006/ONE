# NEW_SUPPLIER_FOLDER_STRUCTURE — Supplier Role Technical Audit (Section 2)

Scope: the supplier role only. No file was changed by this audit.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. `app/supplier` — 36 files, 5,277 lines

| File | Lines | Purpose (from header comment / title / menu text) | Data access found in the file |
|---|---|---|---|
| `(tabs)/_layout.tsx` | 15 | Tab group shell (navigation is the shared floating menu) | — |
| `(tabs)/deliveries.tsx` | 108 | Shipments PREPARING to DELIVERED plus accepted orders awaiting shipment | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService |
| `(tabs)/index.tsx` | 121 | Home: supplier overview, verification state, realtime refresh | via: newAuthSecurityGuard, newSupplierOpsService, newSupplierRealtimeService |
| `(tabs)/more.tsx` | 65 | More menu: profile, FPO, godowns, quotations, invoices, analytics, quality, notifications, audit, settings | — |
| `(tabs)/orders.tsx` | 92 | Purchase orders from manufacturers (Supabase only, Realtime) | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService |
| `_layout.tsx` | 56 | Stack layout + useProtectedRoleGuard('supplier') + floating role navigation | via: newAuthSecurityGuard |
| `analytics.tsx` | 27 | Supplier analytics (RPC new_supplier_analytics) | via: newAnalyticsAccess, newAnalyticsService, newAnalyticsViewModels |
| `dispatch/[id].tsx` | 4 | Legacy alias -> newSupplierOrderDetail | — |
| `incoming-requests.tsx` | 7 | Legacy alias -> newIncomingRequests | — |
| `invoices.tsx` | 3 | Legacy alias -> newSupplierInvoices | — |
| `newAddIngredient.tsx` | 589 | Create/edit ingredient listing (15-field form, images, MOQ) | via: newMarketplaceMoqService, newSupplierHubRules, newSupplierHubService, newSupplierOpsService |
| `newDeliveryDetails.tsx` | 108 | Delivery detail view | tables: new_material_receipts, new_purchase_order_history, new_purchase_orders; RPC: new_po_update_status; via: newPoDeliveryStages |
| `newDirectManufacturerChat.tsx` | 43 | Wrapper that opens one chat with a manufacturer | — |
| `newFpoProfile.tsx` | 63 | FPO/organisation profile, documents and review history | via: newSupplierOpsService |
| `newGodownDetail.tsx` | 179 | Godown inventory, stock ledger, transfers, edit godown | via: newSupplierHubService, newSupplierOpsRules, newSupplierOpsService |
| `newGodowns.tsx` | 278 | List/create godowns | via: newSupplierHubRules, newSupplierHubService |
| `newIncomingRequestDetails.tsx` | 239 | Incoming/open request detail | via: newOpenRequestService |
| `newIncomingRequests.tsx` | 725 | Incoming manufacturer requests and open-request offers; confirm/reject/quote | via: newOpenRequestService, newSupplierHubRules, newSupplierHubService, newSupplierRealtimeService |
| `newManageDelivery.tsx` | 149 | Move one shipment through valid delivery stages with proof upload | via: newChatFilePicker, newSupplierOpsRules, newSupplierOpsService |
| `newSupplierAuditLogs.tsx` | 32 | Audit log (own rows) | via: newSupplierOpsService |
| `newSupplierChatInbox.tsx` | 438 | Supplier business chat inbox | via: newBusinessChatIdentity, newBusinessChatService |
| `newSupplierHubDashboard.tsx` | 868 | Supplier Hub: listings, stock actions, requirements, godowns (Edge Function new-supplier-hub) | via: newSupplierHubRules, newSupplierHubService |
| `newSupplierInvoices.tsx` | 157 | Invoices and receivables; record receipt; print/save PDF (web) | via: newSupplierOpsRules, newSupplierOpsService |
| `newSupplierOrderDetail.tsx` | 235 | PO detail: credit terms, shipments, invoice generation | via: newSupplierOpsRules, newSupplierOpsService, newSupplierRealtimeService |
| `newSupplierProfile.tsx` | 61 | Supplier profile (bank/tax masked) | via: newSupplierOpsService |
| `newSupplierQuality.tsx` | 63 | Quality/compliance documents on file | via: newSupplierOpsService |
| `newSupplierQuotations.tsx` | 63 | Quotations the supplier sent | via: newSupplierOpsRules, newSupplierOpsService |
| `newSupplierSettings.tsx` | 29 | Account identity and sign out | via: newAuthSessionHelper |
| `newVerificationStatus.tsx` | 438 | Verification status, document upload, resubmission | via: newSupplierVerificationRepository, supabaseStorage, newVerificationStatusRules |
| `order/[id].tsx` | 3 | Legacy alias -> newSupplierOrderDetail | — |
| `profile.tsx` | 3 | Legacy alias -> newSupplierProfile | — |
| `publish-raw-material.tsx` | 4 | Legacy alias -> newAddIngredient | — |
| `quality-certificates/[id].tsx` | 3 | Legacy alias -> quality documents | — |
| `quality.tsx` | 3 | Legacy alias -> newSupplierQuality | — |
| `quotation/[id].tsx` | 3 | Legacy alias -> quotation list | — |
| `quotations.tsx` | 3 | Legacy alias -> newSupplierQuotations | — |

## 2. Components, shared routes and navigation used by the supplier screens

| Path | Purpose |
|---|---|
| `components/common/newSupplierOpsUi.tsx` | Supplier UI kit (`OpsScreen`, `OpsCard`, `OpsTitle`, `OpsMuted`, status styles) used by almost every supplier screen |
| `components/common/newSupplierThemeCanvas.tsx` | Supplier theme palette/canvas |
| `components/common/newSupplierPaymentRequestModal.tsx` | Modal where the supplier creates a B2B payment request for a purchase order (opened from the chat workspace) |
| `components/common/newBusinessChatWorkspace.tsx` | Shared chat workspace used by the supplier chat inbox (messages, attachments, quotations, payment cards) |
| `components/navigation/newFloatingExpandableNavigation.tsx`, `newRoleNavigationOverlay.tsx` | Role navigation overlay mounted in `app/supplier/_layout.tsx`; menu defined in `services/newRoleNavigationRules.ts` (Home, Orders, Deliveries, Chat, More) |
| `components/orders/newOrderInvoiceModal.tsx` | Invoice modal shared with orders |
| `app/shared/notifications` | Shared notifications route opened from the More menu |
| `store/useAppStore.ts` | Zustand store: auth user, `supplierProfile`, roles, toast; supplier mock lists were removed (`supplierOrders`, `supplierIngredients`, `qualityRecords` start `[]`) |

## 3. Services, repositories and libraries imported by these screens

Direct table/RPC/Edge usage found by pattern search inside each module (`.from(`, `.rpc(`, `invoke`). A module that shows "—" calls no Supabase API itself (pure rules, UI helpers or wrappers).

| Module | Lines | Used by | Tables | RPCs | Edge Function / notes |
|---|---|---|---|---|---|
| `data/repositories/newSupplierVerificationRepository` | 337 | manufacturer, supplier | supplier_audit_logs, supplier_documents, supplier_profiles | admin_review_supplier_application, admin_set_supplier_document_status, submit_supplier_application | — |
| `lib/supabase` | 101 | manufacturer, supplier | — | — | — |
| `lib/supabaseStorage` | 632 | supplier | product_images | — | — |
| `services/newAnalyticsAccess` | 21 | manufacturer, supplier | — | — | — |
| `services/newAnalyticsService` | 19 | manufacturer, supplier | — | — | — |
| `services/newAnalyticsViewModels` | 123 | manufacturer, supplier | — | — | — |
| `services/newAuthSecurityGuard` | 182 | manufacturer, supplier | — | — | — |
| `services/newAuthSessionHelper` | 65 | manufacturer, supplier | — | — | — |
| `services/newBusinessChatIdentity` | 120 | manufacturer, supplier | — | — | — |
| `services/newBusinessChatService` | 1627 | manufacturer, supplier | manufacturer_profiles, new_business_chat_quotations, new_business_conversations, new_business_messages, new_supplier_godowns, new_supplier_ingredients, new_supplier_payment_requests, supplier_profiles | new_chat_mark_read, new_chat_unread_total | new-business-chat Edge `new-business-chat`; Realtime on chat tables |
| `services/newChatFilePicker` | 190 | supplier | — | — | — |
| `services/newMarketplaceMoqService` | 19 | manufacturer, supplier | new_supplier_ingredients | new_supplier_set_min_order | — |
| `services/newOpenRequestService` | 291 | manufacturer, supplier | customer_profiles, manufacturer_profiles, new_open_request_offers, new_open_requests | new_accept_open_request_offer | new-business-chat |
| `services/newPoDeliveryStages` | 18 | manufacturer, supplier | — | — | — |
| `services/newSupplierHubRules` | 670 | manufacturer, supplier | — | — | — |
| `services/newSupplierHubService` | 467 | manufacturer, supplier | customer_profiles, new_supplier_godowns, supplier_profiles | — | new-supplier-hub Edge `new-supplier-hub` (supplier actions: supplier_dashboard, list/create/update godown, create/update/delete ingredient, adjust_stock, respond_requirement) |
| `services/newSupplierOpsRules` | 196 | manufacturer, supplier | — | — | — |
| `services/newSupplierOpsService` | 497 | manufacturer, supplier | new_business_chat_quotations, new_godown_inventory, new_godown_stock_ledger, new_ingredient_categories, new_manufacturer_requirements, new_open_requests, new_purchase_order_history, new_purchase_orders, new_shipment_stage_history, new_shipments, new_supplier_godowns, new_supplier_ingredients, new_supplier_invoice_receipts, new_supplier_payment_history, new_supplier_receivables, supplier_audit_logs, supplier_documents, supplier_profiles | new_po_grant_credit, new_po_update_status, new_ship_advance, new_ship_create, new_supplier_analytics, new_supplier_generate_invoice, new_supplier_record_receipt, new_transfer_stock, new_update_godown_and_sync_ingredients | new-shipment-proofs RPCs for PO status, credit, shipments, invoices, receipts, analytics, transfers; storage bucket `new-shipment-proofs` |
| `services/newSupplierRealtimeService` | 42 | supplier | — | — | Realtime |
| `services/newVerificationStatusRules` | 246 | manufacturer, supplier | — | — | — |
| `store/useAppStore` | 1826 | manufacturer, supplier | — | — | — |
