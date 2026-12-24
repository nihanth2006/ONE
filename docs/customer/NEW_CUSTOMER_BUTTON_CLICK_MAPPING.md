# NEW_CUSTOMER_BUTTON_CLICK_MAPPING — Customer Role Technical Audit (Section 5)

**Method (CODE).** A script (`extract.js`, kept in the session scratchpad, not in the repo) listed every `onPress` / `onChangeText` / `onValueChange` / `onSubmitEditing` and every `router.push|replace` in every file of `app/customer/**`, `app/auth/**`, `app/onboarding/**`, `app/reset-password.tsx`, `app/index.tsx`, `app/_layout.tsx`. Line numbers below come from that extraction (2026-12-24). I then traced the handler bodies for the commerce-critical buttons (marked ✔ = handler body read). Rows marked "nav" only call `expo-router` (no backend). Where a handler body was not traced I say so rather than guess.

`—` in "Supabase operation" means no backend call. "Result" describes what the code shows on success/error.

## 1. Authentication

| Screen | Button / element | Handler (file:line) | Function called | Service file | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Login ✔ | "Sign in securely" (`login-submit-btn`) | `onSubmit` login.tsx:~335 | `customerSupabaseRepository.signInCustomer` → `resolveAuthContextFromSupabase` → store `hydrateCustomerFromSupabase` | `data/repositories/customerSupabaseRepository.ts:400` | Auth `signInWithPassword`; RPC `get_my_auth_context`; SELECT `customer_profiles`, cart, wishlist, addresses, orders (hydrate) | role dashboard via `resolvePostLoginRoute` → `router.replace(targetRoute)` (170/210) | error → `authError` + toast; role not allowed for chosen portal → `signOut()` + message |
| Login | Show/hide password | login.tsx:774 `setShowPassword` | local state | — | — | — | — |
| Login | "Forgot password" | login.tsx:795 `handleOpenForgotPassword` | opens modal | — | — | modal | — |
| Login ✔ | "Send reset link" | login.tsx:939 `handleSendPasswordReset` | `customerSupabaseRepository.resetPasswordForEmail` | repository:470 | Auth `resetPasswordForEmail` | modal closes | toast on result |
| Login | Language | login.tsx:631 | nav | — | — | `/onboarding/language` | — |
| Login | "Create account" (`login-create-account-btn`) | login.tsx:847 | nav | — | — | `/auth/register` | — |
| Login | Invite password setup | login.tsx:1008 `handleCompleteInvitePassword` | invite flow (not traced; supplier/manufacturer-oriented) | — | not traced | role workspace | NOT VERIFIED |
| Register ✔ | "Create account" (customer) | register.tsx:760 `customerForm.handleSubmit(completeCustomer)` | `customerSupabaseRepository.signUpCustomer` then `hydrateCustomerFromSupabase`, `signIn('customer')` | repository:492 | Auth `signUp`; UPSERT `customer_profiles` | `/customer/(tabs)` or `/auth/login` (if e-mail confirmation) | error → `submitError` + toast |
| Register | Show/hide password | register.tsx:738 | local | — | — | — | — |
| Register | "Sign in" link | register.tsx:519 | nav | — | — | `/auth/login` | — |
| Role select | Role card / Back | role-select.tsx:144/169/85/192 | `handleSignInForRole`, nav | — | — | login / register | — |
| Reset password ✔ | "Update password" | reset-password.tsx:442 `handleUpdatePassword` | `supabase.auth.updateUser` then `signOut({scope:'local'})` | `lib/supabase.ts` | Auth `updateUser` | `/auth/login?reset=success` | error shown inline |
| Reset password | "Request new link" | reset-password.tsx:512 `handleRequestNewLink` | repository `resetPasswordForEmail` (not traced to line) | — | Auth `resetPasswordForEmail` | stays | — |
| Onboarding | Skip / Next / Get started | index.tsx:69/96/102 | nav | — | — | language → login | — |
| Language | Continue | language.tsx:95 `handleContinue` | `lib/i18n` set language; `returnTo=settings` → `/customer/settings` | — | none for onboarding; for a signed-in user a language write to `customer_profiles.preferred_language` exists in the repository (NOT individually traced) | back / login | — |

## 2. Home, Explore, Product

| Screen | Button / element | Handler | Function called | Service file | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Home | Avatar (`dashboard-profile-avatar-btn`) | index.tsx:167 | nav | — | — | `/customer/(tabs)/profile` | — |
| Home | Location chip | index.tsx:190 → 132 | `setLocationSheet(true)` / nav | `store/newLocationStore` | — | location sheet / `/customer/newLocationPermission` | — |
| Home | Search submit | index.tsx:199/217 `handleHomeSearchSubmit` | nav with query | — | — | `/customer/(tabs)/explore` | — |
| Home | Product tile / hero | index.tsx:252, 310 | nav | `components/cards/ProductTile` | — | `/customer/product/[id]` | — |
| Home | Combo tile | index.tsx:371 `COMBO_OFFERS.map` | add combo / nav (mock data source) | `data/mock/comboOffers.ts` | none at tap; server prices at order | cart | see finding M-03 |
| Home | "Taste matcher" CTA | index.tsx:322 | nav | — | — | `/customer/(tabs)/taste` | — |
| Home | Story card | index.tsx:385 | nav | — | — | `/customer/avakaya-story` | — |
| Explore | Jar select | explore.tsx:348 `handleSelectJar` | local state | `services/exploreCarouselEngine` | — | — | — |
| Explore | Search box / clear | explore.tsx:330/399 `setQuery` | local state | — | — | — | — |
| Explore ✔ | **Add to Cart** (`explore-add-to-cart-btn`) | explore.tsx:492 `handleAddActiveToCart` | store `addToCart(product, size, price)` | store | UPSERT `customer_cart_items` (via `upsertCartItem`; trigger `new_cart_reprice`) | stays; toast | guest → `/auth/login` (286) |
| Explore ✔ | **Buy Now** (`explore-buy-now-btn`) | explore.tsx:508 `handleBuyActiveNow` | `addToCart` then nav | store | UPSERT `customer_cart_items` | `/customer/checkout` (278) | guest → login |
| Explore ✔ | **Notify Me** | explore.tsx:528 `handleNotifyActiveProduct` → 283 | `newOutOfStockService.subscribeNotifyMe` | `services/newOutOfStockService.ts` | Edge `new-stock-availability` `notify_me_subscribe` → RPC `new_stock_subscribe` | toast | success message from server; "requires auth" → login |
| Explore | View Details | explore.tsx:555 `handleOpenProduct` | nav | — | — | `/customer/product/${id}` (249) | — |
| Product ✔ | Qty − / + | product/[id].tsx:318/337 | local `setQuantity` bounded by `maxSelectableQty` | `services/newSizeStockRules` | — | — | — |
| Product | Size chips | (inside size selector, not enumerated by script) | local state | — | — | — | — |
| Product ✔ | Add to Cart (`product-add-to-cart-btn`) | product/[id].tsx:353 `handleAddToCart` | store `addToCart` | store | UPSERT `customer_cart_items` | toast | — |
| Product ✔ | Buy Now | :428 `handleBuyNow` (174) | `addToCart` + nav | store | UPSERT `customer_cart_items` | `/customer/checkout` | — |
| Product ✔ | Notify Me (`product-notify-me-btn`) | :382 `handleNotifyMe` → 181 | `subscribeNotifyMe` | `newOutOfStockService.ts` | as above | toast | — |
| Product | "Sign in as Customer…" | :419 | nav | — | — | `/auth/login` | — |
| Product | Info section header | :470 | toggles `openSection` | — | — | — | — |
| Product / tiles | ♥ wishlist | `ProductTile` → store `toggleWishlist` | store | `customerSupabaseRepository.setWishlistItem` | UPSERT/DELETE `customer_wishlist` | — | optimistic; DB errors swallowed |

## 3. Taste Matcher

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Taste ✔ | Option card | taste.tsx:233 `handleSelect` | local | `services/tasteMatcher` | — | — | — |
| Taste | Back | :267 `setStep(step-1)` | local | — | — | — | — |
| Taste ✔ | Next / See matches | :283 `handleNext` → `saveTasteProfile(draft)` (161) | store `saveTasteProfile` | `customerSupabaseRepository.saveTasteProfile` (898) | UPDATE `customer_profiles.taste_profile` WHERE `id = auth user` | `/customer/taste-results` (170) | error → toast, stays |
| Taste results | Retry / Edit preferences | taste-results.tsx:150/155/167/172/189 | `loadRecommendations`, `handleEditPreferences` | `fetchTasteMatcherProducts` (663) + `rankTasteProducts` | SELECT `customer_products` | taste tab (111) or back (109) | — |
| Taste results ✔ | Buy now | :269 `handleBuyNow` (122) | `addToCart` + nav | store | UPSERT `customer_cart_items` | `/customer/checkout` | — |
| Taste results | View product | :254/275 | nav | — | — | `/customer/product/[id]` | — |

## 4. Cart, Checkout, Addresses

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Cart ✔ | Remove (✕) | cart.tsx:274 | store `removeFromCart(productId,size)` | repository `removeCartItem` (998) | DELETE `customer_cart_items` | — | local first; DB failure ignored |
| Cart ✔ | − / + | :281/288 | store `updateCartQty(id,size,±1)` | `upsertCartItem` (980) | UPSERT `customer_cart_items` | — | clamped by stock rules |
| Cart | Combo − / + / remove | :81/86/94 | `onChangeQuantity`, `onRemove` | store | same | — | — |
| Cart | Promo toggle / Apply / clear | :300/339/330 | `setShowPromoBox`, store `applyPromoCode(code)`, `clearPromoCode` | store | none client-side (server validates later in `new_place_order`) | — | only literal `AVAKAYA10`/`PICKLE10` accepted by UI |
| Cart ✔ | Proceed to checkout (`cart-proceed-checkout-btn`) | :391 → 399 | nav (blocked while out-of-stock banner) | — | — | `/customer/checkout` | — |
| Cart | Empty-state action | :197 | nav | — | — | Explore | — |
| Checkout | Back to cart | checkout.tsx:162 | nav | — | — | `/customer/cart` | — |
| Checkout | Change address | :215 → 217 | nav | — | — | `/customer/addresses` | — |
| Checkout ✔ | Slot radio | :235 `setSlotId` | local (`morning`/`evening`) | — | — | — | — |
| Checkout ✔ | Continue to payment (`checkout-continue-payment-btn`) | :305 `handleContinueToPayment` (115) | nav with `slot` | — | — | `/customer/payment?slot=` | blocked if out-of-stock blocker shown |
| Addresses | Edit / Delete / Set default / Add / Save | addresses.tsx:110/114/126/137/232 | store `updateAddress`/`deleteAddress`/`setDefaultAddress`/`addAddress` via `handleSave` | repository `syncAddresses` (1031) | replace-sync `customer_addresses` for the user | — | errors swallowed (`.catch(() => {})`) |

## 5. Payment (all ✔ read)

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Payment | Method card (Razorpay / COD) | payment.tsx:661 | local `setMethod` | — | — | — | — |
| Payment | **Pay** / **Place order** | :635, :705 `handlePay` (319) | stock gate `validateCartLive` → Razorpay branch (:372-470) or COD branch (:490-565) | `newOutOfStockService`, `newPaymentApiClient` (`invokeRazorpayEdgeFunction`), `newRazorpayMobileSdk`, `newCustomerOrderService.placeCustomerOrderApi` | **Razorpay:** Edge `create-payment-order` (JWT) → RPC `new_place_order` + `new_attach_razorpay_order`; Razorpay checkout; Edge `verify-payment` → RPC `new_mark_order_paid`. **COD:** Edge `new-customer-orders` `place` → RPC `new_place_order` | Razorpay → `newPaymentSuccess` (189); COD → `order-confirmation` (562) | failure state card with code/message; stock errors stop before any order is created |
| Payment | Retry verification | :615 `handleRetryVerification` | re-calls `verify-payment` (209) | `newPaymentApiClient` | Edge `verify-payment` | success screen | error → failure card |
| Payment | Check payment status | :626 `handleCheckPaymentStatus` (262) | Edge `check-payment-status` | `newPaymentApiClient` | Edge → Razorpay `/orders/{id}/payments` → `applyProviderPayment` | success screen if PAID | message text |
| Payment | Dismiss failure | :644 | `setFailureState(null)` | — | — | — | — |
| Payment success | View order | newPaymentSuccess.tsx:188 `handleViewOrder` (105) | nav | — | — | `/customer/order/[id]` | — |
| Payment success | Continue shopping | :197 (112) | nav | — | — | Explore | — |
| Order confirmation | View order / My orders | order-confirmation.tsx:87/93 | nav | — | — | order / orders | — |

## 6. Orders, tracking, receipt

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Orders ✔ | Refresh / pull | orders.tsx:187/202 `loadOrders(true)` | `fetchCustomerMyOrders`, `fetchCustomerReturnsApi`, `fetchSavedReceiptOrderIds` | `newCustomerOrderService`, `newReturnTicketService`, `newReceiptService` | Edge `new-customer-orders` `my_orders` (RLS-scoped SELECT `customer_orders`); Edge `new-customer-returns` `list`; SELECT `new_order_receipts` | — | error banner |
| Orders | Order card / details | :260/361/400/418 | nav | — | — | `/customer/order/[id]` | — |
| Orders | Track | :409 | nav | — | — | `/customer/tracking/[id]` | — |
| Orders | Receipt | :345 (346) | nav | — | — | `/customer/newOrderReceipt?orderId=` | — |
| Orders | Raise ticket / Return | :375 `handleRaiseTicket`, :386 (387) | nav via `newReturnTicketNavigation` | — | — | returns / taste-feedback with order | — |
| Order detail | Retry load | order/[id].tsx:230 `loadOrder` | `fetchCustomerOrderById` | `newCustomerOrderService` (338) | Edge `get_order` | — | — |
| Order detail | Invoice | :254 `setInvoiceOpen(true)` | modal → `fetchOrderInvoiceApi` | `newCustomerOrderService` (841) | Edge `get_invoice` → `new_order_invoices` | modal | — |
| Order detail ✔ | Receipt (`customer-open-receipt-btn`) | :267 (268) | nav | — | — | `/customer/newOrderReceipt` | — |
| Order detail ✔ | Check Razorpay status | :482 `handleCheckRazorpayStatus` (162/167) | Edge `check-payment-status` | `newPaymentApiClient` | as above | — | toast |
| Order detail | Return / taste feedback | :490/503 (491/504) | nav | — | — | returns / taste-feedback | — |
| Order detail ✔ | Cancel order → confirm | :517 `setConfirmCancel` → handler :148 `cancelCustomerOrderApi` | `cancelCustomerOrderApi` | `newCustomerOrderService` (388) | Edge `new-customer-orders` `cancel` → RPC `new_customer_cancel_order` (releases stock/slot; creates refund row if paid) | refreshed order | server error text shown |
| Tracking | Retry / Invoice / View details / Report issue | tracking/[id].tsx:153/271/277/281 | nav / modal | — | — | order / `/customer/support` | — |
| Receipt ✔ | Back | newOrderReceipt.tsx:199 | `router.back()` or `replace('/customer/orders')` | — | — | — | — |
| Receipt ✔ | Replay | :210 `handleReplay` | local animation reset | `newReceiptPrintRules` | — | — | — |
| Receipt ✔ | Retry load | :249 `load` | `fetchReceipt` | `newReceiptService` | RPC `new_receipt_get` | — | error panel |
| Receipt ✔ | **Print** | :273 `handlePrint` | `printReceipt` | `newReceiptActions` | none (web iframe `window.print`; native `expo-print`) | — | native: NOT VERIFIED |
| Receipt ✔ | **Download PDF** | :285 `handleDownload` | `buildReceiptPdf` (pdf-lib) + download/share | `newReceiptPdf`, `newReceiptActions` | none | — | native share: NOT VERIFIED |
| Receipt ✔ | **Save to My Orders** | :297 `handleSave` | `saveReceipt` | `newReceiptService` | RPC `new_receipt_save` → UPSERT `new_order_receipts` | notice shown | LIVE-DB has 0 saved receipts |

## 7. Feedback, returns, complaints, support

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Taste feedback ✔ | Submit | taste-feedback.tsx:425 `handleSubmit` (172) | `submitTasteFeedbackApi` | `newTasteFeedbackService.ts:28` | RPC `new_submit_taste_feedback(p_payload)` | history tab | DB validation messages |
| Taste feedback | Tabs, history item, issue chips, stars, comment, photo, review | :241/252/277/289/519/532/563/584/607 | local state; photo `fileInputRef.click` | — | photo path stored in payload (upload helper not traced → NOT VERIFIED) | — | — |
| Returns ✔ | Order chip | returns.tsx:401 `handleSelectOrderChip` | local | — | — | — | — |
| Returns ✔ | Attach photo | :514 `handleAttachPhoto` | upload | `lib/supabaseStorage` | Storage `customer-uploads` (own folder) | — | — |
| Returns ✔ | Submit (`returns-submit-btn`) | :556 `handleSubmit` | `submitCustomerReturnApi` | `newReturnTicketService.ts:79` | Edge `new-customer-returns` `create` | toast with ticket id | duplicate → 409 banner |
| Complaints ✔ | Submit | complaints.tsx:192 `handleSubmit(onSubmit)` (86) | store `submitCustomerComplaint` | `customerSupabaseRepository.createComplaint` (1114) | INSERT `customer_complaints` (trigger `new_complaint_guard`) | — | toast shown optimistically; **insert error not checked (H-01)** |
| Complaints | "Give taste feedback" | :129 | nav | — | — | `/customer/taste-feedback?orderId` | — |
| Support ✔ | Request callback | support.tsx:126 `handleRequestCallback` (42) | `createSupportTicketApi` | `newSupportTicketService.ts:7` | INSERT `new_support_tickets` | toast | — |
| Support | FAQ row / Returns / Complaints | :99/77/84 | local / nav | — | — | — | — |

## 8. Profile, settings, notifications

| Screen | Button | Handler | Function | Service | Supabase operation | Destination | Result |
|---|---|---|---|---|---|---|---|
| Profile | Avatar | profile.tsx:187 | opens photo modal | — | — | modal | — |
| Profile | Menu rows | :217 `router.push(item.route)` | nav | — | — | Orders, Wishlist, Addresses, Returns, Complaints, Support, Settings, Stock notifications, Insights, Taste feedback | — |
| Profile | Upload / adjust / remove photo | :261/286/314 `handleRemovePersonalPhoto` | modal + store avatar action | `lib/supabaseStorage`, repository `updateCustomerProfile` | Storage `customer-uploads`; UPDATE `customer_profiles.avatar_url` | — | failure ignored |
| Profile | Sign out | :240 `setSignOutConfirmOpen` → confirm → `signOut()` | store `signOut` | repository `signOutCustomer` | Auth `signOut` | `/auth/login` | server sign-out errors ignored |
| Settings | Change / remove photo | settings.tsx:121/141 | as profile | — | as above | — | — |
| Settings | Language | :161 | nav | — | — | `/onboarding/language?returnTo=settings` | — |
| Settings | Order / promo alert switches | :178/191 | `useState` only | — | **none (not persisted)** | — | — |
| Settings | Reset | :200 `setConfirmReset` | local reset | — | none | — | — |
| Settings | Sign out | :210 | as profile | — | — | — | — |
| Stock notifications | Product / Unsubscribe | newStockNotifications.tsx:105/134 (70) | nav / `unsubscribeNotifyMe` | `newOutOfStockService` | Edge `notify_me_unsubscribe` → RPC `new_stock_subscribe(false)` | list refresh | — |
| Location permission | Allow / Manual / Skip / Settings | newLocationPermission.tsx:79/85/88/71 | `onAllow`, `goHome`, `openLocationSettings` | `newLocationService` | none | Home (26) | error text `location-permission-error` |

## 9. Broken / missing / dead handlers found

| # | Where | Observation | Evidence |
|---|---|---|---|
| 1 | `app/customer/wishlist.tsx` | Screen has no own handlers; remove/unsave relies on `ProductTile` heart. No dead button. | extraction: 0 handlers |
| 2 | Settings alert switches | Work visually but persist nowhere | `settings.tsx:37-38` |
| 3 | Store `placeCustomerOrder`, `cancelCustomerOrder`, `advanceCustomerOrderStep` | Defined in the store, **no customer screen calls them** (grep: only `cancelCustomerOrderApi` and `submitCustomerComplaint` are used by screens). They contain demo logic (random `PP-C-` ids, fixed 8.5 % tax, `'16 Jun 2026'` dates). | grep over `app/ components/ services/` |
| 4 | Complaint submit | UI success even if DB insert fails (H-01) | `customerSupabaseRepository.createComplaint` has no error check |
| 5 | Cart / wishlist / address writes | Optimistic with errors swallowed (`.catch(() => {})`) — a failed write is invisible until the next hydrate (M-02) | `store/useAppStore.ts:772-933` |
| 6 | Login "invite password setup" | Not traced (not a customer flow) | NOT VERIFIED |
| 7 | Taste feedback photo upload | Handler present, upload path not traced | NOT VERIFIED |

No handler was found that is wired to nothing (an `onPress` with no function), in the customer screens inspected.
