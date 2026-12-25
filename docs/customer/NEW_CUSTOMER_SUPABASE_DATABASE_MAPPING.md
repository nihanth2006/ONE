# NEW_CUSTOMER_SUPABASE_DATABASE_MAPPING — Customer Role Technical Audit (Section 6)

**Source of truth: LIVE-DB** — read-only queries on Supabase project `evinazsokefuaxxgrmob` on 2026-12-24 (`information_schema`, `pg_policies`, `pg_constraint`, `role_table_grants`, `pg_publication_tables`, `storage.buckets`, `pg_proc`) plus the repo migrations (CODE). No schema, policy or row was modified.

"Client privilege" = table grants held by the `authenticated` / `anon` roles (what the app can attempt through the Data API). RLS is then applied on top. "Edge/RPC only" means the client has no direct write privilege.

## 1. Verification of the 11 tables named in the audit brief

All 11 exist, all have RLS **enabled** (none `FORCE`d; the `service_role` and `SECURITY DEFINER` functions bypass it, which is how the Edge Functions work).

| # | Table | Exists | RLS | Policies | Client privileges |
|---|---|---|---|---|---|
| 1 | `customer_profiles` | yes | on | 3 | authenticated: INSERT, SELECT, UPDATE |
| 2 | `customer_addresses` | yes | on | 1 | authenticated: ALL four |
| 3 | `customer_products` | yes | on | 2 | anon: SELECT; authenticated: SELECT |
| 4 | `customer_wishlist` | yes | on | 1 | authenticated: ALL four |
| 5 | `customer_cart_items` | yes | on | 1 | authenticated: ALL four |
| 6 | `customer_orders` | yes | on | 1 | authenticated: **SELECT only** |
| 7 | `order_items` | yes | on | 1 | authenticated: **SELECT only** |
| 8 | `customer_returns` | yes | on | 1 | authenticated: **SELECT only** |
| 9 | `customer_complaints` | yes | on | 2 | authenticated: INSERT, SELECT |
| 10 | `product_images` | yes | on | 1 | anon + authenticated: SELECT |
| 11 | `categories` | yes | on | 1 | anon + authenticated: SELECT |

Row counts (LIVE-DB `count(*)`, 2026-12-24): profiles 14, addresses 4, products 56, wishlist 0, cart 0, orders 16, order_items 19, returns 1, complaints 3, product_images 56 (estimate), categories 8.

## 2. Table-by-table

### 2.1 `customer_profiles`
* **Purpose:** one row per signed-in user: identity, avatar, taste profile, language.
* **Columns:** `id` (PK, FK → `auth.users`), `full_name`, `email`, `mobile`, `gender`, `avatar_url`, `role`, `taste_profile` jsonb, `preferred_language`, `created_at`, `updated_at`.
* **PK/FK:** PK `id`; `id → auth.users(id)`.
* **Screens/services:** Register, Login (hydrate), Taste, Profile, Settings; `customerSupabaseRepository.signUpCustomer / hydrateCustomerState / saveTasteProfile / updateCustomerProfile`.
* **Operations:** INSERT (signup upsert), SELECT, UPDATE; no DELETE grant.
* **RLS:** `new_customer_profiles_insert_own` (INSERT, `id = auth.uid()`), `new_customer_profiles_select` (`id = auth.uid() OR is_admin()`), `new_customer_profiles_update_own` (`id = auth.uid()` both sides).
* **Trigger `new_guard_customer_profiles`:** forces `role='customer'` on INSERT, **raises** on any `role` change, resets `id/email/created_at` on UPDATE (function source read).

### 2.2 `customer_addresses`
* **Columns:** `user_id`, `id`, plus label/line1/line2/default fields (address book).  **PK:** `(user_id, id)`; `user_id → auth.users`.
* **Screens:** Addresses, Checkout. **Service:** `customerSupabaseRepository.syncAddresses` (replace-sync).
* **Ops:** SELECT/INSERT/UPDATE/DELETE by owner. **RLS:** `addresses_own` ALL, `user_id = auth.uid()`.
* Orders keep their own `address_snapshot` (text/jsonb) so an address edit never rewrites history.

### 2.3 `customer_products`
* **Purpose:** the catalogue published by the Manufacturer module.
* **Columns (selected):** `id` text PK, `name`, `category_id → categories`, `spice_level`, `tangy_level`, `price`, `weight_label`, `sizes` jsonb (`[{label,grams,price}]`), `taste_attributes`, `is_active`, `is_available`, `manual_out_of_stock`, `available_jars`, `size_stock` jsonb, `is_featured`, `featured_order`, `promo_text`, `availability_updated_at`.
* **Screens:** Home, Explore, Product, Cart (price sync), Taste results. **Services:** `newOutOfStockService`, `fetchPublicProducts`, `fetchTasteMatcherProducts`, store `syncLiveCatalog`.
* **Ops (customer):** SELECT only.
* **RLS:** `products_anon_read` (anon, `is_active`), `products_auth_read` (authenticated, `is_active OR is_admin()`). Writes are made by Manufacturer/Admin RPCs and triggers (`new_mfg_publish_price`, `new_product_price_sync`, `new_recompute_product_availability`, `new_trg_product_manual_flag`).
* **Known data issue (DOCUMENTED, `docs/new_PRICING_ARCHITECTURE_REPORT.md`):** for 16 products the headline `price` ≠ the default size price in `sizes[]`; unchanged pending owner approval.

### 2.4 `customer_wishlist`
* **PK** `(user_id, product_id)`; FKs → `auth.users`, → `customer_products` (cascade). **Ops:** owner ALL. **RLS:** `wishlist_own`. **Service:** `setWishlistItem`. 0 rows.

### 2.5 `customer_cart_items`
* **Columns:** `id` uuid PK, `user_id`, `product_id`, `name`, `maker`, `size_label`, `unit_price`, `quantity`, `image`. FKs → `auth.users`.
* **Ops:** owner ALL. **RLS:** `cart_own`. **Trigger `new_cart_reprice` (BEFORE INSERT/UPDATE)** → `new_trg_cart_reprice()` overwrites the client-supplied `unit_price` from the catalogue, so a tampered cart price cannot persist.
* **Services:** `upsertCartItem`, `removeCartItem`, `clearCart`. 0 rows at audit time.

### 2.6 `customer_orders`
* **Purpose:** the order header.
* **Columns (selected):** `id` text PK (e.g. `PP-C-300029`), `user_id → auth.users`, `order_number`, `invoice_number`, `idempotency_key`, `status`, `payment_method`, `payment_status`, `awaiting_payment`, `payment_expires_at`, `razorpay_order_id`, `razorpay_payment_id`, `transaction_ref`, `address_snapshot`, `delivery_slot_*`, `items` jsonb, `subtotal`, `delivery_charge`, `discount`, `tax`, `total`, `promo_code`, `tax_rate`, `customer_name/phone/email`, `manufacturer_id`, `routing_status`, `fulfillment_count`, courier/tracking fields, per-status timestamps, `timeline` jsonb, `slot_released`.
* **Ops (customer):** **SELECT only.** INSERT/UPDATE happen only inside SECURITY DEFINER functions (`new_place_order`, `new_mark_order_paid`, `new_customer_cancel_order`, `new_update_fulfillment_status`, …). The legacy client INSERT path in `newCustomerOrderService.ts` is therefore denied (finding L-02).
* **RLS:** `orders_customer_read` — `user_id = auth.uid() OR is_admin()`. Manufacturers read through `new_manufacturer_order_fulfillments`/Edge Function, not this policy.
* **Live distribution:** CANCELLED 9, REJECTED 3, DELIVERED 3, NEW_ORDER 1.
* **Realtime:** in publication `supabase_realtime`.

### 2.7 `order_items`
* **Columns:** `id` uuid PK, `order_id → customer_orders` (**ON DELETE RESTRICT**), `fulfillment_id → new_manufacturer_order_fulfillments`, `product_id → customer_products`, `combo_id`, `size_label`, `product_name`, `unit_price`, `quantity`, `item_subtotal`, `weight_grams`, `batch_id`, `batch_number`, `preservation_record_id`, `item_status`, `stock_state`, routing columns.
* **Ops (customer):** SELECT only. **RLS:** `order_items_read` — own order OR `new_is_my_fulfillment(fulfillment_id)` (manufacturer) OR admin.
* **Batch traceability:** `batch_id/batch_number` here and rows in `new_batch_allocations` (below).

### 2.8 `customer_returns`
* **Columns:** `id` PK, `user_id → auth.users`, `order_id → customer_orders`, `order_item_id → order_items`, `fulfillment_id → new_manufacturer_order_fulfillments`, `refund_id → new_refunds`, `manufacturer_id`, `product_name`, `reason`, `notes`, `image`, `status`, `refund_amount`, review fields.
* **Ops (customer):** SELECT only; creation through Edge Function `new-customer-returns` (`create`) which uses RPC `new_create_return`. **RLS:** `returns_read` — owner OR the order's manufacturer OR admin.
* 1 row (the order is COD).

### 2.9 `customer_complaints`
* **Columns:** `row_id` uuid PK, `id` text (business id), `user_id → auth.users`, `order_id` (no FK), `product_name`, `category`, `batch_ref`, `description`, `status`, `attachment_url`, `resolution_note`, `created_at_label`.
* **Ops:** INSERT, SELECT (no UPDATE/DELETE for customers). **RLS:** `complaints_own_insert` (`user_id = auth.uid()`), `complaints_own_read` (owner OR admin). **Trigger `new_complaint_guard`:** forces `UNDER REVIEW`, nulls `resolution_note`, rejects an order that is not the caller's, notifies customer and manufacturer.
* `id` is generated on the client (`CR-2026-####`); `id` is not a PK, so duplicates are not rejected by the database (finding M-06).

### 2.10 `product_images`
* **Columns:** `id`, `product_id → customer_products` (cascade), `image_url`, `storage_path`, `label`, `sort_order`, `is_primary`. **RLS:** `product_images_public_read` (anon+authenticated SELECT `true`). Writes: manufacturer/admin Storage + admin policies on bucket `product-images` (public bucket, 5 MB limit).

### 2.11 `categories`
* **Columns:** `id`, `name`, `slug`, `display_order`. **RLS:** `categories_public_read`. 8 rows.

## 3. Supporting tables used by customer screens

| Table | Purpose | Client privilege | RLS (policy → rule) | Used by |
|---|---|---|---|---|
| `new_payments` | Payment ledger (provider, amount_paise, status, signature_verified, captured_at, refunded_paise) | SELECT | `payments_read`: own OR admin | Order detail, edge `new-customer-orders` |
| `new_payment_events` | Audit trail of payment steps (17 rows) | none | RLS on, **no policy** (service-role only) | Edge functions |
| `new_razorpay_webhook_events` | Webhook idempotency | none | RLS on, no policy | `new-razorpay-webhook` |
| `new_refunds` | Refund requests/results (0 rows) | SELECT | `refunds_read`: own OR admin | cancel/return flows; written by definer RPCs |
| `new_order_status_history` | Status timeline (Realtime) | SELECT | `history_read`: own order OR my fulfilment OR admin | Tracking, Order detail |
| `new_manufacturer_order_fulfillments` | Per-manufacturer slice of an order | SELECT | `fulfil_read`: (manufacturer AND `visible_to_manufacturer`) OR own order OR admin | Orders (Realtime), Tracking |
| `new_batch_allocations` | Batch → order-line allocation (batch_code, production_batch_id, jars, manufactured_on, expiry_date) | SELECT | `alloc_read`: manufacturer OR own order OR admin | Batch traceability |
| `new_order_invoices` | Invoice snapshot (PK `order_id`) | SELECT | `invoices_read`: own order OR admin | Invoice modal |
| `new_order_receipts` | Saved receipts (PK `order_id`, `receipt` jsonb, `saved_at`, `saved_via`) | SELECT (**plus REFERENCES, TRIGGER, TRUNCATE** — see below) | `new_order_receipts_read`: own OR admin; writes via RPC `new_receipt_save` | Receipt |
| `new_customer_stock_notifications` | Restock subscriptions (`id`, `user_id`, `product_id`, `status`, `notified_at`) | SELECT | `stock_sub_own` | Notify Me; writes via RPC `new_stock_subscribe` |
| `new_taste_feedback` | Taste feedback (ratings, issues, comment, photo_path, batch_ref, manufacturer_id) | SELECT | `taste_fb_customer_read`: own OR admin; writes via RPC `new_submit_taste_feedback` | Taste feedback |
| `new_taste_feedback_investigations` | Manufacturer investigation notes | none | RLS on, **no policy** (access only via RPC) | Manufacturer |
| `new_support_tickets` | Callback/support tickets | INSERT, SELECT | `support_insert` (own), `support_read` (own OR admin), `support_admin_update` | Support |
| `notifications` | In-app inbox (`title`, `body`, `target_route`, `unread`, `order_id`, `event_key`) | SELECT, (UPDATE own via policy) | `new_notifications_select_own`, `new_notifications_update_own` | Orders realtime, inbox |
| `new_finished_batch_stock` | Finished jars per batch/size | SELECT | `fbs_read`: **manufacturer user OR admin only** — a customer sees 0 rows | see finding L-04 |
| `new_product_inventory`, `new_product_manufacturer_map` | Manufacturer inventory/mapping | SELECT | manufacturer/admin only | Manufacturer module |
| `new_combo_offers`, `new_combo_offer_items` | Combo definitions (2 active) | anon + authenticated: SELECT | `combos_public_read` (`is_active`), `combos_owner_read` (owning manufacturer/admin), `combo_items_public_read` (`true`) | Priced server-side in `new_place_order`; **readable by the app but the Home screen does not read it (M-03)** |
| `new_promo_codes` | Promo codes (`AVAKAYA10`, `PICKLE10`, 10 %) | none | RLS on, no policy; read inside `new_place_order` | Cart/Checkout |
| `platform_user_roles` | Role assignments (`user_id`, `role_id`, `revoked_at`) | SELECT | `new_user_roles_read_own_or_admin` | Auth context |
| `new_delivery_slots` | Capacity per date/window | anon + authenticated: SELECT | `slots_public_read` (`true`) | Booked by `new_place_order`; not read by the frontend |

### Privilege oddity on `new_order_receipts`
LIVE-DB shows `authenticated` holds `REFERENCES, SELECT, TRIGGER, TRUNCATE` on `new_order_receipts` (every other customer table granted only the privileges it needs). The Supabase Data API (PostgREST) does not expose TRUNCATE, TRIGGER or REFERENCES, so this is **not exploitable through the app** as far as can be determined, but it breaks least-privilege and should be revoked (finding L-06). It was not tested.

## 4. Foreign-key map (LIVE-DB `pg_constraint`)

```
auth.users ──< customer_profiles(id)
auth.users ──< customer_addresses / customer_cart_items / customer_wishlist / new_customer_stock_notifications / notifications
auth.users ──< customer_orders / customer_returns / customer_complaints / new_support_tickets / new_taste_feedback (customer_id)
categories ──< customer_products(category_id) ──< product_images(product_id, cascade)
customer_products ──< customer_wishlist, order_items, new_finished_batch_stock, new_product_inventory
customer_orders ──< order_items (RESTRICT) , new_manufacturer_order_fulfillments (RESTRICT), new_payments, new_order_receipts, new_order_invoices, new_order_status_history, new_batch_allocations, customer_returns
new_manufacturer_order_fulfillments ──< order_items(fulfillment_id), customer_returns(fulfillment_id)
order_items ──< customer_returns(order_item_id)
new_refunds ──< customer_returns(refund_id)
manufacturer_profiles ──< new_manufacturer_order_fulfillments, new_product_inventory
new_production_batches ──< new_finished_batch_stock(batch_id)
```
No `customer_complaints.order_id` FK (text, validated by trigger instead).

## 5. RPCs and functions the customer touches (LIVE-DB `pg_proc` / grants)

| Function | SECURITY DEFINER | anon EXECUTE | authenticated EXECUTE | Purpose |
|---|---|---|---|---|
| `get_my_auth_context()` | yes | no | yes | roles + manufacturer/supplier status |
| `is_admin()`, `new_is_my_fulfillment(uuid)` | yes | no | yes | used inside RLS |
| `new_place_order(jsonb)` | yes | no | yes | server-priced order, stock reservation, slot, fulfilments |
| `new_customer_cancel_order(text,text)` | yes | no | yes | cancel + release stock/slot + refund row |
| `new_catalog_price(text,text)` | yes | **yes** | yes | price lookup (advisor WARN, finding L-07) |
| `new_get_delivery_slots(int)` | yes | **yes** | yes | slot list (unused by frontend; advisor WARN) |
| `new_receipt_get(text)`, `new_receipt_save(text)` | yes | no | yes | receipt |
| `new_submit_taste_feedback(jsonb)` | yes | no | yes | taste feedback |
| `new_stock_subscribe(text,bool)` | yes | no | yes | Notify Me |
| `new_customer_analytics(date,date)` | yes | no | yes | My Insights |
| `new_create_return`, `new_request_refund`, `new_claim_refund`, `new_record_refund_result` | yes | (not queried individually) | – | returns/refunds |
| `new_expire_unpaid_orders()`, `new_release_order_slot`, `new_release_order_stock`, `new_expire_finished_stock()` | yes | no | **no** (service-role only) | maintenance |

## 6. Realtime (LIVE-DB `supabase_realtime` publication)
Customer-relevant tables in the publication: `customer_orders`, `order_items`, `new_manufacturer_order_fulfillments`, `new_order_status_history`, `new_payments`, `new_refunds`, `notifications`, `customer_products`, `customer_returns`, `customer_complaints`, `new_customer_stock_notifications`, `new_finished_batch_stock`, `new_taste_feedback`, `new_support_tickets`, `new_batch_publications`, etc. Realtime respects RLS, so a customer only receives their own rows.

## 7. Storage (LIVE-DB)
| Bucket | Public | Limit | Customer use |
|---|---|---|---|
| `customer-uploads` | **private** | 10 MB | profile photos, return/complaint evidence; policies `new_customer_uploads_storage_insert/select` (path-scoped; bodies not fully inspected → exact path rule NOT VERIFIED here, DOCUMENTED "own-folder only") |
| `product-images` | public | 5 MB | product photos; insert by manufacturer (`new_mfg_product_images_insert_own`) and admin |

## 8. Advisor results relevant to customer tables (LIVE-DB `get_advisors`, security)
* INFO `rls_enabled_no_policy`: `new_payment_events`, `new_promo_codes`, `new_razorpay_webhook_events`, `new_taste_feedback_investigations` — intentional service-only tables.
* WARN `function_search_path_mutable`: `new_ist_today`, `new_slot_label`, `new_classify_taste_feedback`.
* WARN `anon_security_definer_function_executable`: `new_catalog_price`, `new_get_delivery_slots`.
* WARN `authenticated_security_definer_function_executable`: 148 functions (expected for the RPC design; each performs its own `auth.uid()` checks — only those in section 5 were reviewed).
* WARN `auth_leaked_password_protection`: disabled.
