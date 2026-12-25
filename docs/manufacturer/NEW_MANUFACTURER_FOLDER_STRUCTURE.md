# NEW_MANUFACTURER_FOLDER_STRUCTURE — Manufacturer Role Technical Audit (Section 2)

Scope: the manufacturer role only. The folder `app/manufacturer` also contains screens that belong to the **admin** role (admin approvals, product mapping, order routing, recipe review, analytics, ingredient categories, business readiness, taste approvals); they are listed for completeness, marked ADMIN, and are **not audited** as manufacturer functionality. No file was changed by this audit.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. `app/manufacturer` — 80 files, 24,367 lines

| File | Lines | Purpose (from header comment / title / menu text) | Data access found in the file |
|---|---|---|---|
| `(tabs)/_layout.tsx` | 19 | Tab group shell (navigation is the shared floating menu) | — |
| `(tabs)/index.tsx` | 101 | Home: live overview from RPC new_mfg_home_overview (orders, stock, batches, procurement, shop requests, chats) | via: newAuthSecurityGuard, newMfgRedesignService |
| `(tabs)/more.tsx` | 249 | More menu: grouped links to every manufacturer feature; admin links only when isAdmin | — |
| `(tabs)/newBusinessChat.tsx` | 773 | Business chat with suppliers: conversations, messages, attachments, quotations, payment cards | via: newBusinessChatIdentity, newBusinessChatService |
| `(tabs)/newInventory.tsx` | 198 | Raw-material lots and ledger from new_raw_material_lots / new_raw_material_ledger | tables: new_material_receipts, new_purchase_orders, new_raw_material_ledger, new_raw_material_lots; via: newMfgRedesignService |
| `(tabs)/newManufacturerSections.tsx` | 155 | Four-stage workflow hub (Procurement, Production, QC & Packaging, Finished Goods) with next-action card | via: newManufacturerSectionsService, newMfgStages |
| `(tabs)/notebook-digitization.tsx` | 6 | Alias route that re-exports tools/notebook-digitization | — |
| `_layout.tsx` | 120 | Stack layout + role/approval guard (useProtectedRoleGuard, onboarding redirect for unapproved) | via: newAuthSecurityGuard |
| `admin-approvals.tsx` | 831 | ADMIN: approve manufacturer applications (outside manufacturer role scope) | via: manufacturerSupabaseRepository, newAuthSecurityGuard |
| `complaints.tsx` | 169 | Complaints list from seeded mock store data INITIAL_MANUFACTURER_COMPLAINTS; no navigation entry | — |
| `demand-forecasting.tsx` | 886 | Demand forecasting wizard from verified sales history | via: demandForecastingEngine, newManufacturerForecastInputService, newMfgBackendService, newSupabaseErrorKind |
| `newAdminAnalytics.tsx` | 21 | ADMIN: platform analytics (outside scope) | via: newAnalyticsAccess, newAnalyticsService, newAnalyticsViewModels |
| `newAdminBusinessReadiness.tsx` | 117 | ADMIN: business-data readiness (outside scope, unlinked) | via: newBusinessReadinessService, newReadinessModel |
| `newAdminIngredientCategories.tsx` | 54 | ADMIN: ingredient categories (outside scope, unlinked) | via: newSupplierOpsService |
| `newAdminOrderRouting.tsx` | 386 | ADMIN: unmapped order routing (outside scope) | via: newCustomerOrderService |
| `newAdminProductMapping.tsx` | 307 | ADMIN: assign products to manufacturers (outside scope) | via: newProductMappingService |
| `newAdminRecipeReview.tsx` | 329 | ADMIN: recipe review (outside scope) | via: newRecipeWorkflowService |
| `newAdminSupplierApprovals.tsx` | 757 | ADMIN: approve supplier applications (outside scope) | via: newSupplierVerificationRepository, newVerificationStatusRules |
| `newBatchDetails.tsx` | 318 | Batch detail view | via: newBatchService |
| `newCreateOpenRequest.tsx` | 290 | Create an open request (ingredient, quantity, grade, delivery location) | via: newOpenRequestService |
| `newCustomerExploreStock.tsx` | 205 | View what customers see in shop stock | tables: customer_products, new_finished_batch_stock |
| `newCustomerHomeManagement.tsx` | 169 | Customer Home content: publish/feature/order, promo line, combo offers | via: newMfgRedesignService |
| `newCustomerOrderDetails.tsx` | 1065 | Order fulfilment and dispatch controls, batch assignment | via: newCustomerOrderRules, newCustomerOrderService |
| `newCustomerOrders.tsx` | 1195 | Orders routed to this manufacturer (Edge Function new-customer-orders), Realtime | via: newCustomerOrderRules, newCustomerOrderService |
| `newDeliveries.tsx` | 97 | Delivery list (PO shipments) | tables: new_purchase_orders, new_shipments; via: newDeliveryRealtime, newPoDeliveryStages, newSupplierOpsRules |
| `newDeliveryDetails.tsx` | 115 | Delivery detail with live shipment stages | tables: new_material_receipts, new_purchase_order_history, new_purchase_orders, new_shipment_stage_history, new_shipments; via: newDeliveryRealtime, newPoDeliveryStages, newSupplierOpsRules |
| `newIncomingShopRequests.tsx` | 122 | Legacy outlet requests list from local store state (not Supabase) | — |
| `newJarPackaging.tsx` | 124 | Packaging calculator on confirmed quantity; saves packing plan | via: newBatchPackagingService, newMfgBackendService, newSimpleProductionRules |
| `newLeftoverStock.tsx` | 121 | Leftover pickle stock entry form: local state only, shows a toast, saves nothing (legacy; reachable only from an unlinked hub) | — |
| `newMakeAvailable.tsx` | 138 | Push to customer stock (explicit final action; server re-checks) | via: newBatchPackagingService, newJarPackagingRules, newMfgBackendService, newSimpleProductionRules |
| `newManufacturerChatConversation.tsx` | 41 | Wrapper that opens one chat conversation | — |
| `newManufacturerChatInbox.tsx` | 207 | Conversation inbox for the manufacturer | via: newOpenRequestService |
| `newManufacturerReports.tsx` | 496 | History and business reports with export | tables: new_batch_packing_history, new_batch_preservation, new_batch_publications, new_finished_batch_stock, new_manufacturer_requirements, new_material_receipts, new_production_batches, new_purchase_orders, new_quality_inspections, new_raw_material_ledger, new_recipes, new_supplier_payment_history, new_supplier_payment_requests; via: newAnalyticsService, newManufacturerHistory, newMfgBackendService, newReportExport |
| `newMaterialReceiving.tsx` | 733 | Material receiving: receive PO goods (accepted/rejected/damaged), photos, idempotent | tables: new_shipments; via: newDeliveryRealtime, newPhase1InventoryService, newProcurementChainRules, newPurchaseOrderWorkflow, newSupplierOpsRules |
| `newMonthlySalesPlanner.tsx` | 585 | Monthly sales and production planner (unlinked screen) | via: newManufacturerForecastInputService, newMonthlySalesPlannerService, newSupabaseErrorKind |
| `newMrpPlanner.tsx` | 94 | Material requirements vs usable stock and inbound POs | tables: customer_products, new_recipes; via: newMfgBackendService |
| `newMyIngredientRequests.tsx` | 257 | Own ingredient requirements with status, chat, receiving links, cancel | via: newSupplierHubService |
| `newOpenRequestDetails.tsx` | 224 | Open request detail: offers, accept offer, close/cancel, open chat | via: newOpenRequestService |
| `newOpenRequests.tsx` | 197 | Own open (broadcast) ingredient requests list | via: newOpenRequestService |
| `newOpeningStock.tsx` | 83 | Record opening stock from a physical count (evidence mandatory) | via: newBusinessReadinessService, newReadinessModel |
| `newOutStockManagement.tsx` | 986 | Out-of-stock management, manual availability switch | via: exploreCarouselEngine, newOutOfStockService |
| `newOutletAnalytics.tsx` | 80 | Outlet analytics computed from local store state (not Supabase) | — |
| `newOutletDispatch.tsx` | 88 | Legacy outlet dispatch from local store state (not Supabase) | — |
| `newOutletInvoices.tsx` | 91 | Legacy outlet invoices from local store state; "Paid" button only shows a toast | — |
| `newOutletOffers.tsx` | 162 | Legacy outlet offer form; local store state; hard-coded batch id BATCH-2026-042 | — |
| `newOutletOrders.tsx` | 189 | Outlet orders (Supabase new_outlet_orders); reachable only from unlinked hub newPickleOutletSales | tables: customer_products, new_outlet_orders, new_outlets; via: newMfgBackendService |
| `newOutletSalesHistory.tsx` | 40 | Outlet sales history with batch traceability | via: newMfgRedesignService |
| `newPacketCalculator.tsx` | 54 | Kilograms to 10 g – 1 kg packets (exact arithmetic; shop-owner helper) | via: newPacketConversion |
| `newPickleOutletSales.tsx` | 163 | Legacy outlet hub over local store state; no navigation entry | — |
| `newPreservationManagement.tsx` | 145 | Preservation & maturation, observations, recall batch (RPC new_recall_batch) | tables: new_batch_allocations, new_finished_batch_stock, new_production_batches; RPC: new_recall_batch; via: newSimpleProductionRules |
| `newPricePublish.tsx` | 141 | Edit/approve and publish selling prices to Customer Explore; price history | tables: new_batch_cost_statements; via: newMfgRedesignService, newPricingMath |
| `newProcurementRecords.tsx` | 57 | One card per procurement ID with quotation/payment/delivery/receipt status | via: newMfgRedesignService |
| `newProductCostInputs.tsx` | 126 | Packaging/labour/other cost entry with evidence | via: newBusinessReadinessService, newReadinessModel |
| `newProductionManagement.tsx` | 150 | Production batches list and links to next steps | tables: new_production_batches; via: newSimpleProductionRules |
| `newPurchaseOrderDetails.tsx` | 373 | PO detail with status stages, Pay Now (Razorpay B2B), Realtime updates | tables: new_supplier_payment_requests, new_supplier_receivables; via: newPurchaseOrderLifecycleService, newSupplierPaymentRules, newSupplierPaymentService |
| `newPurchaseOrders.tsx` | 251 | Purchase orders and procurement list; create PO from requirement | via: newPhase1InventoryService, newPurchaseOrderWorkflow |
| `newQualityFinishedStock.tsx` | 141 | Quality & quantity recording: confirm produced and wastage kg | tables: new_production_batches; via: newMfgBackendService, newSimpleProductionRules |
| `newRawMaterialInventory.tsx` | 217 | Raw material inventory screen (lots, thresholds, stock actions) | via: newPhase1InventoryService |
| `newRecipeDetails.tsx` | 255 | Recipe detail | via: newRecipeBackendService |
| `newRecipeForm.tsx` | 123 | Enter/edit own recipe (ingredients per kg, shelf life, maturation) | tables: customer_products, new_recipes; via: newRecipeBackendService |
| `newRecipeManagement.tsx` | 225 | Recipe list per pickle (own recipes) | tables: new_manufacturer_pickle_preparation_steps |
| `newRecipeTemplateDetails.tsx` | 295 | Template detail, stock check, use template as own recipe | via: newRecipeTemplateService |
| `newRecipeTemplates.tsx` | 188 | Recipe library (56 templates) | via: newRecipeTemplateService |
| `newRegisteredShops.tsx` | 156 | Registered outlets (Supabase new_outlets); reachable only from unlinked hub newPickleOutletSales | tables: new_outlets; via: newMfgBackendService |
| `newSalesVerification.tsx` | 147 | Verify/reject digitised sales rows | tables: new_sales_records; via: newMfgBackendService |
| `newShopOutletStock.tsx` | 94 | List unreserved quality-approved stock for shop owners | via: newMfgRedesignService, newPacketConversion |
| `newShopRequests.tsx` | 97 | Shop owner requests: approve/adjust/reject, prepare, dispatch, deliver | via: newMfgRedesignService, newPacketConversion |
| `newStartProduction.tsx` | 303 | Select pickle, draft batch ID, confirm ingredients, VERIFY & START PRODUCTION | tables: customer_products, new_production_drafts; via: newMfgBackendService, newPicklePreparationService, newSimpleProductionRules |
| `newSupplierHub.tsx` | 582 | Procurement marketplace: browse supplier listings, create requirement, open chat | via: newSupplierHubRules, newSupplierHubService |
| `newSupplierIngredientDetails.tsx` | 461 | Supplier listing details, godown location, request/confirm | via: newMarketplaceMoqRules, newMarketplaceMoqService, newSupplierHubRules, newSupplierHubService |
| `newSupplierPayments.tsx` | 52 | Supplier payments list (server-verified Razorpay status only) | via: newMfgRedesignService |
| `newVerifiedBatches.tsx` | 168 | List of verified pre-production batches | via: newBatchService |
| `onboarding-status.tsx` | 477 | Application/verification status, document upload and resubmission | — |
| `profile.tsx` | 257 | Business profile view; credential rows fall back to hard-coded sample values when the profile field is empty (finding M-05) | via: newAuthSessionHelper |
| `settings.tsx` | 151 | Plant Settings & Audit: hard-coded team list, local-only toggles and store audit log (mock); Reset-demo-data button (finding M-05) | — |
| `taste-approvals.tsx` | 255 | Admin taste approvals (table missing live) | via: manufacturerSupabaseRepository |
| `taste-complaint-classification.tsx` | 1046 | Taste feedback and complaint intelligence by pickle and batch | via: newMfgBackendService, newTasteFeedbackService |
| `taste-submissions.tsx` | 472 | Taste attribute submissions (unlinked; table missing live) | via: manufacturerSupabaseRepository |
| `tools/cost-simulator.tsx` | 1112 | Batch cost simulator: cost lines, margins, per-size price (RPC new_cost_calculate) | tables: customer_products, new_batch_cost_statements, new_production_batches, new_recipes; via: newMfgBackendService |
| `tools/notebook-digitization.tsx` | 1643 | Notebook photo/PDF OCR, review, edit, export to Excel | tables: new_sales_records; via: newMfgBackendService, newNotebookPdfRules, newNotebookPdfService, newPdfPageProcessor, newSupabaseEdgeClient, notebookExcelService |

## 2. Components, shared routes and navigation used by the manufacturer screens

| Path | Purpose |
|---|---|
| `components/manufacturer/ManufacturerOnboardingWizard.tsx` | Onboarding wizard (company, licences, documents) |
| `components/manufacturer/newAnalyticsCharts.tsx`, `newManufacturerAnalyticsDashboard.tsx` | Analytics charts/dashboard |
| `components/manufacturer/newBatchBanner.tsx`, `newBatchRecipeLinkCard.tsx`, `newBatchShelfLifeCard.tsx`, `newBatchMaturationPanel.tsx`, `newBatchAllocationHistory.tsx` | Batch UI pieces (banner, recipe link, shelf life, maturation, FIFO allocation history) |
| `components/manufacturer/newMfgUi.tsx`, `newManufacturerThemeTokens.ts`, `newWorkflowIllustrations.tsx` | Shared manufacturer UI kit, theme tokens, illustrations |
| `components/manufacturer/newNotebookPdfUpload.tsx` | Notebook PDF upload widget |
| `components/common/newManufacturerPaymentCard.tsx`, `newManufacturerThemeCanvas.tsx` | B2B payment card inside chat; role theme canvas |
| `components/navigation/newManufacturerTabBar.tsx`, `newFloatingExpandableNavigation.tsx`, `newRoleNavigationOverlay.tsx` | Role navigation; menu definitions in `services/newRoleNavigationRules.ts` (Home, Workflow, Inventory, Chat, More; Admin approvals only for admins) |
| `components/analytics/newAnalyticsDashboard.tsx` | Shared analytics dashboard |
| `app/shared/*` | Shared routes (for example notifications) opened from the More menu |
| `store/useAppStore.ts` (1,826 lines) | Zustand store: auth user, authorized roles, `manufacturerProfile`; persisted; also still holds legacy fields (see findings) |

## 3. Services, repositories and libraries imported by these screens

Direct table/RPC/Edge usage found by pattern search inside each module (`.from(`, `.rpc(`, `invoke`). A module that shows "—" calls no Supabase API itself (pure rules, UI helpers or wrappers).

| Module | Lines | Used by | Tables | RPCs | Edge Function / notes |
|---|---|---|---|---|---|
| `data/repositories/manufacturerSupabaseRepository` | 840 | manufacturer | customer_products, manufacturer_audit_logs, manufacturer_bank_details, manufacturer_documents, manufacturer_products, manufacturer_profiles, manufacturer_taste_attribute_submissions | admin_review_manufacturer_application, admin_set_manufacturer_document_status, register_manufacturer_role, review_taste_attribute_submission, submit_manufacturer_application | new-admin-verification |
| `data/repositories/newSupplierVerificationRepository` | 337 | manufacturer, supplier | supplier_audit_logs, supplier_documents, supplier_profiles | admin_review_supplier_application, admin_set_supplier_document_status, submit_supplier_application | — |
| `lib/i18n` | 925 | manufacturer | customer_profiles | — | — |
| `lib/newNativeFilePicker` | 59 | manufacturer | — | — | — |
| `lib/supabase` | 101 | manufacturer, supplier | — | — | — |
| `services/demandForecastingEngine` | 1213 | manufacturer | — | — | — |
| `services/exploreCarouselEngine` | 833 | manufacturer | — | — | — |
| `services/newAnalyticsAccess` | 21 | manufacturer, supplier | — | — | — |
| `services/newAnalyticsService` | 19 | manufacturer, supplier | — | — | — |
| `services/newAnalyticsViewModels` | 123 | manufacturer, supplier | — | — | — |
| `services/newAuthSecurityGuard` | 182 | manufacturer, supplier | — | — | — |
| `services/newAuthSessionHelper` | 65 | manufacturer, supplier | — | — | — |
| `services/newBatchPackagingService` | 37 | manufacturer | new_batch_packing, new_batch_publications, new_production_batches | — | — |
| `services/newBatchService` | 62 | manufacturer | new_batch_lot_consumption, new_production_batches | — | — |
| `services/newBusinessChatIdentity` | 120 | manufacturer, supplier | — | — | — |
| `services/newBusinessChatService` | 1627 | manufacturer, supplier | manufacturer_profiles, new_business_chat_quotations, new_business_conversations, new_business_messages, new_supplier_godowns, new_supplier_ingredients, new_supplier_payment_requests, supplier_profiles | new_chat_mark_read, new_chat_unread_total | new-business-chat Edge `new-business-chat`; Realtime on chat tables |
| `services/newBusinessReadinessService` | 68 | manufacturer | customer_products, new_ingredient_master, new_product_cost_inputs, new_product_manufacturer_map | new_admin_product_readiness, new_cost_input_review, new_cost_input_save, new_raw_opening_stock | — |
| `services/newCustomerOrderRules` | 1036 | manufacturer | — | — | — |
| `services/newCustomerOrderService` | 1004 | manufacturer | customer_orders, customer_products, new_batch_allocations, new_manufacturer_order_fulfillments, new_order_invoices, new_order_status_history, new_production_batches, notifications, order_items | — | new-customer-orders |
| `services/newDeliveryRealtime` | 71 | manufacturer | — | — | Realtime |
| `services/newJarPackagingRules` | 74 | manufacturer | — | — | — |
| `services/newManufacturerForecastInputService` | 243 | manufacturer | customer_products, new_finished_batch_stock, new_manufacturer_order_fulfillments, new_production_batches, new_raw_material_lots, new_recipe_ingredients, new_recipes, new_sales_records, order_items | — | — |
| `services/newManufacturerHistory` | 206 | manufacturer | — | — | — |
| `services/newManufacturerSectionsService` | 37 | manufacturer | new_batch_packing, new_batch_publications, new_production_batches, new_recipe_templates | — | — |
| `services/newMarketplaceMoqRules` | 19 | manufacturer | — | — | — |
| `services/newMarketplaceMoqService` | 19 | manufacturer, supplier | new_supplier_ingredients | new_supplier_set_min_order | — |
| `services/newMfgBackendService` | 100 | manufacturer | — | — | — |
| `services/newMfgRedesignService` | 229 | manufacturer | customer_products, new_combo_offers, new_outlet_stock_listings, new_product_price_history, new_purchase_orders, new_quotation_versions, new_shop_owner_profiles, new_shop_requests, new_supplier_payment_requests | new_quotation_request_revision | — |
| `services/newMfgStages` | 63 | manufacturer | — | — | — |
| `services/newMonthlySalesPlannerService` | 279 | manufacturer | — | — | — |
| `services/newNotebookPdfRules` | 316 | manufacturer | — | — | — |
| `services/newNotebookPdfService` | 308 | manufacturer | — | — | new-notebook-tools |
| `services/newOpenRequestService` | 291 | manufacturer, supplier | customer_profiles, manufacturer_profiles, new_open_request_offers, new_open_requests | new_accept_open_request_offer | new-business-chat |
| `services/newOutOfStockService` | 457 | manufacturer | customer_products, new_customer_stock_notifications, new_finished_batch_stock | new_manufacturer_set_manual_availability | new-stock-availability |
| `services/newPacketConversion` | 51 | manufacturer | — | — | — |
| `services/newPdfPageProcessor` | 125 | manufacturer | — | — | — |
| `services/newPhase1InventoryService` | 313 | manufacturer | new_manufacturer_requirements, new_purchase_orders, new_raw_material_ledger, new_raw_material_lots | new_po_update_status, new_receive_goods | — |
| `services/newPicklePreparationService` | 71 | manufacturer | new_manufacturer_pickle_preparation_steps | — | — |
| `services/newPoDeliveryStages` | 18 | manufacturer, supplier | — | — | — |
| `services/newPricingMath` | 38 | manufacturer | — | — | — |
| `services/newProcurementChainRules` | 427 | manufacturer | — | — | — |
| `services/newProductMappingService` | 143 | manufacturer | — | new_admin_assign_product, new_admin_manufacturer_options, new_admin_mapping_history, new_admin_mapping_overview, new_admin_unassign_product | — |
| `services/newPurchaseOrderLifecycleService` | 284 | manufacturer | new_batch_preservation, new_finished_batch_stock, new_manufacturer_requirements, new_material_receipts, new_production_batches, new_purchase_orders, new_raw_material_lots | — | — |
| `services/newPurchaseOrderWorkflow` | 63 | manufacturer | — | new_po_from_requirement | new-procurement Edge `new-procurement` (only `receiving_queue`) + RPC `new_po_from_requirement` |
| `services/newReadinessModel` | 147 | manufacturer | — | — | — |
| `services/newRecipeBackendService` | 137 | manufacturer | customer_products, new_recipes | — | — |
| `services/newRecipeTemplateService` | 215 | manufacturer | new_recipe_templates | new_recipe_from_template, new_recipe_template_stock_check, new_recipe_use_verified_template | — |
| `services/newRecipeWorkflowService` | 151 | manufacturer | new_recipe_audit, new_recipe_templates | new_admin_recipe_queue, new_admin_template_set_validation, new_recipe_template_verify, new_recipe_validation_report | — |
| `services/newReportExport` | 87 | manufacturer | — | — | — |
| `services/newSimpleProductionRules` | 101 | manufacturer | — | — | — |
| `services/newSupabaseEdgeClient` | 253 | manufacturer | — | — | — |
| `services/newSupabaseErrorKind` | 72 | manufacturer | — | — | — |
| `services/newSupplierHubRules` | 670 | manufacturer, supplier | — | — | — |
| `services/newSupplierHubService` | 467 | manufacturer, supplier | customer_profiles, new_supplier_godowns, supplier_profiles | — | new-supplier-hub Edge Function `new-supplier-hub` (manufacturer actions: marketplace, get_listing, manufacturer_requirements, submit_requirement) |
| `services/newSupplierOpsRules` | 196 | manufacturer, supplier | — | — | — |
| `services/newSupplierOpsService` | 497 | manufacturer, supplier | new_business_chat_quotations, new_godown_inventory, new_godown_stock_ledger, new_ingredient_categories, new_manufacturer_requirements, new_open_requests, new_purchase_order_history, new_purchase_orders, new_shipment_stage_history, new_shipments, new_supplier_godowns, new_supplier_ingredients, new_supplier_invoice_receipts, new_supplier_payment_history, new_supplier_receivables, supplier_audit_logs, supplier_documents, supplier_profiles | new_po_grant_credit, new_po_update_status, new_ship_advance, new_ship_create, new_supplier_analytics, new_supplier_generate_invoice, new_supplier_record_receipt, new_transfer_stock, new_update_godown_and_sync_ingredients | new-shipment-proofs |
| `services/newSupplierPaymentRules` | 455 | manufacturer | — | — | — |
| `services/newSupplierPaymentService` | 435 | manufacturer | — | — | Edge `new-b2b-payments` through `newPaymentApiClient` |
| `services/newTasteFeedbackService` | 133 | manufacturer | new_taste_feedback | new_manufacturer_taste_feedback, new_manufacturer_update_taste_investigation, new_submit_taste_feedback | Realtime |
| `services/newVerificationStatusRules` | 246 | manufacturer, supplier | — | — | — |
| `services/notebookExcelService` | 322 | manufacturer | — | — | — |
| `store/useAppStore` | 1826 | manufacturer, supplier | — | — | — |
