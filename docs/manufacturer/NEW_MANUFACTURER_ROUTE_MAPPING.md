# NEW_MANUFACTURER_ROUTE_MAPPING — Manufacturer Role Technical Audit (Section 3)

Scope: the manufacturer role only. The folder `app/manufacturer` also contains screens that belong to the **admin** role (admin approvals, product mapping, order routing, recipe review, analytics, ingredient categories, business readiness, taste approvals); they are listed for completeness, marked ADMIN, and are **not audited** as manufacturer functionality. No file was changed by this audit.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Counts (computed from the file list)

* Route files under `app/manufacturer`: **80** = 78 screens + 2 layout files.
* Screens by kind: stack **72**, tab **6**, dynamic (`[id]`) **0**; of all screens, **1** are thin alias/wrapper files (≤ 8 lines) that re-export another screen.

## 2. Guard model

* **Layout guard (CODE `app/manufacturer/_layout.tsx:13`, `services/newAuthSecurityGuard.ts`)** — `useProtectedRoleGuard('manufacturer')` redirects signed-out users to `/auth/login` and calls `resolveSectionAccess` (`services/newVerificationStatusRules.ts:219`): the user must hold the `manufacturer` role (admins pass); a manufacturer whose profile status is not Approved can only open `/manufacturer/onboarding-status` and `/manufacturer/profile` (everything else redirects to `/manufacturer/onboarding-status`); non-admins are redirected away from `ADMIN_ROUTES` = `/manufacturer/admin-approvals` and `/manufacturer/newAdminSupplierApprovals`. The layout also runs a second effect (lines 29-39) with the same unapproved-user rule.
* **What the guard does not cover:** the other admin screens in the folder (`newAdminProductMapping`, `newAdminOrderRouting`, `newAdminRecipeReview`, `newAdminAnalytics`, `newAdminBusinessReadiness`, `newAdminIngredientCategories`, `taste-approvals`) are not in `ADMIN_ROUTES`, so an approved manufacturer can open them by URL; the data behind them is protected by server-side admin checks (LIVE-DB: every `new_admin_*` RPC and `admin_*` RPC checks `is_admin`/role; see the security audit). Finding L-02.
* **Server is the authority:** every data call goes through RLS or a SECURITY DEFINER RPC / Edge Function that re-checks the caller (see `NEW_MANUFACTURER_AUTH_SECURITY_AUDIT.md`). The client guard is a convenience, not a security boundary.
* **Navigation:** the floating role menu (`services/newRoleNavigationRules.ts`) lists Home, Workflow, Inventory, Chat, More (+ Admin approvals for admins) and hides itself on `/manufacturer/newManufacturerChatConversation` and `/manufacturer/onboarding-status`.

## 3. Route table

"Inbound refs" = number of other source files containing the literal route string (pattern search over `app`, `components`, `services`, `store`, `constants`, `data`, `lib`; tests excluded). "none" means no code path navigates there by literal string; it can still be reached by a deep link or through a re-exporting alias.

| URL | File | Kind | Inbound refs | Purpose |
|---|---|---|---|---|
| `/manufacturer` | `(tabs)/index.tsx` | tab | 64 (more, newBusinessChat…) | Home: live overview from RPC new_mfg_home_overview (orders, stock, batches, procurement, shop requests, chats) |
| `/manufacturer/more` | `(tabs)/more.tsx` | tab | 2 (newAuthSessionRules, newRoleNavigationRules) | More menu: grouped links to every manufacturer feature; admin links only when isAdmin |
| `/manufacturer/newBusinessChat` | `(tabs)/newBusinessChat.tsx` | tab | 4 (index, newAuthSessionRules…) | Business chat with suppliers: conversations, messages, attachments, quotations, payment cards |
| `/manufacturer/newInventory` | `(tabs)/newInventory.tsx` | tab | 4 (index, TopBar…) | Raw-material lots and ledger from new_raw_material_lots / new_raw_material_ledger |
| `/manufacturer/newManufacturerSections` | `(tabs)/newManufacturerSections.tsx` | tab | 3 (TopBar, newAuthSessionRules…) | Four-stage workflow hub (Procurement, Production, QC & Packaging, Finished Goods) with next-action card |
| `/manufacturer/notebook-digitization` | `(tabs)/notebook-digitization.tsx` | tab / alias | 0 — none | Alias route that re-exports tools/notebook-digitization |
| `/manufacturer/admin-approvals` | `admin-approvals.tsx` | stack | 9 (more, newAdminSupplierApprovals…) | ADMIN: approve manufacturer applications (outside manufacturer role scope) |
| `/manufacturer/complaints` | `complaints.tsx` | stack | 0 — none | Complaints list from seeded mock store data INITIAL_MANUFACTURER_COMPLAINTS; no navigation entry |
| `/manufacturer/demand-forecasting` | `demand-forecasting.tsx` | stack | 3 (more, notebook-digitization…) | Demand forecasting wizard from verified sales history |
| `/manufacturer/newAdminAnalytics` | `newAdminAnalytics.tsx` | stack | 1 (more) | ADMIN: platform analytics (outside scope) |
| `/manufacturer/newAdminBusinessReadiness` | `newAdminBusinessReadiness.tsx` | stack | 0 — none | ADMIN: business-data readiness (outside scope, unlinked) |
| `/manufacturer/newAdminIngredientCategories` | `newAdminIngredientCategories.tsx` | stack | 0 — none | ADMIN: ingredient categories (outside scope, unlinked) |
| `/manufacturer/newAdminOrderRouting` | `newAdminOrderRouting.tsx` | stack | 2 (more, newCustomerOrders) | ADMIN: unmapped order routing (outside scope) |
| `/manufacturer/newAdminProductMapping` | `newAdminProductMapping.tsx` | stack | 2 (more, newAdminBusinessReadiness) | ADMIN: assign products to manufacturers (outside scope) |
| `/manufacturer/newAdminRecipeReview` | `newAdminRecipeReview.tsx` | stack | 2 (more, newAdminBusinessReadiness) | ADMIN: recipe review (outside scope) |
| `/manufacturer/newAdminSupplierApprovals` | `newAdminSupplierApprovals.tsx` | stack | 2 (admin-approvals, newVerificationStatusRules) | ADMIN: approve supplier applications (outside scope) |
| `/manufacturer/newBatchDetails` | `newBatchDetails.tsx` | stack | 2 (newVerifiedBatches, newCostSimulatorBatch) | Batch detail view |
| `/manufacturer/newCreateOpenRequest` | `newCreateOpenRequest.tsx` | stack | 2 (newManufacturerChatInbox, newOpenRequests) | Create an open request (ingredient, quantity, grade, delivery location) |
| `/manufacturer/newCustomerExploreStock` | `newCustomerExploreStock.tsx` | stack | 3 (newMakeAvailable, newManufacturerAnalyticsDashboard…) | View what customers see in shop stock |
| `/manufacturer/newCustomerHomeManagement` | `newCustomerHomeManagement.tsx` | stack | 2 (index, more) | Customer Home content: publish/feature/order, promo line, combo offers |
| `/manufacturer/newCustomerOrderDetails` | `newCustomerOrderDetails.tsx` | stack | 1 (newCustomerOrders) | Order fulfilment and dispatch controls, batch assignment |
| `/manufacturer/newCustomerOrders` | `newCustomerOrders.tsx` | stack | 2 (index, TopBar) | Orders routed to this manufacturer (Edge Function new-customer-orders), Realtime |
| `/manufacturer/newDeliveries` | `newDeliveries.tsx` | stack | 4 (newMaterialReceiving, newBusinessChatWorkspace…) | Delivery list (PO shipments) |
| `/manufacturer/newDeliveryDetails` | `newDeliveryDetails.tsx` | stack | 4 (newDeliveries, newMaterialReceiving…) | Delivery detail with live shipment stages |
| `/manufacturer/newIncomingShopRequests` | `newIncomingShopRequests.tsx` | stack | 1 (newPickleOutletSales) | Legacy outlet requests list from local store state (not Supabase) |
| `/manufacturer/newJarPackaging` | `newJarPackaging.tsx` | stack | 5 (newMakeAvailable, newProductionManagement…) | Packaging calculator on confirmed quantity; saves packing plan |
| `/manufacturer/newLeftoverStock` | `newLeftoverStock.tsx` | stack | 1 (newPickleOutletSales) | Leftover pickle stock entry form: local state only, shows a toast, saves nothing (legacy; reachable only from an unlinked hub) |
| `/manufacturer/newMakeAvailable` | `newMakeAvailable.tsx` | stack | 4 (newJarPackaging, newProductionManagement…) | Push to customer stock (explicit final action; server re-checks) |
| `/manufacturer/newManufacturerChatConversation` | `newManufacturerChatConversation.tsx` | stack | 7 (newBusinessChat, newManufacturerChatInbox…) | Wrapper that opens one chat conversation |
| `/manufacturer/newManufacturerChatInbox` | `newManufacturerChatInbox.tsx` | stack | 3 (newSupplierHub, chat…) | Conversation inbox for the manufacturer |
| `/manufacturer/newManufacturerReports` | `newManufacturerReports.tsx` | stack | 2 (more, newManufacturerSectionsRules) | History and business reports with export |
| `/manufacturer/newMaterialReceiving` | `newMaterialReceiving.tsx` | stack | 7 (index, newDeliveryDetails…) | Material receiving: receive PO goods (accepted/rejected/damaged), photos, idempotent |
| `/manufacturer/newMonthlySalesPlanner` | `newMonthlySalesPlanner.tsx` | stack | 0 — none | Monthly sales and production planner (unlinked screen) |
| `/manufacturer/newMrpPlanner` | `newMrpPlanner.tsx` | stack | 1 (newMfgStages) | Material requirements vs usable stock and inbound POs |
| `/manufacturer/newMyIngredientRequests` | `newMyIngredientRequests.tsx` | stack | 4 (index, newSupplierHub…) | Own ingredient requirements with status, chat, receiving links, cancel |
| `/manufacturer/newOpenRequestDetails` | `newOpenRequestDetails.tsx` | stack | 1 (newOpenRequests) | Open request detail: offers, accept offer, close/cancel, open chat |
| `/manufacturer/newOpenRequests` | `newOpenRequests.tsx` | stack | 2 (newCreateOpenRequest, newMfgStages) | Own open (broadcast) ingredient requests list |
| `/manufacturer/newOpeningStock` | `newOpeningStock.tsx` | stack | 2 (newInventory, newAdminBusinessReadiness) | Record opening stock from a physical count (evidence mandatory) |
| `/manufacturer/newOutStockManagement` | `newOutStockManagement.tsx` | stack | 1 (newCustomerHomeManagement) | Out-of-stock management, manual availability switch |
| `/manufacturer/newOutletAnalytics` | `newOutletAnalytics.tsx` | stack | 2 (newOutletSalesHistory, newPickleOutletSales) | Outlet analytics computed from local store state (not Supabase) |
| `/manufacturer/newOutletDispatch` | `newOutletDispatch.tsx` | stack | 1 (newPickleOutletSales) | Legacy outlet dispatch from local store state (not Supabase) |
| `/manufacturer/newOutletInvoices` | `newOutletInvoices.tsx` | stack | 1 (newPickleOutletSales) | Legacy outlet invoices from local store state; "Paid" button only shows a toast |
| `/manufacturer/newOutletOffers` | `newOutletOffers.tsx` | stack | 1 (newPickleOutletSales) | Legacy outlet offer form; local store state; hard-coded batch id BATCH-2026-042 |
| `/manufacturer/newOutletOrders` | `newOutletOrders.tsx` | stack | 1 (newPickleOutletSales) | Outlet orders (Supabase new_outlet_orders); reachable only from unlinked hub newPickleOutletSales |
| `/manufacturer/newOutletSalesHistory` | `newOutletSalesHistory.tsx` | stack | 1 (more) | Outlet sales history with batch traceability |
| `/manufacturer/newPacketCalculator` | `newPacketCalculator.tsx` | stack | 2 (more, newShopOutletStock) | Kilograms to 10 g – 1 kg packets (exact arithmetic; shop-owner helper) |
| `/manufacturer/newPickleOutletSales` | `newPickleOutletSales.tsx` | stack | 0 — none | Legacy outlet hub over local store state; no navigation entry |
| `/manufacturer/newPreservationManagement` | `newPreservationManagement.tsx` | stack | 8 (newProductionManagement, newQualityFinishedStock…) | Preservation & maturation, observations, recall batch (RPC new_recall_batch) |
| `/manufacturer/newPricePublish` | `newPricePublish.tsx` | stack | 2 (more, cost-simulator) | Edit/approve and publish selling prices to Customer Explore; price history |
| `/manufacturer/newProcurementRecords` | `newProcurementRecords.tsx` | stack | 1 (more) | One card per procurement ID with quotation/payment/delivery/receipt status |
| `/manufacturer/newProductCostInputs` | `newProductCostInputs.tsx` | stack | 2 (newAdminBusinessReadiness, newPricePublish) | Packaging/labour/other cost entry with evidence |
| `/manufacturer/newProductionManagement` | `newProductionManagement.tsx` | stack | 9 (index, demand-forecasting…) | Production batches list and links to next steps |
| `/manufacturer/newPurchaseOrderDetails` | `newPurchaseOrderDetails.tsx` | stack | 2 (newProcurementRecords, newPurchaseOrders) | PO detail with status stages, Pay Now (Razorpay B2B), Realtime updates |
| `/manufacturer/newPurchaseOrders` | `newPurchaseOrders.tsx` | stack | 6 (index, newPurchaseOrderDetails…) | Purchase orders and procurement list; create PO from requirement |
| `/manufacturer/newQualityFinishedStock` | `newQualityFinishedStock.tsx` | stack | 7 (newPreservationManagement, newProductionManagement…) | Quality & quantity recording: confirm produced and wastage kg |
| `/manufacturer/newRawMaterialInventory` | `newRawMaterialInventory.tsx` | stack | 6 (index, newMaterialReceiving…) | Raw material inventory screen (lots, thresholds, stock actions) |
| `/manufacturer/newRecipeDetails` | `newRecipeDetails.tsx` | stack | 0 — none | Recipe detail |
| `/manufacturer/newRecipeForm` | `newRecipeForm.tsx` | stack | 2 (newRecipeDetails, newRecipeTemplateDetails) | Enter/edit own recipe (ingredients per kg, shelf life, maturation) |
| `/manufacturer/newRecipeManagement` | `newRecipeManagement.tsx` | stack | 3 (newRecipeTemplateDetails, newMfgStages…) | Recipe list per pickle (own recipes) |
| `/manufacturer/newRecipeTemplateDetails` | `newRecipeTemplateDetails.tsx` | stack | 1 (newRecipeTemplates) | Template detail, stock check, use template as own recipe |
| `/manufacturer/newRecipeTemplates` | `newRecipeTemplates.tsx` | stack | 2 (newManufacturerSectionsRules, newMfgStages) | Recipe library (56 templates) |
| `/manufacturer/newRegisteredShops` | `newRegisteredShops.tsx` | stack | 1 (newPickleOutletSales) | Registered outlets (Supabase new_outlets); reachable only from unlinked hub newPickleOutletSales |
| `/manufacturer/newSalesVerification` | `newSalesVerification.tsx` | stack | 2 (demand-forecasting, notebook-digitization) | Verify/reject digitised sales rows |
| `/manufacturer/newShopOutletStock` | `newShopOutletStock.tsx` | stack | 1 (more) | List unreserved quality-approved stock for shop owners |
| `/manufacturer/newShopRequests` | `newShopRequests.tsx` | stack | 2 (index, more) | Shop owner requests: approve/adjust/reject, prepare, dispatch, deliver |
| `/manufacturer/newStartProduction` | `newStartProduction.tsx` | stack | 4 (newProductionManagement, newRecipeDetails…) | Select pickle, draft batch ID, confirm ingredients, VERIFY & START PRODUCTION |
| `/manufacturer/newSupplierHub` | `newSupplierHub.tsx` | stack | 8 (newBusinessChat, newMaterialReceiving…) | Procurement marketplace: browse supplier listings, create requirement, open chat |
| `/manufacturer/newSupplierIngredientDetails` | `newSupplierIngredientDetails.tsx` | stack | 2 (newMyIngredientRequests, newSupplierHub) | Supplier listing details, godown location, request/confirm |
| `/manufacturer/newSupplierPayments` | `newSupplierPayments.tsx` | stack | 1 (more) | Supplier payments list (server-verified Razorpay status only) |
| `/manufacturer/newVerifiedBatches` | `newVerifiedBatches.tsx` | stack | 1 (newBatchDetails) | List of verified pre-production batches |
| `/manufacturer/onboarding-status` | `onboarding-status.tsx` | stack | 7 (more, _layout…) | Application/verification status, document upload and resubmission |
| `/manufacturer/profile` | `profile.tsx` | stack | 5 (more, _layout…) | Business profile view; credential rows fall back to hard-coded sample values when the profile field is empty (finding M-05) |
| `/manufacturer/settings` | `settings.tsx` | stack | 3 (more, TopBar…) | Plant Settings & Audit: hard-coded team list, local-only toggles and store audit log (mock); Reset-demo-data button (finding M-05) |
| `/manufacturer/taste-approvals` | `taste-approvals.tsx` | stack | 2 (newManufacturerThemeRules, newRoleNavigationRules) | Admin taste approvals (table missing live) |
| `/manufacturer/taste-complaint-classification` | `taste-complaint-classification.tsx` | stack | 1 (more) | Taste feedback and complaint intelligence by pickle and batch |
| `/manufacturer/taste-submissions` | `taste-submissions.tsx` | stack | 0 — none | Taste attribute submissions (unlinked; table missing live) |
| `/manufacturer/tools/cost-simulator` | `tools/cost-simulator.tsx` | stack | 3 (more, newBatchDetails…) | Batch cost simulator: cost lines, margins, per-size price (RPC new_cost_calculate) |
| `/manufacturer/tools/notebook-digitization` | `tools/notebook-digitization.tsx` | stack | 3 (more, demand-forecasting…) | Notebook photo/PDF OCR, review, edit, export to Excel |

## 4. Observations from the route inventory

* **Seven screens have no inbound navigation at all** by literal route string (CODE): `/manufacturer/complaints`, `/manufacturer/newMonthlySalesPlanner`, `/manufacturer/newPickleOutletSales`, `/manufacturer/newRecipeDetails`, `/manufacturer/taste-submissions`, `/manufacturer/newAdminBusinessReadiness`, `/manufacturer/newAdminIngredientCategories` (the last two are admin screens). Seven more are linked only from the unlinked hub `newPickleOutletSales`: `newIncomingShopRequests`, `newLeftoverStock`, `newOutletDispatch`, `newOutletInvoices`, `newOutletOffers`, `newOutletOrders`, `newRegisteredShops`. **Fourteen screens in total cannot be reached from any menu** (reachability computed from literal routes, tabs, layouts and non-screen roots such as `services/newMfgStages.ts`); they open only by typing the URL. Findings L-04, M-05, M-06.
* **Alias:** `(tabs)/notebook-digitization.tsx` is a 6-line re-export of `tools/notebook-digitization.tsx`; the More menu opens the `tools/` route.
* **Dynamic routes:** the manufacturer folder uses query parameters (`?poId=`, `?id=`) rather than `[id]` files, so there are no dynamic-segment files.
* **Stack registration:** `_layout.tsx` declares most screens with `Stack.Screen`; `newPickleOutletSales` and `newAdminIngredientCategories` are not declared (Expo Router still serves them as file routes).
