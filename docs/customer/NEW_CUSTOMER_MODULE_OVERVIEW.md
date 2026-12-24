# NEW_CUSTOMER_MODULE_OVERVIEW — Customer Role Technical Audit (Section 1)

**Project:** PicklePro / MA INTI PACHALLU — React Native Expo (TypeScript, expo-router) + Supabase only
**Repository:** `nihanth2006/ONE`, branch `claude/peaceful-bardeen-vt0dm8`
**Supabase project:** `evinazsokefuaxxgrmob`
**Audit date:** 2026-12-24
**Scope:** Inspection and documentation only. No application code, Supabase table, policy, function or record was changed by this audit. All database access was read-only (`SELECT` through the Supabase MCP SQL tool).

## How to read the evidence in this audit

Every claim in this document set is tagged with how it was established:

| Tag | Meaning |
|---|---|
| **CODE** | Read directly from the repository source on 2026-12-24 (file and line cited). |
| **LIVE-DB** | Read-only query against the connected Supabase project on 2026-12-24. |
| **UNIT** | A `services/*.test.ts` file re-run by me on 2026-12-24 (`npx -y tsx --test`). Unit tests are pure-logic and do not touch Supabase. |
| **DOCUMENTED** | A result stated in an earlier repo report (e.g. `supabase/NEW_CUSTOMER_MODULE_REPORT.md`). I did **not** re-run it in this audit; it is cited as a claim, not as my own evidence. |
| **MOCKED-BROWSER** | Playwright against the built web app with the Supabase network mocked (done earlier this project for the receipt screen only). |
| **USER-PAYMENT** | A real Razorpay Test Mode payment performed by the project owner (order `PP-C-300029`). I did not perform it. |
| **NOT VERIFIED** | Could not be inspected or tested from this environment. |

No customer login credentials exist in this container, so **no authenticated live browser or device test of the Customer role was run in this audit.**

## 1. What the Customer module is

The Customer module is the buyer-facing side of PicklePro. A customer registers or signs in, browses the pickle catalogue that the Manufacturer module publishes, buys jars (online via Razorpay or Cash on Delivery), tracks the order while the manufacturer fulfils it, and afterwards gives taste feedback, raises returns/complaints and manages a profile.

All customer screens live under `app/customer/**` (29 route files: 27 screens + 2 layouts). Authentication, onboarding and password reset live outside that folder (`app/auth/*`, `app/onboarding/*`, `app/reset-password.tsx`).

## 2. Functional areas

| # | Area | Main screens (CODE) | Backend objects (LIVE-DB / CODE) |
|---|---|---|---|
| 1 | **Registration** | `app/auth/register.tsx` (customer branch, `completeCustomer`) | Supabase Auth `signUp`; table `customer_profiles`; DB trigger `new_guard_customer_profiles`; role row in `platform_user_roles` |
| 2 | **Login / session** | `app/auth/login.tsx`, `app/index.tsx`, `app/_layout.tsx`, `app/newBrandIntro.tsx`, `app/customer/newSplashAnimation.tsx` | Supabase Auth `signInWithPassword`; RPC `get_my_auth_context`; tables `platform_user_roles`, `manufacturer_profiles`, `supplier_profiles` |
| 3 | **Password recovery** | `app/auth/login.tsx` (forgot modal), `app/reset-password.tsx` | `supabase.auth.resetPasswordForEmail`, `supabase.auth.updateUser` |
| 4 | **Dashboard (Home)** | `app/customer/(tabs)/index.tsx` | `customer_products`, `product_images`, `categories`, `new_combo_offers` (display uses a hard-coded copy — see findings) |
| 5 | **Discovery / Explore** | `app/customer/(tabs)/explore.tsx`, `app/customer/product/[id].tsx`, `components/explore/*` | `customer_products`, `product_images`, `categories`, `new_finished_batch_stock`, `new_customer_stock_notifications`; Edge Function `new-stock-availability` |
| 6 | **Taste Matcher** | `app/customer/(tabs)/taste.tsx`, `app/customer/taste-results.tsx` | `customer_profiles.taste_profile` (jsonb); engine `services/tasteMatcher.ts` |
| 7 | **Wishlist** | `app/customer/wishlist.tsx` + heart on `components/cards/ProductTile.tsx` | `customer_wishlist` |
| 8 | **Cart** | `app/customer/cart.tsx` | `customer_cart_items` (server trigger `new_cart_reprice` re-prices rows) |
| 9 | **Checkout / addresses / delivery slots** | `app/customer/checkout.tsx`, `app/customer/addresses.tsx` | `customer_addresses`; delivery windows are two fixed options in the screen (`morning`/`evening`); the server picks the date and books capacity in `new_delivery_slots` inside `new_place_order` (RPC `new_get_delivery_slots` exists but no frontend file calls it) |
| 10 | **Payments** | `app/customer/payment.tsx`, `app/customer/newPaymentSuccess.tsx`, `app/customer/order-confirmation.tsx` | Edge Functions `create-payment-order`, `verify-payment`, `check-payment-status`, `new-customer-orders` (COD); RPC `new_place_order`; tables `customer_orders`, `order_items`, `new_payments` |
| 11 | **Receipt / invoice** | `app/customer/newOrderReceipt.tsx`, `components/orders/newOrderInvoiceModal.tsx` | RPCs `new_receipt_get`, `new_receipt_save`; tables `new_order_receipts`, `new_order_invoices` |
| 12 | **Orders & tracking** | `app/customer/orders.tsx`, `app/customer/order/[id].tsx`, `app/customer/tracking/[id].tsx` | `customer_orders`, `order_items`, `new_order_status_history`, `new_manufacturer_order_fulfillments`, `new_batch_allocations`; Realtime |
| 13 | **Returns / refunds** | `app/customer/returns.tsx` | Edge Function `new-customer-returns`; table `customer_returns` |
| 14 | **Taste feedback** | `app/customer/taste-feedback.tsx` | RPC `new_submit_taste_feedback`; table `new_taste_feedback` |
| 15 | **Complaints / support** | `app/customer/complaints.tsx`, `app/customer/support.tsx` | `customer_complaints` (trigger `new_complaint_guard`), `new_support_tickets` |
| 16 | **Profile / settings** | `app/customer/(tabs)/profile.tsx`, `app/customer/settings.tsx`, `app/onboarding/language.tsx`, `app/customer/newLocationPermission.tsx` | `customer_profiles`; Storage bucket `customer-uploads` |
| 17 | **Restock notifications** | `app/customer/newStockNotifications.tsx` | `new_customer_stock_notifications`; `notifications` |
| 18 | **Analytics** | `app/customer/newCustomerAnalytics.tsx` | RPC `new_customer_analytics` |

## 3. Connection to the Manufacturer module

The customer never talks to a manufacturer directly. Every link goes through shared Supabase tables, written by Manufacturer-side RPCs/Edge Functions:

| Manufacturer action | Where it lands | What the customer sees |
|---|---|---|
| Publishes a finished batch (`new_batch_publish`) | `new_finished_batch_stock` (jars per size), recomputes `customer_products.is_available` / `size_stock` | Explore/Product availability, "Out of stock" badge, Notify-Me |
| Sets price (`new_mfg_publish_price`, trigger `new_product_price_sync`) | `customer_products.price` and `sizes[]` | Explore and Product prices; checkout re-prices server-side with `new_catalog_price` |
| Sets manual availability (`new_manufacturer_set_manual_availability`) | `customer_products.manual_out_of_stock` | Product shows as unavailable |
| Order placed by customer | `new_place_order` (CODE `supabase/new_customer_05_order_rpcs.sql:408`) creates `new_manufacturer_order_fulfillments` rows with `visible_to_manufacturer = false`; they become visible to the manufacturer when the order is paid / COD confirmed (same file, line 763) | Order appears in `orders.tsx` immediately; the manufacturer sees it only after payment |
| Moves order status (`new_update_fulfillment_status`, Edge Function `new-customer-orders` action `update_status`) | `customer_orders.status`, `new_order_status_history`, `notifications` | Order list/detail/tracking update through Realtime |
| Assigns batches to order lines (`assign_batches` / `new_assign_order_batches`) | `new_batch_allocations`, `order_items.batch_id/batch_number` | Batch traceability on order detail |
| Restocks | trigger `new_trg_restock_alerts` | Notification to `new_customer_stock_notifications` subscribers |
| Reviews a return | Edge Function `new-customer-returns` action `review` | `customer_returns.status` changes |
| Reads taste feedback | RPC `new_manufacturer_taste_feedback` (pseudonymous) | Customer's own feedback stays in `new_taste_feedback` |

Details and the end-to-end diagram are in `NEW_CUSTOMER_FRONTEND_BACKEND_FLOW.md` and `NEW_CUSTOMER_WORKFLOW_DIAGRAMS.md`.

## 4. Live data snapshot (LIVE-DB, 2026-12-24)

| Item | Value |
|---|---|
| Products in `customer_products` | 56 active; **only 1 currently `is_available`** |
| Categories | 8 |
| Finished stock rows `new_finished_batch_stock` | 1 |
| Customer profiles | 14 (6 active `customer` role rows in `platform_user_roles`) |
| Orders | 16 total: 9 CANCELLED, 3 REJECTED, 3 DELIVERED (all COD), 1 NEW_ORDER (Razorpay, PAID) |
| Payments `new_payments` | 1 Razorpay CAPTURED with `signature_verified = true`; 6 COD `PENDING_COLLECTION`; 9 COD `CANCELLED` |
| `order_items` | 19 |
| `new_batch_allocations` | 1 |
| Returns / Complaints / Support tickets | 1 / 3 / 4 |
| Taste feedback rows | 2 |
| Stock-alert subscriptions | 3 |
| Saved receipts `new_order_receipts` | 0 |
| Cart rows / wishlist rows | 0 / 0 |
| Combo offers `new_combo_offers` | 2 (both active) |

The single captured Razorpay payment (`PP-C-300029`) was made by the project owner (**USER-PAYMENT**). The other 15 orders are probably largely fixture data left by earlier automated test runs (the `p1test.*@picklepro.test` fixture accounts and `CMP-E2E-*` complaint ids are visible in the data and in `supabase/NEW_CUSTOMER_MODULE_REPORT.md`).

## 5. Document map

| Document | Answers |
|---|---|
| `NEW_CUSTOMER_FOLDER_STRUCTURE.md` | Which folder/file does what |
| `NEW_CUSTOMER_ROUTE_MAPPING.md` | Every route, guard and navigation edge |
| `NEW_CUSTOMER_SCREEN_FUNCTIONALITY.md` | Screen-by-screen behaviour (A–M) |
| `NEW_CUSTOMER_BUTTON_CLICK_MAPPING.md` | Button → handler → service → Supabase operation |
| `NEW_CUSTOMER_SUPABASE_DATABASE_MAPPING.md` | Tables, columns, keys, RLS, grants |
| `NEW_CUSTOMER_FRONTEND_BACKEND_FLOW.md` | How data moves; customer ↔ manufacturer |
| `NEW_CUSTOMER_AUTH_SECURITY_AUDIT.md` | Auth, roles, RLS, payment security |
| `NEW_CUSTOMER_WORKFLOW_DIAGRAMS.md` | Mermaid diagrams for 10 workflows |
| `NEW_CUSTOMER_TESTING_AUDIT.md` | What was tested, how, with what evidence |
| `NEW_CUSTOMER_BUGS_AND_FINDINGS.md` | Classified findings with recommended fixes |
| `NEW_CUSTOMER_TECHNICAL_AUDIT_REPORT.md` | Consolidated report, status table, counts |
| `NEW_CUSTOMER_EXECUTIVE_SUMMARY.md` | One-page summary for the project manager |
