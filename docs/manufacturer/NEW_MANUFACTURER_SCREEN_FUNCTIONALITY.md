# NEW_MANUFACTURER_SCREEN_FUNCTIONALITY — Manufacturer Role Technical Audit (Section 4)

Scope: manufacturer role. Admin screens that physically live in `app/manufacturer` are listed in section M and are **not** audited as manufacturer functionality.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

Sections A–M group the screens by functional area of the role. For every screen the table gives facts extracted from the source (controls = `onPress` handlers, inputs = `<TextInput>` count, data access = direct table/RPC/Edge calls inside the screen file plus the service modules it imports, navigation targets = literal route strings in the file). The narrative above each table describes behaviour that was **read in the code**; it is not a claim that the behaviour was exercised at runtime. "Runtime status" is always one of: *Not live-tested by this audit* (default), or a documented test noted in the narrative.

---

## A. Onboarding, verification and profile

**What it does (CODE).** A newly registered manufacturer applies through `onboarding-status` (wizard component `ManufacturerOnboardingWizard`), uploads documents to the private bucket `manufacturer-documents` (own-uid folder), and submits through RPC `submit_manufacturer_application`. Until an admin approves (RPC `admin_review_manufacturer_application`), `resolveSectionAccess` limits the user to `/manufacturer/onboarding-status` and `/manufacturer/profile`. `profile` edits business details through `manufacturerSupabaseRepository`; once the application is not DRAFT/REJECTED/RESUBMISSION_REQUIRED, DB trigger `new_guard_manufacturer_profiles` locks business details and blocks non-admin changes to status/review fields (LIVE-DB function source read). `settings` is a prototype screen (see below); the real audit trail table `manufacturer_audit_logs` (28 rows) is read by the repository, not by this screen.
**Live data (LIVE-DB):** manufacturer_profiles 2 (both APPROVED); manufacturer_documents 9; manufacturer_bank_details 0.
**Mock/hard-coded content found (CODE):** `profile.tsx:103-120` shows sample values (GSTIN `36AABCS1429B1Z5`, PAN `AABCS1429B`, FSSAI `13624012000481`, a Jeedimetla address, "850 kg / shift", "12 traditional regional pickles") whenever the real profile field is empty, so a manufacturer with an incomplete profile sees credentials that are not theirs; `settings.tsx` lists a hard-coded team (K. Narayana, R. Prasad, K. Madhavi), keeps two toggles in local component state only, reads the audit trail from the local store (`INITIAL_AUDIT_LOGS`, not `manufacturer_audit_logs`) and has a **"Reset all prototype demo data"** button that resets local store state. Finding M-05.
**Runtime status:** the onboarding flow was exercised in earlier repository reports (DOCUMENTED); not re-run here.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `onboarding-status.tsx` | 477 | Application/verification status, document upload and resubmission | 6 | 0 | — | (tabs), admin-approvals | — |
| `profile.tsx` | 257 | Business profile view; credential rows fall back to hard-coded sample values when the profile field is empty (finding M-05) | 1 | 0 | via: newAuthSessionHelper | — | — |
| `settings.tsx` | 151 | Plant Settings & Audit: hard-coded team list, local-only toggles and store audit log (mock); Reset-demo-data button (finding M-05) | 1 | 0 | — | — | — |

---

## B. Shell, home and menus

**What it does (CODE).** `_layout.tsx` hosts the Stack and guards. `(tabs)/index.tsx` is Home: it loads one RPC, `new_mfg_home_overview` (SECURITY DEFINER; LIVE-DB source references `auth.uid()` and approval), and shows 18 stat cards that navigate to customer orders, inventory and procurement; it subscribes to Realtime. `(tabs)/more.tsx` has four groups (CUSTOMER, SUPPLIER, SHOP OWNER, MY BUSINESS & ACCOUNT; 22 menu entries); admin entries appear only when `isAdmin`.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `_layout.tsx` | 120 | Stack layout + role/approval guard (useProtectedRoleGuard, onboarding redirect for unapproved) | 0 | 0 | via: newAuthSecurityGuard | onboarding-status, profile | — |
| `(tabs)/_layout.tsx` | 19 | Tab group shell (navigation is the shared floating menu) | 0 | 0 | — | — | — |
| `(tabs)/index.tsx` | 101 | Home: live overview from RPC new_mfg_home_overview (orders, stock, batches, procurement, shop requests, chats) | 18 | 0 | via: newAuthSecurityGuard, newMfgRedesignService | (tabs)/newBusinessChat, (tabs)/newInventory, newCustomerHomeManagement, newCustomerOrders… | yes |
| `(tabs)/more.tsx` | 249 | More menu: grouped links to every manufacturer feature; admin links only when isAdmin | 2 | 0 | — | admin-approvals, demand-forecasting, newAdminAnalytics, newAdminOrderRouting… | — |

---

## C. Workflow hub

**What it does (CODE).** Four-stage hub defined in `services/newMfgStages.ts`: 1 Procurement (7 steps), 2 Production (4), 3 Quality Control & Packaging (2), 4 Finished Goods & Customer Stock (2). Step counts come from `newManufacturerSectionsRules` over live Supabase queries; a step without a matching section shows `null`, never a fake zero. Realtime subscription on the screen.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `(tabs)/newManufacturerSections.tsx` | 155 | Four-stage workflow hub (Procurement, Production, QC & Packaging, Finished Goods) with next-action card | 3 | 0 | via: newManufacturerSectionsService, newMfgStages | — | yes |

---

## D. Procurement, supplier marketplace and chat

**What it does (CODE).** The manufacturer browses supplier listings (`new-supplier-hub` actions `marketplace`, `get_listing`), submits a requirement (`submit_requirement`), tracks requirements per procurement ID, publishes open requests (insert via `newOpenRequestService`, offers read under RLS) and accepts an offer (RPC `new_accept_open_request_offer`). Negotiation happens in Business Chat (`new-business-chat`: conversations, messages, attachments to bucket `business-chat-attachments`, quotations; manufacturer can request a revision through RPC `new_quotation_request_revision`). A purchase order is created from an accepted/fulfilled requirement (RPC `new_po_from_requirement`, idempotent). **Pay Now** on `newPurchaseOrderDetails` calls `new-b2b-payments` `pay_now`; the Razorpay checkout result is verified server-side (`verify`) and only `captured` payments with matching amount/order mark the request PAID.
**Live data (LIVE-DB):** manufacturer requirements 7 (all fulfilled), open requests 2, offers 1, purchase orders 12, chat conversations 14 / messages 88 / quotations 12, B2B payment requests 10 (all PAID, Razorpay mode `test`).
**Payment evidence boundary:** the 10 PAID rows plus 20 history rows are consistent with the repository test script `supabase/tests/new_razorpay_b2b_payment_test.cjs` (labelled E2E-PAY test data); who created them is not recorded. No FAILED/CANCELLED B2B row exists, so failure, cancel, abandon and webhook paths are **NOT VERIFIED**.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newSupplierHub.tsx` | 582 | Procurement marketplace: browse supplier listings, create requirement, open chat | 6 | 0 | via: newSupplierHubRules, newSupplierHubService | newManufacturerChatConversation, newManufacturerChatInbox, newMyIngredientRequests, newSupplierIngredientDetails | — |
| `newSupplierIngredientDetails.tsx` | 461 | Supplier listing details, godown location, request/confirm | 4 | 0 | via: newMarketplaceMoqRules, newMarketplaceMoqService, newSupplierHubRules, newSupplierHubService | newManufacturerChatConversation, newMyIngredientRequests | — |
| `newMyIngredientRequests.tsx` | 257 | Own ingredient requirements with status, chat, receiving links, cancel | 5 | 0 | via: newSupplierHubService | newManufacturerChatConversation, newMaterialReceiving, newSupplierHub, newSupplierIngredientDetails | — |
| `newOpenRequests.tsx` | 197 | Own open (broadcast) ingredient requests list | 3 | 0 | via: newOpenRequestService | newCreateOpenRequest | — |
| `newCreateOpenRequest.tsx` | 290 | Create an open request (ingredient, quantity, grade, delivery location) | 5 | 7 | via: newOpenRequestService | newOpenRequests | — |
| `newOpenRequestDetails.tsx` | 224 | Open request detail: offers, accept offer, close/cancel, open chat | 5 | 0 | via: newOpenRequestService | newManufacturerChatConversation | — |
| `newPurchaseOrders.tsx` | 251 | Purchase orders and procurement list; create PO from requirement | 3 | 0 | via: newPhase1InventoryService, newPurchaseOrderWorkflow | newSupplierHub | — |
| `newPurchaseOrderDetails.tsx` | 373 | PO detail with status stages, Pay Now (Razorpay B2B), Realtime updates | 3 | 0 | tables: new_supplier_payment_requests, new_supplier_receivables; via: newPurchaseOrderLifecycleService, newSupplierPaymentRules, newSupplierPaymentService | newDeliveryDetails, newPurchaseOrders | yes |
| `newSupplierPayments.tsx` | 52 | Supplier payments list (server-verified Razorpay status only) | 0 | 0 | via: newMfgRedesignService | — | — |
| `newProcurementRecords.tsx` | 57 | One card per procurement ID with quotation/payment/delivery/receipt status | 1 | 0 | via: newMfgRedesignService | newPurchaseOrderDetails | — |
| `(tabs)/newBusinessChat.tsx` | 773 | Business chat with suppliers: conversations, messages, attachments, quotations, payment cards | 9 | 2 | via: newBusinessChatIdentity, newBusinessChatService | newManufacturerChatConversation, newSupplierHub | — |
| `newManufacturerChatInbox.tsx` | 207 | Conversation inbox for the manufacturer | 2 | 0 | via: newOpenRequestService | newCreateOpenRequest, newManufacturerChatConversation | — |
| `newManufacturerChatConversation.tsx` | 41 | Wrapper that opens one chat conversation | 0 | 0 | — | — | — |

---

## E. Receiving and raw-material inventory

**What it does (CODE).** `newMaterialReceiving` calls RPC `new_receive_goods` (received = accepted + rejected + damaged; idempotency key; receipt photos to bucket `material-receipt-photos`); queue comes from Edge Function `new-procurement` `receiving_queue`. Raw stock appears in `newRawMaterialInventory` and the Inventory tab from `new_raw_material_lots` / `new_raw_material_ledger`; `newOpeningStock` calls RPC `new_raw_opening_stock` (evidence mandatory; approved manufacturer gate in function source). `newMrpPlanner` computes requirements vs usable stock and inbound POs.
**Live data (LIVE-DB):** material receipts 15, raw lots 16, ledger entries 20, godown inventory view 1 row.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newMaterialReceiving.tsx` | 733 | Material receiving: receive PO goods (accepted/rejected/damaged), photos, idempotent | 8 | 9 | tables: new_shipments; via: newDeliveryRealtime, newPhase1InventoryService, newProcurementChainRules, newPurchaseOrderWorkflow, newSupplierOpsRules | newDeliveries, newDeliveryDetails, newRawMaterialInventory, newSupplierHub | — |
| `newDeliveries.tsx` | 97 | Delivery list (PO shipments) | 1 | 0 | tables: new_purchase_orders, new_shipments; via: newDeliveryRealtime, newPoDeliveryStages, newSupplierOpsRules | newDeliveryDetails | — |
| `newDeliveryDetails.tsx` | 115 | Delivery detail with live shipment stages | 1 | 0 | tables: new_material_receipts, new_purchase_order_history, new_purchase_orders, new_shipment_stage_history, new_shipments; via: newDeliveryRealtime, newPoDeliveryStages, newSupplierOpsRules | newMaterialReceiving | — |
| `newRawMaterialInventory.tsx` | 217 | Raw material inventory screen (lots, thresholds, stock actions) | 0 | 0 | via: newPhase1InventoryService | — | — |
| `(tabs)/newInventory.tsx` | 198 | Raw-material lots and ledger from new_raw_material_lots / new_raw_material_ledger | 2 | 0 | tables: new_material_receipts, new_purchase_orders, new_raw_material_ledger, new_raw_material_lots; via: newMfgRedesignService | newOpeningStock | yes |
| `newOpeningStock.tsx` | 83 | Record opening stock from a physical count (evidence mandatory) | 2 | 7 | via: newBusinessReadinessService, newReadinessModel | — | — |
| `newMrpPlanner.tsx` | 94 | Material requirements vs usable stock and inbound POs | 1 | 1 | tables: customer_products, new_recipes; via: newMfgBackendService | — | — |

---

## F. Recipes

**What it does (CODE).** 56 recipe templates (`new_recipe_templates`, LIVE-DB 56). A manufacturer copies a template into an own recipe (`new_recipe_from_template`, `new_recipe_use_verified_template`), edits ingredients per kg, shelf life and maturation (`newRecipeForm`), and stock-checks a template for a planned quantity (`new_recipe_template_stock_check`). Admin review RPCs (`new_recipe_review`, `new_recipe_set_evidence`, `new_recipe_template_verify`) check admin role in the function source (LIVE-DB). `newRecipeDetails` has no inbound link (orphan).
**Live data (LIVE-DB):** recipes 3, recipe ingredients 18, recipe audit rows 47.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newRecipeManagement.tsx` | 225 | Recipe list per pickle (own recipes) | 1 | 1 | tables: new_manufacturer_pickle_preparation_steps | — | — |
| `newRecipeForm.tsx` | 123 | Enter/edit own recipe (ingredients per kg, shelf life, maturation) | 4 | 6 | tables: customer_products, new_recipes; via: newRecipeBackendService | — | — |
| `newRecipeDetails.tsx` | 255 | Recipe detail | 5 | 0 | via: newRecipeBackendService | — | — |
| `newRecipeTemplates.tsx` | 188 | Recipe library (56 templates) | 4 | 1 | via: newRecipeTemplateService | — | — |
| `newRecipeTemplateDetails.tsx` | 295 | Template detail, stock check, use template as own recipe | 6 | 1 | via: newRecipeTemplateService | newRecipeManagement | — |

---

## G. Production, preservation, QC and packaging

**What it does (CODE).** Start: select a pickle (draft row in `new_production_drafts`), confirm ingredient stock, press "VERIFY & START PRODUCTION" → RPC `new_start_production_from_draft` (raises 42501 unless approved manufacturer; LIVE-DB source). Preservation & maturation: observations and completion; **Confirm recall** calls RPC `new_recall_batch` (owner or admin; reason ≥ 3 characters). Quality: "CONFIRM PRODUCTION QUANTITY" calls RPC `new_complete_production` (owner only, status IN_PRODUCTION, produced > 0, wastage ≤ produced, produced ≤ 125 % of plan). Packaging: "CONFIRM PACKAGING" saves the pack plan (`newBatchPackagingService`; jar sizes 250 g/500 g/1 kg, never above finished kg). Make Available: "PUSH TO CUSTOMER STOCK" then "Confirm — Push to Customer Stock" → `publish()` → RPC `new_batch_publish` (approved manufacturer gate in source).
**Live data (LIVE-DB):** production batches 2 (IN_PRODUCTION 1, QC_APPROVED 1), drafts 1, finished stock 1, batch packing 1, publications 1, preservation 2, quality inspections 1.
**Runtime status:** the whole chain was exercised by rolled-back SQL tests and a prior E2E (DOCUMENTED: `docs/new_MFG14_E2E_TEST_REPORT.md`, `docs/new_DIRECT_PRODUCTION_REPORT.md`, `docs/new_SIMPLIFIED_MANUFACTURER_WORKFLOW_REPORT.md`); the screens were not driven in this audit.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newStartProduction.tsx` | 303 | Select pickle, draft batch ID, confirm ingredients, VERIFY & START PRODUCTION | 9 | 2 | tables: customer_products, new_production_drafts; via: newMfgBackendService, newPicklePreparationService, newSimpleProductionRules | newPreservationManagement, newProductionManagement | — |
| `newProductionManagement.tsx` | 150 | Production batches list and links to next steps | 5 | 0 | tables: new_production_batches; via: newSimpleProductionRules | newJarPackaging, newMakeAvailable, newPreservationManagement, newQualityFinishedStock… | — |
| `newPreservationManagement.tsx` | 145 | Preservation & maturation, observations, recall batch (RPC new_recall_batch) | 5 | 1 | tables: new_batch_allocations, new_finished_batch_stock, new_production_batches; RPC: new_recall_batch; via: newSimpleProductionRules | newQualityFinishedStock | — |
| `newQualityFinishedStock.tsx` | 141 | Quality & quantity recording: confirm produced and wastage kg | 3 | 2 | tables: new_production_batches; via: newMfgBackendService, newSimpleProductionRules | newJarPackaging, newPreservationManagement | — |
| `newJarPackaging.tsx` | 124 | Packaging calculator on confirmed quantity; saves packing plan | 3 | 1 | via: newBatchPackagingService, newMfgBackendService, newSimpleProductionRules | newMakeAvailable | — |
| `newMakeAvailable.tsx` | 138 | Push to customer stock (explicit final action; server re-checks) | 5 | 1 | via: newBatchPackagingService, newJarPackagingRules, newMfgBackendService, newSimpleProductionRules | newCustomerExploreStock, newJarPackaging | — |
| `newBatchDetails.tsx` | 318 | Batch detail view | 3 | 0 | via: newBatchService | newVerifiedBatches, tools/cost-simulator | — |
| `newVerifiedBatches.tsx` | 168 | List of verified pre-production batches | 2 | 0 | via: newBatchService | newBatchDetails, newStartProduction | — |
| `newLeftoverStock.tsx` | 121 | Leftover pickle stock entry form: local state only, shows a toast, saves nothing (legacy; reachable only from an unlinked hub) | 2 | 6 | — | — | — |
| `newPacketCalculator.tsx` | 54 | Kilograms to 10 g – 1 kg packets (exact arithmetic; shop-owner helper) | 0 | 0 | via: newPacketConversion | — | — |

---

## H. Cost and pricing

**What it does (CODE).** `tools/cost-simulator` calls RPC `new_cost_calculate` (owner or admin; produced kg must be > 0; saves to `new_batch_cost_statements`, LIVE-DB rows 0). `newProductCostInputs` saves packaging/labour/other cost with evidence (`new_cost_input_save`, gated by `new_pci_can_enter(product)`; rows 0). `newPricePublish` approves and publishes selling prices to Customer Explore, with price history (`new_product_price_history`, rows 0).
**Pricing caveat (DOCUMENTED, earlier pricing investigation):** the 16 product prices were deliberately left unchanged; the owner has not approved the price-source option. See the technical report.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `tools/cost-simulator.tsx` | 1112 | Batch cost simulator: cost lines, margins, per-size price (RPC new_cost_calculate) | 26 | 13 | tables: customer_products, new_batch_cost_statements, new_production_batches, new_recipes; via: newMfgBackendService | newPricePublish, newStartProduction | — |
| `newPricePublish.tsx` | 141 | Edit/approve and publish selling prices to Customer Explore; price history | 6 | 0 | tables: new_batch_cost_statements; via: newMfgRedesignService, newPricingMath | newProductCostInputs, tools/cost-simulator | — |
| `newProductCostInputs.tsx` | 126 | Packaging/labour/other cost entry with evidence | 6 | 4 | via: newBusinessReadinessService, newReadinessModel | — | — |

---

## I. Customer orders and storefront

**What it does (CODE).** `newCustomerOrders` / `newCustomerOrderDetails` call Edge Function `new-customer-orders` (`manufacturer_orders`, `manufacturer_batches`, `assign_batches`, `update_status`, `get_invoice`, `invoice_pdf`); the function strips other manufacturers' items, customer e-mail and payment references (CODE comment in `loadManufacturerOrders`). `newOutStockManagement` toggles manual availability (RPC `new_manufacturer_set_manual_availability`; approved manufacturer or admin). `newCustomerHomeManagement` manages customer-home content.
**Live data (LIVE-DB):** manufacturer order fulfilments 16, customer orders 16, order items 19, status history 47, combo offers 2.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newCustomerOrders.tsx` | 1195 | Orders routed to this manufacturer (Edge Function new-customer-orders), Realtime | 29 | 2 | via: newCustomerOrderRules, newCustomerOrderService | newAdminOrderRouting, newCustomerOrderDetails | yes |
| `newCustomerOrderDetails.tsx` | 1065 | Order fulfilment and dispatch controls, batch assignment | 18 | 5 | via: newCustomerOrderRules, newCustomerOrderService | — | yes |
| `newOutStockManagement.tsx` | 986 | Out-of-stock management, manual availability switch | 10 | 1 | via: exploreCarouselEngine, newOutOfStockService | — | — |
| `newCustomerExploreStock.tsx` | 205 | View what customers see in shop stock | 0 | 0 | tables: customer_products, new_finished_batch_stock | — | — |
| `newCustomerHomeManagement.tsx` | 169 | Customer Home content: publish/feature/order, promo line, combo offers | 9 | 0 | via: newMfgRedesignService | newOutStockManagement | — |

---

## J. Shop owners and outlets

**Two generations of code live side by side (CODE).** *Supabase-backed (current):* `newShopRequests` (via `newMfgRedesignService`, Realtime), `newShopOutletStock`, `newOutletSalesHistory`, `newRegisteredShops` (`new_outlets`), `newOutletOrders` (`new_outlet_orders`). *Local-state (legacy, finding M-06):* `newIncomingShopRequests`, `newOutletOffers`, `newOutletDispatch`, `newOutletInvoices`, `newOutletAnalytics`, `newPickleOutletSales` read and write Zustand arrays `outletRequests/outletOffers/outletOrders/outletShops` (initialised `[]`, persisted on the device) — nothing is sent to Supabase; e.g. `newOutletInvoices` "Paid" only shows a toast and `newOutletOffers` hard-codes batch id `BATCH-2026-042`. `newPickleOutletSales` (the hub that links the legacy screens and also `newRegisteredShops`/`newOutletOrders`) has no inbound navigation, so `newRegisteredShops` and `newOutletOrders` are unreachable from the app menus.
**Live data (LIVE-DB):** outlets 2, shop requests 0, outlet orders 0, outlet stock listings 0 — no live shop-owner flow has run.

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `newShopRequests.tsx` | 97 | Shop owner requests: approve/adjust/reject, prepare, dispatch, deliver | 7 | 0 | via: newMfgRedesignService, newPacketConversion | — | yes |
| `newIncomingShopRequests.tsx` | 122 | Legacy outlet requests list from local store state (not Supabase) | 2 | 0 | — | — | — |
| `newShopOutletStock.tsx` | 94 | List unreserved quality-approved stock for shop owners | 4 | 0 | via: newMfgRedesignService, newPacketConversion | newPacketCalculator | — |
| `newRegisteredShops.tsx` | 156 | Registered outlets (Supabase new_outlets); reachable only from unlinked hub newPickleOutletSales | 5 | 5 | tables: new_outlets; via: newMfgBackendService | — | — |
| `newOutletOrders.tsx` | 189 | Outlet orders (Supabase new_outlet_orders); reachable only from unlinked hub newPickleOutletSales | 9 | 3 | tables: customer_products, new_outlet_orders, new_outlets; via: newMfgBackendService | — | — |
| `newOutletDispatch.tsx` | 88 | Legacy outlet dispatch from local store state (not Supabase) | 1 | 0 | — | — | — |
| `newOutletInvoices.tsx` | 91 | Legacy outlet invoices from local store state; "Paid" button only shows a toast | 1 | 0 | — | — | — |
| `newOutletOffers.tsx` | 162 | Legacy outlet offer form; local store state; hard-coded batch id BATCH-2026-042 | 3 | 2 | — | — | — |
| `newOutletAnalytics.tsx` | 80 | Outlet analytics computed from local store state (not Supabase) | 0 | 0 | — | — | — |
| `newOutletSalesHistory.tsx` | 40 | Outlet sales history with batch traceability | 1 | 0 | via: newMfgRedesignService | newOutletAnalytics | — |
| `newPickleOutletSales.tsx` | 163 | Legacy outlet hub over local store state; no navigation entry | 1 | 0 | — | newIncomingShopRequests, newLeftoverStock, newOutletAnalytics, newOutletDispatch… | — |

---

## K. Analytics, forecasting and reports

**What it does (CODE).** `demand-forecasting` builds a forecast from verified sales history (`new_sales_records`, 56 rows); `newManufacturerReports` produces history/business reports with export; `newMonthlySalesPlanner` has no inbound link (orphan). A search of app code found no remaining query to the legacy tables named in the 2026-12-19 visual report (`supplier_ingredients`, `quotations`, `quality_records`, `fpo_request_recipients`, `fpo_quotes`, `purchase_orders`).

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `demand-forecasting.tsx` | 886 | Demand forecasting wizard from verified sales history | 5 | 1 | via: demandForecastingEngine, newManufacturerForecastInputService, newMfgBackendService, newSupabaseErrorKind | newProductionManagement, newSalesVerification, tools/notebook-digitization | — |
| `newMonthlySalesPlanner.tsx` | 585 | Monthly sales and production planner (unlinked screen) | 11 | 0 | via: newManufacturerForecastInputService, newMonthlySalesPlannerService, newSupabaseErrorKind | newProductionManagement | — |
| `newManufacturerReports.tsx` | 496 | History and business reports with export | 10 | 0 | tables: new_batch_packing_history, new_batch_preservation, new_batch_publications, new_finished_batch_stock, new_manufacturer_requirements, new_material_receipts, new_production_batches, new_purchase_orders, new_quality_inspections, new_raw_material_ledger, new_recipes, new_supplier_payment_history, new_supplier_payment_requests; via: newAnalyticsService, newManufacturerHistory, newMfgBackendService, newReportExport | — | — |

---

## L. Notebook digitization and sales verification

**What it does (CODE).** Notebook photo/PDF is uploaded to private bucket `new-notebook-uploads`, OCR runs in Edge Function `new-notebook-tools` `notebook_ocr` (approved manufacturer only), rows are reviewed/edited, exported to Excel, and verified in `newSalesVerification`. OCR quality on real handwritten notebooks is NOT VERIFIED (unit parser tests only: `notebookOcrParser`, `newNotebookPdfRules`).

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `tools/notebook-digitization.tsx` | 1643 | Notebook photo/PDF OCR, review, edit, export to Excel | 18 | 12 | tables: new_sales_records; via: newMfgBackendService, newNotebookPdfRules, newNotebookPdfService, newPdfPageProcessor, newSupabaseEdgeClient, notebookExcelService | demand-forecasting, newSalesVerification | — |
| `(tabs)/notebook-digitization.tsx` | 6 | Alias route that re-exports tools/notebook-digitization | 0 | 0 | — | — | — |
| `newSalesVerification.tsx` | 147 | Verify/reject digitised sales rows | 2 | 0 | tables: new_sales_records; via: newMfgBackendService | — | — |

---

## M. Taste feedback and complaints (and admin screens that live in this folder)

**Taste/complaints.** `taste-complaint-classification` reads customer taste feedback through RPC `new_manufacturer_taste_feedback` and updates investigations (`new_manufacturer_update_taste_investigation`). `taste-submissions` / `taste-approvals` call table `manufacturer_taste_attribute_submissions` and RPC `review_taste_attribute_submission` through `data/repositories/manufacturerSupabaseRepository.ts:565-610`; **neither object exists in the live database** (LIVE-DB `pg_class` / `pg_proc`; no SQL in the repo creates them), so those two screens cannot work. `complaints` reads the seeded mock array `INITIAL_MANUFACTURER_COMPLAINTS` (two invented complaints, e.g. CMP-2026-1042) and is an orphan, **but** the same mock array drives the "open general complaints" count in the subtitle of the More-menu entry "Taste Feedback & Complaint Intelligence" (`(tabs)/more.tsx:21,38`), so a manufacturer sees a complaint count that is not real (finding M-05).
**Admin screens in this folder (out of scope):** `admin-approvals`, `newAdminSupplierApprovals` (both in the client `ADMIN_ROUTES` gate), `newAdminProductMapping`, `newAdminOrderRouting`, `newAdminRecipeReview`, `newAdminAnalytics`, `newAdminBusinessReadiness`, `newAdminIngredientCategories` (not client-gated; server RPCs check super admin — LIVE-DB source of `new_admin_assign_product`, `new_admin_unassign_product`, `new_admin_mapping_overview`, `new_admin_mapping_history`, `new_admin_manufacturer_options` read: all call `is_super_admin()`).

| Screen | Lines | Purpose | Controls | Inputs | Data access | Navigates to | Realtime |
|---|---|---|---|---|---|---|---|
| `taste-complaint-classification.tsx` | 1046 | Taste feedback and complaint intelligence by pickle and batch | 7 | 7 | via: newMfgBackendService, newTasteFeedbackService | — | — |
| `taste-submissions.tsx` | 472 | Taste attribute submissions (unlinked; table missing live) | 10 | 2 | via: manufacturerSupabaseRepository | — | — |
| `taste-approvals.tsx` | 255 | Admin taste approvals (table missing live) | 4 | 1 | via: manufacturerSupabaseRepository | — | — |
| `complaints.tsx` | 169 | Complaints list from seeded mock store data INITIAL_MANUFACTURER_COMPLAINTS; no navigation entry | 3 | 0 | — | preservation | — |
| `admin-approvals.tsx` | 831 | ADMIN: approve manufacturer applications (outside manufacturer role scope) | 12 | 3 | via: manufacturerSupabaseRepository, newAuthSecurityGuard | newAdminSupplierApprovals | — |
| `newAdminSupplierApprovals.tsx` | 757 | ADMIN: approve supplier applications (outside scope) | 14 | 4 | via: newSupplierVerificationRepository, newVerificationStatusRules | admin-approvals | — |
| `newAdminProductMapping.tsx` | 307 | ADMIN: assign products to manufacturers (outside scope) | 7 | 3 | via: newProductMappingService | — | — |
| `newAdminOrderRouting.tsx` | 386 | ADMIN: unmapped order routing (outside scope) | 3 | 1 | via: newCustomerOrderService | — | — |
| `newAdminRecipeReview.tsx` | 329 | ADMIN: recipe review (outside scope) | 10 | 6 | via: newRecipeWorkflowService | — | — |
| `newAdminAnalytics.tsx` | 21 | ADMIN: platform analytics (outside scope) | 0 | 0 | via: newAnalyticsAccess, newAnalyticsService, newAnalyticsViewModels | — | — |
| `newAdminBusinessReadiness.tsx` | 117 | ADMIN: business-data readiness (outside scope, unlinked) | 5 | 1 | via: newBusinessReadinessService, newReadinessModel | newAdminProductMapping, newAdminRecipeReview, newOpeningStock, newProductCostInputs | — |
| `newAdminIngredientCategories.tsx` | 54 | ADMIN: ingredient categories (outside scope, unlinked) | 2 | 0 | via: newSupplierOpsService | — | — |

---

## Coverage check

Screens in the folder: 80; screens placed in a section above: 80; not placed: none.

## Cross-cutting UI behaviour (CODE)

* **Loading / empty / error states** are implemented per screen with the shared `newMfgUi` kit; screens that depend on missing objects (taste submissions) would show the raw database error. Full per-state verification: NOT VERIFIED.
* **Theme:** all screens import React Native through `@/theme/newThemedReactNative`; the light/dark theme is applied app-wide (unit tests `newManufacturerThemeRules`).
* **Refresh:** screens that show live operational data subscribe to Supabase Realtime (column "Realtime" = yes).
