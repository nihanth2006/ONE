# NEW_MANUFACTURER_SUPABASE_DATABASE_MAPPING — Manufacturer Role Technical Audit (Section 6)

All database facts are LIVE-DB, read-only, project `evinazsokefuaxxgrmob`, 2026-12-24. No table, policy, function or row was changed. Row counts are exact `count(*)` at read time.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Summary

* Tables/views referenced by the manufacturer screens and their services (static search for `.from(`): **69** — 65 tables, 3 views, **1 missing in the live database** (`manufacturer_taste_attribute_submissions`).
* RPCs referenced: **45**; all but one exist live (`review_taste_attribute_submission` is missing). Edge Functions invoked by services: `new-supplier-hub`, `new-business-chat`, `new-b2b-payments`, `new-customer-orders`, `new-procurement`, `new-notebook-tools`, `new-stock-availability`, `new-admin-verification` (admin) — all deployed.
* All 109 public tables have RLS enabled (138 policies); 7 public views are `security_invoker=true`.
* Tables the manufacturer **writes directly** (client INSERT/UPDATE/DELETE allowed by policy): `manufacturer_profiles` (own, trigger-guarded), `manufacturer_documents` (insert own), `manufacturer_bank_details` (own), `manufacturer_products` (owner CRUD), `new_business_chat_quotations`/`conversations`/`messages` (party), `new_manufacturer_requirements` (insert), `new_open_requests` (owner ALL), `notifications` (update own). Everything else is written through SECURITY DEFINER RPCs or Edge Functions.

## 2. Tables and views

"Used by" lists up to five screens (`screen:`) and service modules that contain a `.from(<table>)` call. Policies are the policy names/commands returned by `pg_policies`.

| Table / view | Kind | Rows | RLS policies (LIVE-DB) | Used by |
|---|---|---|---|---|
| `customer_orders` | table | 16 | SELECT orders_customer_read | `newCustomerOrderService` |
| `customer_products` | table | 56 | SELECT products_anon_read, products_auth_read | `manufacturerSupabaseRepository`, `newBusinessReadinessService`, `newCustomerOrderService`, `newManufacturerForecastInputService`, `newMfgRedesignService` (+8) |
| `customer_profiles` | table | 14 | INSERT own, SELECT, UPDATE own | `i18n`, `newOpenRequestService`, `newSupplierHubService` |
| `manufacturer_audit_logs` | table | 28 | SELECT new_mfg_audit_select | `manufacturerSupabaseRepository` |
| `manufacturer_bank_details` | table | 0 | INSERT own, SELECT, UPDATE own | `manufacturerSupabaseRepository` |
| `manufacturer_documents` | table | 9 | INSERT own, SELECT | `manufacturerSupabaseRepository` |
| `manufacturer_products` | table | 0 | DELETE/INSERT/SELECT/UPDATE owner | `manufacturerSupabaseRepository` |
| `manufacturer_profiles` | table | 2 | INSERT own, SELECT, UPDATE own (+ guard trigger) | `manufacturerSupabaseRepository`, `newBusinessChatService`, `newOpenRequestService` |
| `manufacturer_taste_attribute_submissions` | **MISSING** | — | DOES NOT EXIST | `manufacturerSupabaseRepository` |
| `new_batch_allocations` | table | 1 | SELECT alloc_read | `newCustomerOrderService`, `screen:newPreservationManagement` |
| `new_batch_cost_statements` | table | 0 | SELECT own | `screen:newPricePublish`, `screen:tools/cost-simulator` |
| `new_batch_lot_consumption` | table | 2 | SELECT batch_cons_read | `newBatchService` |
| `new_batch_packing` | table | 1 | SELECT packing_read | `newBatchPackagingService`, `newManufacturerSectionsService` |
| `new_batch_packing_history` | table | 1 | SELECT packing_hist_read | `screen:newManufacturerReports` |
| `new_batch_preservation` | table | 2 | SELECT bp_read | `newPurchaseOrderLifecycleService`, `screen:newManufacturerReports` |
| `new_batch_publications` | table | 1 | SELECT publications_read | `newBatchPackagingService`, `newManufacturerSectionsService`, `screen:newManufacturerReports` |
| `new_business_chat_quotations` | table | 12 | INSERT/SELECT/UPDATE party | `newBusinessChatService`, `newSupplierOpsService` |
| `new_business_conversations` | table | 14 | INSERT/SELECT/UPDATE party | `newBusinessChatService` |
| `new_business_messages` | table | 88 | INSERT/SELECT party | `newBusinessChatService` |
| `new_combo_offers` | table | 2 | SELECT owner, SELECT public | `newMfgRedesignService` |
| `new_customer_stock_notifications` | table | 3 | SELECT own | `newOutOfStockService` |
| `new_finished_batch_stock` | table | 1 | SELECT fbs_read | `newManufacturerForecastInputService`, `newOutOfStockService`, `newPurchaseOrderLifecycleService`, `screen:newCustomerExploreStock`, `screen:newManufacturerReports` (+1) |
| `new_godown_inventory` | view | 1 | view, security_invoker | `newSupplierOpsService` |
| `new_godown_stock_ledger` | view | 21 | view, security_invoker | `newSupplierOpsService` |
| `new_ingredient_categories` | table | 14 | ALL admin write, SELECT cat_read | `newSupplierOpsService` |
| `new_ingredient_master` | table | 71 | SELECT ingredient_master_read | `newBusinessReadinessService` |
| `new_manufacturer_order_fulfillments` | table | 16 | SELECT fulfil_read | `newCustomerOrderService`, `newManufacturerForecastInputService` |
| `new_manufacturer_pickle_preparation_steps` | table | 224 | SELECT read; admin INSERT/UPDATE/DELETE | `newPicklePreparationService`, `screen:newRecipeManagement` |
| `new_manufacturer_requirements` | table | 7 | INSERT manufacturer, SELECT party | `newPhase1InventoryService`, `newPurchaseOrderLifecycleService`, `newSupplierOpsService`, `screen:newManufacturerReports` |
| `new_material_receipts` | table | 15 | SELECT receipts_read | `newPurchaseOrderLifecycleService`, `screen:(tabs)/newInventory`, `screen:newDeliveryDetails`, `screen:newManufacturerReports` |
| `new_open_request_offers` | table | 1 | ALL supplier, SELECT request owner | `newOpenRequestService` |
| `new_open_requests` | table | 2 | ALL owner, SELECT approved suppliers/offerers | `newOpenRequestService`, `newSupplierOpsService` |
| `new_order_invoices` | table | 0 | SELECT invoices_read | `newCustomerOrderService` |
| `new_order_status_history` | table | 47 | SELECT history_read | `newCustomerOrderService` |
| `new_outlet_orders` | table | 0 | SELECT own | `screen:newOutletOrders` |
| `new_outlet_stock_listings` | table | 0 | SELECT owner | `newMfgRedesignService` |
| `new_outlets` | table | 2 | SELECT own | `screen:newOutletOrders`, `screen:newRegisteredShops` |
| `new_product_cost_inputs` | table | 0 | SELECT pci_read | `newBusinessReadinessService` |
| `new_product_manufacturer_map` | table | 1 | SELECT pmm_read | `newBusinessReadinessService` |
| `new_product_price_history` | table | 0 | SELECT actor | `newMfgRedesignService` |
| `new_production_batches` | table | 2 | SELECT batches_read | `newBatchPackagingService`, `newBatchService`, `newCustomerOrderService`, `newManufacturerForecastInputService`, `newManufacturerSectionsService` (+6) |
| `new_production_drafts` | table | 1 | SELECT own | `screen:newStartProduction` |
| `new_purchase_order_history` | table | 42 | SELECT party | `newSupplierOpsService`, `screen:newDeliveryDetails` |
| `new_purchase_orders` | table | 12 | SELECT party (manufacturer, supplier, admin) | `newMfgRedesignService`, `newPhase1InventoryService`, `newPurchaseOrderLifecycleService`, `newSupplierOpsService`, `screen:(tabs)/newInventory` (+3) |
| `new_quality_inspections` | table | 1 | SELECT qc_read | `screen:newManufacturerReports` |
| `new_quotation_versions` | table | 14 | SELECT party | `newMfgRedesignService` |
| `new_raw_material_ledger` | table | 20 | SELECT ledger_read | `newPhase1InventoryService`, `screen:(tabs)/newInventory`, `screen:newManufacturerReports` |
| `new_raw_material_lots` | table | 16 | SELECT lots_read | `newManufacturerForecastInputService`, `newPhase1InventoryService`, `newPurchaseOrderLifecycleService`, `screen:(tabs)/newInventory` |
| `new_recipe_audit` | table | 47 | SELECT recipe_audit_read | `newRecipeWorkflowService` |
| `new_recipe_ingredients` | table | 18 | SELECT recipe_ing_read | `newManufacturerForecastInputService` |
| `new_recipe_templates` | table | 56 | SELECT recipe_tpl_read | `newManufacturerSectionsService`, `newRecipeTemplateService`, `newRecipeWorkflowService` |
| `new_recipes` | table | 3 | SELECT recipes_read | `newManufacturerForecastInputService`, `newRecipeBackendService`, `screen:newManufacturerReports`, `screen:newMrpPlanner`, `screen:newRecipeForm` (+1) |
| `new_sales_records` | table | 56 | SELECT own | `newManufacturerForecastInputService`, `screen:newSalesVerification`, `screen:tools/notebook-digitization` |
| `new_shipment_stage_history` | table | 82 | SELECT party | `newSupplierOpsService`, `screen:newDeliveryDetails` |
| `new_shipments` | table | 10 | SELECT party | `newSupplierOpsService`, `screen:newDeliveries`, `screen:newDeliveryDetails`, `screen:newMaterialReceiving` |
| `new_shop_owner_profiles` | table | 0 | SELECT self | `newMfgRedesignService` |
| `new_shop_requests` | table | 0 | SELECT party | `newMfgRedesignService` |
| `new_supplier_godowns` | table | 1 | ALL owner (supplier), SELECT godowns_mfg_read (approved manufacturers) | `newBusinessChatService`, `newSupplierHubService`, `newSupplierOpsService` |
| `new_supplier_ingredients` | table | 7 | ALL owner_rw (supplier), SELECT ingredients_market_read | `newBusinessChatService`, `newMarketplaceMoqService`, `newSupplierOpsService` |
| `new_supplier_invoice_receipts` | table | 0 | SELECT inv_receipt_read | `newSupplierOpsService` |
| `new_supplier_payment_history` | table | 20 | SELECT sph_party_read | `newSupplierOpsService`, `screen:newManufacturerReports` |
| `new_supplier_payment_requests` | table | 10 | SELECT spr_party_read | `newBusinessChatService`, `newMfgRedesignService`, `screen:newManufacturerReports`, `screen:newPurchaseOrderDetails` |
| `new_supplier_receivables` | view | 11 | view, security_invoker | `newSupplierOpsService`, `screen:newPurchaseOrderDetails` |
| `new_taste_feedback` | table | 2 | SELECT customer | `newTasteFeedbackService` |
| `notifications` | table | 503 | SELECT own, UPDATE own | `newCustomerOrderService` |
| `order_items` | table | 19 | SELECT order_items_read | `newCustomerOrderService`, `newManufacturerForecastInputService` |
| `supplier_audit_logs` | table | 126 | SELECT new_supplier_audit_select | `newSupplierOpsService`, `newSupplierVerificationRepository` |
| `supplier_documents` | table | 12 | INSERT own, SELECT | `newSupplierOpsService`, `newSupplierVerificationRepository` |
| `supplier_profiles` | table | 3 | SELECT, UPDATE own (+ guard trigger; no INSERT) | `newBusinessChatService`, `newSupplierHubService`, `newSupplierOpsService`, `newSupplierVerificationRepository` |

## 3. RPCs (functions) called by the manufacturer module

Columns: exists live; SECURITY DEFINER; EXECUTE for `anon`; gate found in the function source by pattern scan. **A "not found" in the gate columns is not a finding by itself**: the regex only looks for `is_admin`/role names and approval helpers; many functions scope rows by `auth.uid()` ownership instead (shown separately).

| RPC | Live | Definer | anon EXECUTE | Admin check | `auth.uid()` ownership | Approval helper | Called from |
|---|---|---|---|---|---|---|---|
| `admin_review_manufacturer_application` | yes | yes | no | yes | yes | yes | `manufacturerSupabaseRepository` |
| `admin_review_supplier_application` | yes | yes | no | yes | yes | yes | `newSupplierVerificationRepository` |
| `admin_set_manufacturer_document_status` | yes | yes | no | yes | yes | no | `manufacturerSupabaseRepository` |
| `admin_set_supplier_document_status` | yes | yes | no | yes | yes | no | `newSupplierVerificationRepository` |
| `new_accept_open_request_offer` | yes | yes | no | no | yes | yes | `newOpenRequestService` |
| `new_admin_assign_product` | yes | yes | no | super-admin (read) | yes | yes | `newProductMappingService` |
| `new_admin_manufacturer_options` | yes | yes | no | super-admin (read) | no | yes | `newProductMappingService` |
| `new_admin_mapping_history` | yes | yes | no | super-admin (read) | no | no | `newProductMappingService` |
| `new_admin_mapping_overview` | yes | yes | no | super-admin (read) | no | no | `newProductMappingService` |
| `new_admin_product_readiness` | yes | yes | no | yes | yes | yes | `newBusinessReadinessService` |
| `new_admin_recipe_queue` | yes | yes | no | yes | no | yes | `newRecipeWorkflowService` |
| `new_admin_template_set_validation` | yes | yes | no | yes | yes | no | `newRecipeWorkflowService` |
| `new_admin_unassign_product` | yes | yes | no | super-admin (read) | no | no | `newProductMappingService` |
| `new_chat_mark_read` | yes | yes | no | no | yes | yes | `newBusinessChatService` |
| `new_chat_unread_total` | yes | yes | no | no | yes | no | `newBusinessChatService` |
| `new_cost_input_review` | yes | yes | no | no | yes | yes | `newBusinessReadinessService` |
| `new_cost_input_save` | yes | yes | no | no | yes | no | `newBusinessReadinessService` |
| `new_manufacturer_set_manual_availability` | yes | yes | no | yes | yes | yes | `newOutOfStockService` |
| `new_manufacturer_taste_feedback` | yes | yes | no | yes | yes | yes | `newTasteFeedbackService` |
| `new_manufacturer_update_taste_investigation` | yes | yes | no | yes | yes | yes | `newTasteFeedbackService` |
| `new_po_from_requirement` | yes | yes | no | no | yes | yes | `newPurchaseOrderWorkflow` |
| `new_po_grant_credit` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_po_update_status` | yes | yes | no | no | yes | yes | `newPhase1InventoryService`, `newSupplierOpsService` |
| `new_quotation_request_revision` | yes | yes | no | no | yes | no | `newMfgRedesignService` |
| `new_raw_opening_stock` | yes | yes | no | no | yes | yes | `newBusinessReadinessService` |
| `new_recall_batch` | yes | yes | no | yes | yes | no | `screen:newPreservationManagement` |
| `new_receive_goods` | yes | yes | no | no | yes | no | `newPhase1InventoryService` |
| `new_recipe_from_template` | yes | yes | no | no | yes | no | `newRecipeTemplateService` |
| `new_recipe_template_stock_check` | yes | yes | no | no | yes | yes | `newRecipeTemplateService` |
| `new_recipe_template_verify` | yes | yes | no | yes | yes | no | `newRecipeWorkflowService` |
| `new_recipe_use_verified_template` | yes | yes | no | no | yes | yes | `newRecipeTemplateService` |
| `new_recipe_validation_report` | yes | yes | no | yes | yes | no | `newRecipeWorkflowService` |
| `new_ship_advance` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_ship_create` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_submit_taste_feedback` | yes | yes | no | no | yes | no | `newTasteFeedbackService` |
| `new_supplier_analytics` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_generate_invoice` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_record_receipt` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_set_min_order` | yes | yes | no | no | yes | no | `newMarketplaceMoqService` |
| `new_transfer_stock` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_update_godown_and_sync_ingredients` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `register_manufacturer_role` | yes | yes | no | yes | yes | no | `manufacturerSupabaseRepository` |
| `review_taste_attribute_submission` | **NO — missing** | — | no | — | — | — | `manufacturerSupabaseRepository` |
| `submit_manufacturer_application` | yes | yes | no | no | yes | no | `manufacturerSupabaseRepository` |
| `submit_supplier_application` | yes | yes | no | no | yes | no | `newSupplierVerificationRepository` |

Notes on the gate columns:
* The Admin-check column for `new_admin_assign_product`, `new_admin_unassign_product`, `new_admin_mapping_overview`, `new_admin_mapping_history`, `new_admin_manufacturer_options` reads "super-admin (read)": the regex missed them, but reading the source shows each begins `if not public.is_super_admin() then raise exception 'Super admin only'` (LIVE-DB).
* `anon` has **no** EXECUTE on any of these RPCs. All are SECURITY DEFINER with a fixed `search_path` for the ones inspected.
* Ownership-only functions (no approval helper found): `new_complete_production` (`b.manufacturer_user_id <> auth.uid()` → P0002), `new_cost_input_save` (`new_pci_can_enter`), `new_quotation_request_revision` (manufacturer must own the quotation), `new_supplier_set_min_order` (listing must belong to caller), `new_recall_batch` (owner or admin), `new_cost_calculate` (owner or admin).
* **Not conclusively verified:** `new_receive_goods` and `new_recipe_from_template` bodies show only a sign-in check in the lines scanned; `new_receive_goods` delegates the receipt work to an inner call whose name my scan did not resolve. Both write rows owned by the caller, so the exposure is self-owned rows, but I did not prove that a non-manufacturer user is rejected (see finding L-03). Rolled-back suites MFG14/15 (DOCUMENTED) cover the authorised path.

## 4. Edge Functions

| Edge Function (deployed, version) | `verify_jwt` | Actions / purpose | Caller check inside the function (CODE) |
|---|---|---|---|
| `new-supplier-hub` (v1) | true | Supplier: `supplier_dashboard`, `list_godowns`, `create_godown`, `update_godown`, `create_ingredient`, `update_ingredient`, `adjust_stock`, `delete_ingredient`, `respond_requirement`. Manufacturer: `marketplace`, `get_listing`, `manufacturer_requirements`, `submit_requirement` | `requireUser`; supplier actions need an approved supplier (`new_mfg_supplier_info`) or verification/super admin; manufacturer actions need `manufacturer_profiles.status='APPROVED'` or admin; unknown action → 400 |
| `new-business-chat` (v1) | true | `suppliers_directory`, `resolve_manufacturers`, `list_conversations`, `open_conversation`, `archive_conversation`, `list_messages`, `send_message`, `signed_url`, `list_quotations`, `create_quotation`, `respond_quotation`, `update_quotation_status`, `upload_attachment` | `requireUser`; all reads/writes run through the caller's own client (RLS) |
| `new-b2b-payments` (v5) | true | `data`, `create` (supplier), `cancel` (supplier), `checkout_config`, `verify`, `mark_failed`, `status`, `pay_now` (manufacturer) | `requireUser`; amount always from the purchase order in the DB; `verify` needs buyer = caller, HMAC signature, Razorpay `captured`, amount/order/currency match |
| `new-customer-orders` (v4) | true | Customer: `place`, `my_orders`, `get_order`, `cancel`. Manufacturer: `manufacturer_orders`, `manufacturer_batches`, `assign_batches`, `update_status`, `get_invoice`, `invoice_pdf`, `notifications_inbox`, `notification_read`. Admin: `admin_unmapped_orders`, `admin_assign_fulfillment_manufacturer`, `upsert_product_mapping`, `admin_retry_refunds` | `requireUser`; `requireManufacturer` = approved manufacturer; `requireAdmin` = verification/super admin |
| `new-procurement` (v3) | true | `receiving_queue`, `po_from_requirement`, `list_inventory`, `create_production_batch` (manufacturer set) and `supplier_requests`, `supplier_inbox`, `respond_request` (supplier set) | role gate from server records (`new_mfg_manufacturer_info`, `new_mfg_supplier_info`); **the app calls only `receiving_queue`** |
| `new-notebook-tools` (v6) | true | `create_pdf_session`, `update_pdf_session`, `notebook_ocr` | `notebook_ocr` requires an approved manufacturer |
| `new-stock-availability` (v4) | true | `customer_subscriptions`, `notify_me_subscribe`, `notify_me_unsubscribe`, `validate_cart` (customer); manufacturer availability via RPC `new_manufacturer_set_manual_availability` | `requireUser` |
| `new-admin-verification` (v4) | true | admin application review | admin only (not audited here) |
| `create-payment-order`, `verify-payment`, `check-payment-status`, `new-customer-returns` | true | customer payments / returns | customer module (see `docs/customer`) |
| `new-razorpay-webhook` (v4) | **false** | provider webhook | HMAC-gated; **source not in the repository**; whether it handles B2B (`new_supplier_payment_requests`) events is NOT VERIFIED |

## 5. Storage

| Bucket | Public | Limit | Policies relevant to these roles (LIVE-DB) |
|---|---|---|---|
| `manufacturer-documents` | no | 10 MB, pdf/jpeg/png/webp | insert own folder while `manufacturer_application_editable`; select own folder or admin |
| `supplier-documents` | no | 10 MB | insert own folder while `supplier_application_editable`; quality-certificates sub-folder insert for approved suppliers; select own or admin |
| `new-shipment-proofs` | no | 10 MB | insert own folder for approved suppliers; read by uploader or a party of the shipment |
| `material-receipt-photos` | no | 10 MB | insert own folder; read own or admin |
| `business-chat-attachments` | no | 25 MB | insert/read only for conversation participants (`new_chat_is_participant`), folders `images`/`documents` |
| `new-notebook-uploads` | no | 25 MB | insert/read own folder |
| `fpo-marketplace-media` | **yes** | 10 MB | insert own folder `product-photos` for approved suppliers; delete own or admin; select any authenticated |
| `product-images` | **yes** | 5 MB | insert for approved manufacturer in `manufacturer/<uid>/`; admin full access |

## 6. Realtime

Realtime publication `supabase_realtime` (LIVE-DB, 31 public tables) includes: `new_business_chat_quotations`, `new_business_conversations`, `new_business_messages`, `new_batch_packing`, `new_batch_preservation`, `new_batch_publications`, `new_finished_batch_stock`, `new_manufacturer_order_fulfillments`, `new_manufacturer_requirements`, `new_open_request_offers`, `new_open_requests`, `new_outlet_stock_listings`, `new_purchase_orders`, `new_quotation_versions`, `new_shipment_stage_history`, `new_shipments`, `new_shop_requests`, `new_supplier_invoices`, `new_supplier_payment_requests`, `notifications`, `customer_orders`, `order_items`, `new_order_status_history` and others. Tables the audited screens subscribe to are listed per role. Manufacturer screens that subscribe: `(tabs)/index`, `(tabs)/newManufacturerSections`, `(tabs)/newInventory`, `newCustomerOrders`, `newCustomerOrderDetails`, `newShopRequests`, `newPurchaseOrderDetails`; services `newBusinessChatService`, `newDeliveryRealtime`. Whether a given event reaches a client is governed by RLS (Realtime respects table policies); event delivery on a device was NOT VERIFIED.

## 7. Policy facts that matter for this role (LIVE-DB)

* **Marketplace visibility by design:** `new_supplier_ingredients.ingredients_market_read` and `new_supplier_godowns.godowns_mfg_read` let **any approved manufacturer read all active supplier listings and godown records** (including godown address). `new_open_requests` are readable by approved suppliers while `open`/`offers_received`.
* **Party-scoped:** `new_purchase_orders`, `new_shipments`, `new_material_receipts`, `new_manufacturer_requirements`, chat tables, `new_supplier_invoices`, `new_supplier_payment_requests/history` are readable only by their parties (and admins where the policy names them).
* **Owner-scoped manufacturer data:** production batches, drafts, raw lots/ledger, recipes, finished stock, packing, publications, outlets, cost statements, sales records.
* **Deny-all tables (RLS on, zero policies, service role only):** `new_payment_events`, `new_promo_codes`, `new_razorpay_webhook_events`, `new_taste_feedback_investigations`.
* **Guard triggers:** `new_guard_manufacturer_profiles`, `new_guard_supplier_profiles`, `new_manufacturer_products_guard` (forces `manufacturer_id = auth.uid()`), `new_recipes_*_guard_trg` (evidence/validation) — source read.
* **Extra privileges (candidate Low finding L-01):** the `authenticated` role holds TRUNCATE/TRIGGER/REFERENCES on 17 tables (list in finding L-01), mostly SELECT-only tables such as `new_batch_packing`, `new_batch_publications`, `new_shop_requests`. RLS does not govern TRUNCATE; whether PostgREST exposes TRUNCATE is not something I tested. Not exploit-verified.

## 8. Advisors

Supabase security advisor (LIVE-DB, 2026-12-24): INFO `rls_enabled_no_policy` ×4 (`new_payment_events`, `new_promo_codes`, `new_razorpay_webhook_events`, `new_taste_feedback_investigations` — deny-all to clients, service role only); WARN `function_search_path_mutable` ×3 (`new_ist_today`, `new_slot_label`, `new_classify_taste_feedback`); WARN `anon_security_definer_function_executable` ×2 (`new_catalog_price`, `new_get_delivery_slots`); WARN `authenticated_security_definer_function_executable` ×148; WARN `auth_leaked_password_protection` (disabled). None concerns a table without RLS: all 109 public tables have RLS enabled, with 138 policies; the 7 public views are all `security_invoker=true` and not readable by `anon` (LIVE-DB `pg_class`, `pg_policies`).

## 9. Objects referenced by code but absent live

| Object | Referenced from | Effect |
|---|---|---|
| table `manufacturer_taste_attribute_submissions` | `data/repositories/manufacturerSupabaseRepository.ts` (`submitTasteAttributes`, `fetchOwnTasteSubmissions`, `adminListTasteSubmissions`) → `taste-submissions.tsx`, `taste-approvals.tsx` | Query error at runtime |
| RPC `review_taste_attribute_submission` | `adminReviewTasteSubmission` → `taste-approvals.tsx` | RPC error at runtime |

No SQL file in the repository creates either object (search of `supabase/` and root `*.sql`).
