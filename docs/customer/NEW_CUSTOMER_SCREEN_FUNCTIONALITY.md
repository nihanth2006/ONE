# NEW_CUSTOMER_SCREEN_FUNCTIONALITY — Customer Role Technical Audit (Section 4)

Evidence tags: **CODE**, **LIVE-DB**, **UNIT**, **DOCUMENTED**, **MOCKED-BROWSER**, **USER-PAYMENT**, **NOT VERIFIED** (defined in `NEW_CUSTOMER_MODULE_OVERVIEW.md`). "Live-tested" in this document means a real authenticated run against Supabase; **I did not perform any live authenticated customer run in this audit**, so the "Tested?" line states only what other evidence exists.

Architecture reminder: screens → Zustand store `store/useAppStore.ts` → `data/repositories/customerSupabaseRepository.ts` (tables) **or** `services/*` (Edge Functions / RPCs). Screens almost never call Supabase directly (the only direct calls are `app/_layout.tsx:85` `onAuthStateChange`, `app/customer/payment.tsx:163` `auth.getSession`, `app/reset-password.tsx:268/286`).

---

## A. Authentication

### A1 Registration — `app/auth/register.tsx` (customer branch)
* **Form** (react-hook-form `customerForm`): full name, e-mail, mobile, gender, password.
* **Submit** `customerForm.handleSubmit(completeCustomer)` (line 760) → `customerSupabaseRepository.signUpCustomer` (line 492 of the repository) → `supabase.auth.signUp` with metadata `full_name`, `mobile`, `gender`. **The role is never sent by the client** ("NEVER pass a privileged or chosen role", repository comment); the lowest-privilege `customer` role is assigned server-side (database trigger; LIVE-DB `platform_user_roles` has 6 active customer rows).
* If the project returns a session, the client upserts `customer_profiles` (`id`, `full_name`, `email`, `mobile`, `role:'customer'`, `gender`). The DB trigger `new_guard_customer_profiles` forces `role := 'customer'` on INSERT and rejects any later change to `role` (LIVE-DB function source read).
* **Success:** if e-mail confirmation is required → toast "Confirmation link sent — verify your email then sign in" and `router.replace('/auth/login')`; otherwise `hydrateCustomerFromSupabase()`, `signIn('customer')`, `router.replace('/customer/(tabs)')`.
* **Errors:** `res.error` is shown as inline `submitError` + toast. Validation errors come from the form schema.
* **Offline branch (Supabase not configured):** creates a local `demo-<email>` user and enters the app. In a configured build this branch is unreachable (`isSupabaseConfigured()` is true when URL and key env vars are present).
* **Tested?** UNIT `services/newCustomerRegistration.test.ts` 2/2 pass (UNIT, 2026-12-24). Live signup NOT VERIFIED in this audit; DOCUMENTED API tests in `supabase/tests/new_customer_e2e.mjs` (94/94 in the earlier report).

### A2 Role selection — `app/onboarding/role-select.tsx`
Chooses a portal (customer/supplier/manufacturer); pushes to `/auth/login` or `/auth/register` carrying the choice. Presentation only; role authority is server-side.

### A3 Login — `app/auth/login.tsx`
* `onSubmit` (line ~335) → `customerSupabaseRepository.signInCustomer` → `supabase.auth.signInWithPassword` (CODE repository line 400-458), then `resolveAuthContextFromSupabase` → RPC `get_my_auth_context` (SECURITY DEFINER, execute granted to `authenticated` only; LIVE-DB) which returns roles from `platform_user_roles` plus manufacturer/supplier status.
* Then store `setCustomerUser`, `setAuthorizedRoles`, `hydrateCustomerFromSupabase()`; `resolvePostLoginRoute` decides the dashboard. If the selected portal is not among the user's authorized roles → `signOut()` + error message (login.tsx ~371).
* **Errors:** Supabase error text or "Invalid email or password" in `authError` + toast.
* **Session persistence:** `lib/supabase.ts` creates the client with `persistSession: true`, `autoRefreshToken: true`, storage = AsyncStorage wrapper. `app/index.tsx` restores the last dashboard.
* **Tested?** UNIT `authRoleRouting` 5/5, `newAuthAndRaiseTicketRules` 8/8 (UNIT). Live login NOT VERIFIED (no credentials).

### A4 Session handling / logout
* `app/_layout.tsx:85` subscribes to `supabase.auth.onAuthStateChange`; a `PASSWORD_RECOVERY` event routes to `/reset-password` (line 93).
* Logout: Profile/Settings → `newSignOutConfirmation` → store `signOut()` (line ~500) → `customerSupabaseRepository.signOutCustomer()` (errors ignored by `.catch(() => {})`), then `clearLocalAuthSession()`, which (when Supabase is configured) empties the local cart, wishlist, orders, returns and complaints in the persisted store `picklepro-demo-storage-v1` (CODE `store/useAppStore.ts:468-504`). The server sign-out call is fire-and-forget; if it fails the local session is still cleared but the refresh token is not revoked server-side (L-05).

### A5 Password recovery
* Login screen "Forgot password" modal → `handleSendPasswordReset` → `customerSupabaseRepository.resetPasswordForEmail` (line 470).
* `app/reset-password.tsx` → `supabase.auth.updateUser({ password })` (line 268) then `signOut({scope:'local'})` (286) and `router.replace('/auth/login?reset=success')`. Expired links → `handleRequestNewLink`.
* Supabase advisor (LIVE-DB): **leaked-password protection is disabled** (finding M-04).

---

## B. Home — `app/customer/(tabs)/index.tsx`
* **Data:** products from the store (`customerProducts`), hydrated from `customer_products` via `customerSupabaseRepository.fetchPublicProducts` / `syncLiveCatalog`; images from `product_images`/Storage.
* **Static/mock content:** the *Combo offers* strip renders `COMBO_OFFERS` from `data/mock/comboOffers.ts` (hard-coded titles, items, prices 749/849/879); the Avakaya story images come from `data/mock/images`. LIVE-DB `new_combo_offers` currently has the same two combos and the same offer prices, so the values agree today, but the screen does not read the table (finding M-03).
* **Actions:** profile avatar → Profile; location chip → bottom sheet / `/customer/newLocationPermission`; search `handleHomeSearchSubmit` → Explore with query; product tiles → `/customer/product/[id]`; taste CTA → Taste tab; story → `/customer/avakaya-story`.
* **Tested?** DOCUMENTED earlier report: "Home — NOT TESTED / PARTIALLY WORKING". No live test in this audit.

## C. Explore & Product

### C1 Explore — `…/explore.tsx`
* **Catalogue:** `newOutOfStockService.fetchLiveProducts()` (`customer_products`, `new_finished_batch_stock` where `status='ELIGIBLE'`, `new_customer_stock_notifications`) then store `syncLiveCatalog` (per-size prices and per-size stock; commit `eff2bee`).
* **Categories:** `categories` table (8 rows, public read). **Images/jars:** `HangingRopeCarousel` / `HangingPickleJar` render 3D glass jars; images from `product_images` (56 rows).
* **Search/filter:** `query` state filters the carousel (`setQuery`, clear button). Category: Home shortcuts deep-link to `/customer/(tabs)/explore?category=…` and the screen jumps the carousel to the first matching product (CODE `explore.tsx:136-169`); there is no on-screen category filter control.
* **Selection panel:** price, weight, availability badge (`explore-out-of-stock-badge`), Add to Cart (`handleAddActiveToCart` line 492), Buy Now (`handleBuyActiveNow` 508 → `/customer/checkout`), Notify Me (`handleNotifyActiveProduct` 528) , View Details (`handleOpenProduct` 555).
* **Price rule:** after commit `eff2bee`, adding from Explore uses the size price from `sizes[]`. The **16 products whose headline `customer_products.price` differs from the default size price are unchanged**; the owner has not approved a fix (open decision; see `docs/new_PRICING_ARCHITECTURE_REPORT.md`).
* **Stock reality (LIVE-DB):** 56 active products, **1 available**. For the other 55 the panel shows Out of Stock and Notify Me.
* **Guest behaviour:** Add/Buy/Notify for a signed-out user → `router.push('/auth/login')` (CODE lines 278-286).
* **Tested?** DOCUMENTED: "Explore — WORKING: Browser, live availability call, catalogue from DB, Storage images" (earlier report). UNIT `newSizeStockRules` 7/7, `newOutOfStockRules` 9/9, `exploreCarouselEngine` 8/8, `newCartPriceSync` 3/3.

### C2 Product detail — `app/customer/product/[id].tsx`
* Loads the product from the store, refreshed by `newOutOfStockService.fetchLiveProducts()` (line 72) and subscription state `fetchCustomerSubscriptions()` (line 83).
* Variants = `sizes[]`; quantity stepper capped by `maxSelectableQty` (per-size stock). Add to Cart `handleAddToCart`; Buy Now `handleBuyNow` → `/customer/checkout`; Notify Me `handleNotifyMe` → `newOutOfStockService.subscribeNotifyMe` → Edge Function `new-stock-availability` (`notify_me_subscribe` → RPC `new_stock_subscribe`).
* Guests see "Sign in as Customer to enable alerts →" (line 419).
* Info sections accordion (`openSection`). Contains static content imports from `@/data/mock/pickleData` (images) — observation O-04.
* **Tested?** DOCUMENTED earlier report: "Product details — NOT TESTED (screen not browser-driven)".

### C3 Notify Me (restock) — see also L
* Server RPC `new_stock_subscribe` (SECURITY DEFINER, authenticated only). Table `new_customer_stock_notifications` is **SELECT-only for clients**; all writes go through the RPC (LIVE-DB grants). Fallback code in `newOutOfStockService.ts:275` would attempt a direct upsert if the Edge Function is unreachable; that write is denied by the current grants and returns an error message (dead fallback, finding L-03).
* Restock alert delivery: trigger `new_trg_restock_alerts` → `notifications` (LIVE-DB function exists).

## D. Taste Matcher — `…/taste.tsx`, `taste-results.tsx`
* Multi-step quiz (`handleSelect`, `handleNext`, step state); on the last step `saveTasteProfile(draft)` → store → `customerSupabaseRepository.saveTasteProfile` → `UPDATE customer_profiles SET taste_profile = …` (`.eq('id', userId)`, `maybeSingle`; returns an error if no row updated). Then `router.push('/customer/taste-results')`.
* Results: `loadRecommendations` → `fetchTasteMatcherProducts` (reads `customer_products` taste attributes) → `rankTasteProducts` in `services/tasteMatcher.ts`. Weights (CODE): spice 25, tanginess 20, oil 15, ingredients 25, garlic 15 = 100. Buy Now → Checkout.
* **Gap (DOCUMENTED + CODE):** no saltiness/oiliness preference beyond the oil-base question.
* **Tested?** UNIT `services/newTasteMatcher.test.ts` **fails to run** (it imports `bun:test`; pre-existing; 0/1 under `tsx --test`). No other test of the ranking engine was found; ranking correctness is therefore NOT VERIFIED by an executing test.

## E. Wishlist — `wishlist.tsx` + `ProductTile` heart
* Heart → store `toggleWishlist(productId)` (optimistic) → `customerSupabaseRepository.setWishlistItem` (errors swallowed with `.catch(() => {})`). Table `customer_wishlist` (PK `user_id, product_id`; RLS `wishlist_own`). The screen has no handlers of its own. Empty state → Explore.
* LIVE-DB: 0 wishlist rows. **Tested?** NOT VERIFIED live; no unit test specific to wishlist sync.

## F. Cart — `cart.tsx`
* Lines in store `cart`; `updateCartQty`, `removeFromCart` update locally and call `upsertCartItem` / `removeCartItem` (`customer_cart_items`; server trigger `new_cart_reprice` overwrites `unit_price` from the catalog). Combo lines render via `getComboOffer` (mock file) but are priced server-side from `new_combo_offers`.
* Promo: UI accepts only the two literals `AVAKAYA10` / `PICKLE10` (store `applyPromoCode`, CODE line 851; message says "10% demo discount"). The server validates codes against `new_promo_codes` (LIVE-DB: the same two codes, 10 %, active). A new code added to the table cannot be applied through the UI (finding M-05).
* Out-of-stock banner `cart-out-of-stock-banner` disables checkout. Proceed → `/customer/checkout`.
* UNIT: `newCartStepperRules` 3/3, `newCartPriceSync` 3/3.

## G. Checkout — `checkout.tsx`, `addresses.tsx`
* Shows the selected address and totals; **two hard-coded delivery windows** (`morning` 9–1, `evening` 4–8). The chosen id is passed as `?slot=`; the server converts it to a date and books `new_delivery_slots` capacity inside `new_place_order` (CODE `supabase/new_customer_05_order_rpcs.sql:193,355-368`).
* Address book: add/edit/delete/default → store → `syncAddresses` → `customer_addresses` (PK `user_id,id`, RLS `addresses_own`). LIVE-DB: 4 rows.
* Displayed tax = 8.5 % (client constant) while the server uses its settings value; the real receipt of `PP-C-300029` shows ₹345 + ₹29 tax = ₹374 (LIVE-DB `new_receipt_get`), consistent with 8.5 % rounded.

## H. Payment — `payment.tsx`, `newPaymentSuccess.tsx`, `order-confirmation.tsx`

| Aspect | Behaviour (CODE) | Real / mocked |
|---|---|---|
| Live stock gate | `handlePay` first runs `newOutOfStockService.validateCartLive` (re-reads catalogue) and blocks if any line is out of stock | real (reads DB) |
| **Razorpay path** | 1) `create-payment-order` (JWT) → RPC `new_place_order` (server prices, stock reservation, slot booking; fulfilments hidden) → Razorpay `/orders` for the **DB-computed** amount in paise → `new_attach_razorpay_order`. 2) client opens Razorpay checkout (`openRazorpayMobileCheckout`; web/native adapters). 3) `verify-payment`: HMAC signature check **and** fetch of the payment from Razorpay; only a provider-`captured` payment for the exact amount marks PAID. | real code; keys are Supabase Edge secrets, never in the app |
| Failure/cancel | Failure state with `Check Payment Status` → `check-payment-status` (reconciles with Razorpay), `Retry verification`; pending attempt cached in AsyncStorage (`PENDING_CHECKOUT_STORAGE_KEY`) and reused by fingerprint; server returns `CHECKOUT_EXPIRED` / `ALREADY_PAID` | real |
| **COD path** | `placeCustomerOrderApi` → Edge Function `new-customer-orders` action `place` → RPC `new_place_order` with `paymentMethod:'Cash on Delivery'` → `router.replace('/customer/order-confirmation')` | real |
| Idempotency | `getCheckoutIdempotencyKey('COD' / 'RAZORPAY')` sent to the server | real |
| Order creation | Only inside the Postgres function; clients have **no INSERT grant** on `customer_orders` (LIVE-DB) | real |
| Webhook | `new-razorpay-webhook` deployed (`verify_jwt=false`; source read through the Supabase MCP: rejects a bad `x-razorpay-signature` with 401, de-duplicates on `x-razorpay-event-id` in `new_razorpay_webhook_events`). **LIVE-DB: `new_razorpay_webhook_events` has 0 rows, so no webhook delivery has ever been received**; whether the webhook URL is configured in the Razorpay Dashboard is NOT VERIFIED | deployed; never exercised |
| Mock/legacy | Store `placeCustomerOrder` (local order with random id) and the direct-insert fallback in `newCustomerOrderService.ts:173-250` still exist but are unreachable: nothing calls the store action and the fallback insert is denied by grants (findings L-01, L-02) | dead code |

**Evidence of a real payment:** LIVE-DB shows order `PP-C-300029` (`NEW_ORDER`, `PAID`, Razorpay, netbanking) with `new_payments` row `CAPTURED`, `signature_verified = true`, provider id `pay_UFb3IWSrCbxjTQ`, and `new_payment_events` rows `RAZORPAY_ORDER_CREATED` (source `create`) and `PAYMENT_CAPTURED` (source `verify`), i.e. it was confirmed through `verify-payment`, not the webhook. **This payment was made by the project owner; I did not run it** (USER-PAYMENT). It proves one successful Test-Mode capture through the deployed functions. It does not by itself prove failure/cancel/refund/webhook paths. DOCUMENTED earlier: forged signatures refused, 503 before any order when secrets were missing.

## I. Receipt — `newOrderReceipt.tsx` (+ `newReceiptPrinter` overlay)
* Loads `new_receipt_get(order_id)` (SECURITY DEFINER; owner or admin; LIVE-DB output for `PP-C-300029` read-only). Progressive print animation (`services/newReceiptPrintRules`), buttons **Print**, **Download PDF** (`pdf-lib`), **Save to My Orders** (`new_receipt_save` → `new_order_receipts`) appear only after printing; **Replay** and reduced-motion supported.
* **Tested:** MOCKED-BROWSER 23/23 checks with the real JSON of `PP-C-300029` and a mocked Supabase network (earlier this project). UNIT `newReceiptRules` 12/12, `newReceiptWorkflow` 11/11, `newReceiptPrintRules` 6/6. Native print/share and PDF on a device: NOT VERIFIED. LIVE-DB: 0 saved receipts, so "Save to My Orders" has never been run against live data.
* The post-payment overlay (`components/customer/newReceiptPrinter.tsx`) is a separate older component and still uses the previous visual style.

## J. Orders — `orders.tsx`, `order/[id].tsx`, `tracking/[id].tsx`
* **History:** `loadOrders` → `newCustomerOrderService` (`new-customer-orders` action `my_orders`, user client, RLS-scoped, limit 200) plus `fetchCustomerReturnsApi`. Pull-to-refresh and Realtime `postgres_changes` channels on `customer_orders`/related tables (orders.tsx ~111-156).
* **Detail:** order lines (`order_items`), invoice modal (`get_invoice` / `new_order_invoices`), receipt button, **cancel** (`cancelCustomerOrderApi` → action `cancel` → RPC `new_customer_cancel_order`), **Check Razorpay status** (`handleCheckRazorpayStatus` → `check-payment-status`).
* **Tracking:** timeline from `customer_orders.timeline` / `new_order_status_history`, Realtime `postgres_changes` on `customer_orders` (UPDATE), `new_manufacturer_order_fulfillments`, `order_items` and `new_order_status_history` (INSERT) filtered to the order (`tracking/[id].tsx` 75-101; `order/[id].tsx` 102-128; `orders.tsx` 115-150 also subscribes to `notifications`). All of these tables are in the `supabase_realtime` publication (LIVE-DB). Live delivery of events was not measured (DOCUMENTED: not tested).
* **Batch traceability:** `order_items.batch_id`/`batch_number` and `new_batch_allocations` (visible to the owning customer by RLS `alloc_read`). LIVE-DB: only 1 allocation exists. Whether the batch number is rendered on the detail screen was not individually traced → NOT VERIFIED in UI.
* **Returns/refunds:** see K2.
* LIVE-DB statuses present: CANCELLED 9, REJECTED 3, DELIVERED 3, NEW_ORDER 1.
* **Tested?** DOCUMENTED: API suite 94/94 (order lifecycle to DELIVERED, cancel), concurrency 2/2; UNIT `newDeliveryTrackingRules` 6/6, `newOrderWorkflowIntegration` 5/5, `newAutomaticOrderRouting` 7/7, `newCustomerOrderRules` 5/5.

## K. Feedback, returns, complaints
### K1 Taste feedback — `taste-feedback.tsx`
Form (spice/sourness/saltiness/oil/sweetness, extra issues, 1-5 stars, comment, optional photo) → `submitTasteFeedbackApi` → RPC `new_submit_taste_feedback(p_payload)` (SECURITY DEFINER; DB validates delivered-only ownership and uniqueness). History from `new_taste_feedback` (RLS own rows), Realtime channel `new-taste-feedback-<userId>`. LIVE-DB: 2 feedback rows. DOCUMENTED: delivered-only, no duplicates, manufacturer view pseudonymous. `new_taste_feedback_investigations` has RLS on and **no policies** (manufacturer updates go through RPC `new_manufacturer_update_taste_investigation`).
### K2 Returns — `returns.tsx`
Select delivered order → product → reason → optional photo (`handleAttachPhoto` → Storage `customer-uploads`, own folder) → `handleSubmit` → `submitCustomerReturnApi` → Edge Function `new-customer-returns` action `create` (duplicate → 409; ownership/delivered check). Local store fallback `submitReturnRequest` only when Supabase is not configured (generates a random `RET-2026-####` id). Refund execution: RPCs `new_request_refund` / `new_claim_refund` / `new_record_refund_result` and table `new_refunds`; **no refund has ever been executed** (LIVE-DB: `new_refunds` has 0 rows; DOCUMENTED "Refunds — NOT TESTED"). The one return in the database is a COD order, which correctly creates no provider refund.
### K3 Complaints — `complaints.tsx`
react-hook-form → store `submitCustomerComplaint` (optimistic; builds a local id `CR-2026-####` and `createdAt: '16 Jun 2026'` — a hard-coded date at `store/useAppStore.ts:1215`) → `customerSupabaseRepository.createComplaint` → `INSERT customer_complaints`. DB trigger `new_complaint_guard` forces status `UNDER REVIEW`, verifies the order belongs to the caller and notifies the customer and the order's manufacturer. **The insert result is not checked** (`createComplaint` ignores `{error}` and the store call has `.catch(() => {})`), so the toast "Complaint … recorded for review" can show even if the insert is rejected (finding H-01). LIVE-DB: 3 complaints, all `CMP-E2E-*` test rows with `created_at_label = NULL`.
### K4 Support — `support.tsx`
FAQ accordion; `handleRequestCallback` → `createSupportTicketApi` → INSERT `new_support_tickets` (RLS `support_insert`; trigger `new_support_ticket_guard`). LIVE-DB: 4 tickets.

## L. Notifications / restock — `newStockNotifications.tsx`
Lists subscriptions (`fetchCustomerSubscriptions`, Edge `customer_subscriptions`), unsubscribe `unsubscribeNotifyMe` (`notify_me_unsubscribe`). In-app notifications use table `notifications` (SELECT + UPDATE-own for clients) and `app/shared/notifications.tsx`; `new-customer-orders` actions `notifications_inbox`/`notification_read`. Realtime publication includes `notifications` and `new_customer_stock_notifications` (LIVE-DB).

## M. Profile & settings — `profile.tsx`, `settings.tsx`, `onboarding/language.tsx`, `newLocationPermission.tsx`
* Profile avatar: `newPhotoAdjusterModal` → upload to Storage bucket `customer-uploads` (private, 10 MB limit; policies `new_customer_uploads_storage_insert/select`) via `lib/supabaseStorage` → store avatar action (`store/useAppStore.ts` ~line 518-527) → `customerSupabaseRepository.updateCustomerProfile({ avatarUrl })` (failure ignored with `.catch(() => {})`).
* Clients hold INSERT/UPDATE on all `customer_profiles` columns (LIVE-DB column grants), restricted to their own row by RLS. The trigger `new_guard_customer_profiles` raises an error if `role` is changed, forces `role='customer'` on INSERT and silently restores `id`, `email` and `created_at` on UPDATE, so a customer cannot escalate through this table (function source read).
* Language: `/onboarding/language?returnTo=settings`; DB column `preferred_language`. Order/promo alert toggles are plain `useState` (`settings.tsx:37-38`) — **not persisted anywhere**, they reset on every visit (CODE). "Reset" (`setConfirmReset`) clears local state.
* Location: `newLocationService`/`newLocationStore` (device location, local storage; no Supabase table).
* Sign out: confirmation dialog → `signOut()`.
* UNIT `newProfileAvatarRules` 8/8, `newLocationRules` 6/6.
