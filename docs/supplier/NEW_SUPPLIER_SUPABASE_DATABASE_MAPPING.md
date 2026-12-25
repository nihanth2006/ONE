# NEW_SUPPLIER_SUPABASE_DATABASE_MAPPING — Supplier Role Technical Audit (Section 6)

All database facts are LIVE-DB, read-only, project `evinazsokefuaxxgrmob`, 2026-12-24. No table, policy, function or row was changed.

**Evidence tags used in every claim:**
* **CODE** — read in the repository working tree at the time of the audit (file and line or function named).
* **LIVE-DB** — read-only SQL / MCP query against Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (policies, grants, function bodies, row counts, advisors). No row, policy, function or setting was changed.
* **UNIT** — Node unit tests re-run today with `npx tsx --test` (results in the testing audit).
* **DOCUMENTED** — a result written in a repository report or a test script's recorded outcome (for example the rolled-back live SQL suites). **I did not re-run these in this audit.**
* **NOT VERIFIED** — could not be inspected or executed from this environment (no authenticated manufacturer/supplier browser or device session, no credentials, no native build, Supabase Auth dashboard, Razorpay dashboard).

## 1. Summary

* Tables/views referenced by supplier screens and their services: **25** (all exist live; 3 of them are views: `new_godown_inventory`, `new_godown_stock_ledger`, `new_supplier_receivables`). `product_images` appears in the static search only because the shared module `lib/supabaseStorage.ts` is imported; no supplier screen uses it.
* RPCs referenced: **16**, all exist and are SECURITY DEFINER with no `anon` EXECUTE. Edge Functions called: `new-supplier-hub`, `new-business-chat`, `new-b2b-payments` (supplier `create`/`cancel`/`status` through the chat modal). Storage buckets used: `supplier-documents`, `new-shipment-proofs`, `fpo-marketplace-media`, `business-chat-attachments`.
* RLS on all 109 public tables; 138 policies; the 3 supplier-facing views are `security_invoker=true`.
* **Direct client writes by the supplier** (policy-allowed): `supplier_profiles` UPDATE own (guard trigger), `supplier_documents` INSERT own, `new_supplier_ingredients` and `new_supplier_godowns` INSERT/UPDATE/DELETE own (approved supplier enforced by trigger / with-check), `new_open_request_offers` ALL own (guard trigger), chat tables (party). Everything else goes through RPCs or Edge Functions.

## 2. Tables and views

| Table / view | Kind | Rows | RLS policies (LIVE-DB) | Used by |
|---|---|---|---|---|
| `customer_profiles` | table | 14 | INSERT own, SELECT, UPDATE own | `newOpenRequestService`, `newSupplierHubService` |
| `manufacturer_profiles` | table | 2 | INSERT own, SELECT, UPDATE own (+ guard trigger) | `newBusinessChatService`, `newOpenRequestService` |
| `new_business_chat_quotations` | table | 12 | INSERT/SELECT/UPDATE party | `newBusinessChatService`, `newSupplierOpsService` |
| `new_business_conversations` | table | 14 | INSERT/SELECT/UPDATE party | `newBusinessChatService` |
| `new_business_messages` | table | 88 | INSERT/SELECT party | `newBusinessChatService` |
| `new_godown_inventory` | view | 1 | view, security_invoker | `newSupplierOpsService` |
| `new_godown_stock_ledger` | view | 21 | view, security_invoker | `newSupplierOpsService` |
| `new_ingredient_categories` | table | 14 | ALL admin write, SELECT cat_read | `newSupplierOpsService` |
| `new_manufacturer_requirements` | table | 7 | INSERT manufacturer, SELECT party | `newSupplierOpsService` |
| `new_material_receipts` | table | 15 | SELECT receipts_read | `screen:newDeliveryDetails` |
| `new_open_request_offers` | table | 1 | ALL supplier, SELECT request owner | `newOpenRequestService` |
| `new_open_requests` | table | 2 | ALL owner, SELECT approved suppliers/offerers | `newOpenRequestService`, `newSupplierOpsService` |
| `new_purchase_order_history` | table | 42 | SELECT party | `newSupplierOpsService`, `screen:newDeliveryDetails` |
| `new_purchase_orders` | table | 12 | SELECT party (manufacturer, supplier, admin) | `newSupplierOpsService`, `screen:newDeliveryDetails` |
| `new_shipment_stage_history` | table | 82 | SELECT party | `newSupplierOpsService` |
| `new_shipments` | table | 10 | SELECT party | `newSupplierOpsService` |
| `new_supplier_godowns` | table | 1 | ALL owner (supplier), SELECT godowns_mfg_read (approved manufacturers) | `newBusinessChatService`, `newSupplierHubService`, `newSupplierOpsService` |
| `new_supplier_ingredients` | table | 7 | ALL owner_rw (supplier), SELECT ingredients_market_read | `newBusinessChatService`, `newMarketplaceMoqService`, `newSupplierOpsService` |
| `new_supplier_invoice_receipts` | table | 0 | SELECT inv_receipt_read | `newSupplierOpsService` |
| `new_supplier_payment_history` | table | 20 | SELECT sph_party_read | `newSupplierOpsService` |
| `new_supplier_payment_requests` | table | 10 | SELECT spr_party_read | `newBusinessChatService` |
| `new_supplier_receivables` | view | 11 | view, security_invoker | `newSupplierOpsService` |
| `supplier_audit_logs` | table | 126 | SELECT new_supplier_audit_select | `newSupplierOpsService`, `newSupplierVerificationRepository` |
| `supplier_documents` | table | 12 | INSERT own, SELECT | `newSupplierOpsService`, `newSupplierVerificationRepository` |
| `supplier_profiles` | table | 3 | SELECT, UPDATE own (+ guard trigger; no INSERT) | `newBusinessChatService`, `newSupplierHubService`, `newSupplierOpsService`, `newSupplierVerificationRepository` |

Column facts: `new_supplier_godowns` columns are `id, supplier_user_id, godown_name, address, city, state, postal_code, is_active, created_at, updated_at, contact_person, contact_number, storage_capacity_kg, godown_type, registration_details, photo_paths`. `new_supplier_ingredients` columns are `id, supplier_user_id, godown_id, supplier_business_name, ingredient_name, ingredient_category, total_quantity_kg, available_quantity_kg, reserved_quantity_kg, sold_quantity_kg, quality_grade, custom_quality_specs, price_per_kg, available_from_date, godown_name, godown_address, city, state, postal_code, description, image_urls, stock_status, is_active, created_at, updated_at, min_order_quantity_kg`.

Policy detail read for the supplier's own tables (LIVE-DB):
* `ingredients_owner_rw` ALL: using `supplier_user_id = auth.uid() OR is_admin()`, with-check `supplier_user_id = auth.uid()`; trigger `new_supplier_ingredient_guard` additionally requires `is_approved_supplier()` on INSERT and freezes reserved/sold quantities.
* `godowns_owner_all` ALL: using owner or admin, with-check owner AND `is_approved_supplier()`.
* `offers_supplier` ALL on `new_open_request_offers`: owner only; trigger `new_open_request_offer_guard` requires an approved supplier, forces `status='submitted'` and allows only a later change to `withdrawn`.
* `open_requests_supplier_read`: status `open`/`offers_received` AND `is_approved_supplier()`.
* `new_supplier_profiles_update_own`: UPDATE own row (trigger `new_guard_supplier_profiles` blocks non-admin changes to status/review fields); no INSERT policy.
* `new_supplier_docs_insert_own` / `new_supplier_docs_select`: insert own, select own or admin.
* Grants for `authenticated` on supplier tables: `supplier_profiles` SELECT/UPDATE, `supplier_documents` INSERT/SELECT, `new_supplier_godowns` and `new_supplier_ingredients` DELETE/INSERT/SELECT/UPDATE, `new_open_request_offers` and `new_open_requests` INSERT/SELECT/UPDATE; purchase orders, shipments, invoices, payment tables and audit logs are SELECT only.

## 3. RPCs (functions) called by the supplier module

Columns as in the manufacturer mapping: exists live; SECURITY DEFINER; `anon` EXECUTE; admin check; `auth.uid()` ownership; approval helper (pattern scan; "no" is not a finding by itself).

| RPC | Live | Definer | anon EXECUTE | Admin check | `auth.uid()` ownership | Approval helper | Called from |
|---|---|---|---|---|---|---|---|
| `admin_review_supplier_application` | yes | yes | no | yes | yes | yes | `newSupplierVerificationRepository` |
| `admin_set_supplier_document_status` | yes | yes | no | yes | yes | no | `newSupplierVerificationRepository` |
| `new_accept_open_request_offer` | yes | yes | no | no | yes | yes | `newOpenRequestService` |
| `new_chat_mark_read` | yes | yes | no | no | yes | yes | `newBusinessChatService` |
| `new_chat_unread_total` | yes | yes | no | no | yes | no | `newBusinessChatService` |
| `new_po_grant_credit` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_po_update_status` | yes | yes | no | no | yes | yes | `newSupplierOpsService`, `screen:newDeliveryDetails` |
| `new_ship_advance` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_ship_create` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_analytics` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_generate_invoice` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_record_receipt` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_supplier_set_min_order` | yes | yes | no | no | yes | no | `newMarketplaceMoqService` |
| `new_transfer_stock` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `new_update_godown_and_sync_ingredients` | yes | yes | no | no | yes | yes | `newSupplierOpsService` |
| `submit_supplier_application` | yes | yes | no | no | yes | no | `newSupplierVerificationRepository` |

Other supplier-related functions read for existence (LIVE-DB): `register_supplier_onboarding` (definer, no anon), `new_supplier_confirm_po`, `new_supplier_directory` (approved manufacturers/admin only), `new_supplier_missing_documents`, `new_delete_supplier_ingredient`, `is_approved_supplier()`, `supplier_application_editable()`. Trigger functions `new_guard_supplier_profiles` and `new_guard_supplier_documents` are not SECURITY DEFINER (they run as the invoking role, which is intended for guards that inspect the caller).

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

The supplier app calls only `new-supplier-hub`, `new-business-chat` and `new-b2b-payments`. `new-procurement` supplier actions (`supplier_requests`, `supplier_inbox`, `respond_request`) are deployed but have no caller in the app (observation O-02).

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

Realtime publication `supabase_realtime` (LIVE-DB, 31 public tables) includes: `new_business_chat_quotations`, `new_business_conversations`, `new_business_messages`, `new_batch_packing`, `new_batch_preservation`, `new_batch_publications`, `new_finished_batch_stock`, `new_manufacturer_order_fulfillments`, `new_manufacturer_requirements`, `new_open_request_offers`, `new_open_requests`, `new_outlet_stock_listings`, `new_purchase_orders`, `new_quotation_versions`, `new_shipment_stage_history`, `new_shipments`, `new_shop_requests`, `new_supplier_invoices`, `new_supplier_payment_requests`, `notifications`, `customer_orders`, `order_items`, `new_order_status_history` and others. Tables the audited screens subscribe to are listed per role. Supplier subscriptions: `(tabs)/index`, `(tabs)/orders`, `(tabs)/deliveries`, `newIncomingRequests`, `newSupplierOrderDetail` via `services/newSupplierRealtimeService.ts`; chat via `newBusinessChatService`; deliveries via `newDeliveryRealtime`. Realtime follows table RLS; device delivery NOT VERIFIED.

## 7. Policy facts that matter for this role

* **Marketplace visibility:** every approved manufacturer can read all active listings and godown records (finding M-01).
* **Party scoping:** purchase orders, shipments, receipts, requirements, chat, invoices and payments are visible only to the two parties (and admins).
* **Deny-all tables:** `new_payment_events`, `new_promo_codes`, `new_razorpay_webhook_events`, `new_taste_feedback_investigations`.
* **Privileges:** supplier tables carry no TRUNCATE/TRIGGER/REFERENCES except the shared `new_quotation_versions` (finding L-01).

## 8. Advisors

Supabase security advisor (LIVE-DB, 2026-12-24): INFO `rls_enabled_no_policy` ×4 (`new_payment_events`, `new_promo_codes`, `new_razorpay_webhook_events`, `new_taste_feedback_investigations` — deny-all to clients, service role only); WARN `function_search_path_mutable` ×3 (`new_ist_today`, `new_slot_label`, `new_classify_taste_feedback`); WARN `anon_security_definer_function_executable` ×2 (`new_catalog_price`, `new_get_delivery_slots`); WARN `authenticated_security_definer_function_executable` ×148; WARN `auth_leaked_password_protection` (disabled). None concerns a table without RLS: all 109 public tables have RLS enabled, with 138 policies; the 7 public views are all `security_invoker=true` and not readable by `anon` (LIVE-DB `pg_class`, `pg_policies`).
