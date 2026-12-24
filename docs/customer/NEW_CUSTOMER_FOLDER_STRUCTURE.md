# NEW_CUSTOMER_FOLDER_STRUCTURE — Customer Role Technical Audit (Section 2)

Evidence: **CODE** (directory listings and file reads on 2026-12-24). Only files that exist are listed. Line counts are from `wc -l`. "Connected service" means the Supabase object or `services/*` file the file talks to.

The repo has no `hooks/` or `contexts/` folder. Shared state is a single Zustand store (`store/useAppStore.ts`); React-hook-form is used inside screens for forms; navigation is expo-router file-based routing.

## 1. Screens — `app/customer/**`

| File Path | Purpose | Connected Service | Connected Screen |
|---|---|---|---|
| `app/customer/_layout.tsx` (46) | Stack navigator for all customer screens; runs the auth/role guard `useProtectedRoleGuard('customer')`; mounts `NewRoleNavigationOverlay` | `services/newAuthSecurityGuard.ts`, `services/newAuthSessionHelper.ts` | Wraps every `/customer/*` screen |
| `app/customer/(tabs)/_layout.tsx` (20) | Hidden-tab-bar `Tabs` with 4 tabs (Home, Explore, Taste, Profile) | `react-i18next` | The 4 tab screens |
| `app/customer/(tabs)/index.tsx` (767) | **Home** dashboard: location chip, search, featured products, combo offers, taste CTA, story | `store/useAppStore`, `store/newLocationStore`, `data/mock/comboOffers` (hard-coded), `data/mock/images` | → Explore, Taste, Profile, Product, Story, Location |
| `app/customer/(tabs)/explore.tsx` (998) | **Explore**: 3D hanging-jar carousel, search, add to cart / buy now / notify me | `services/newOutOfStockService`, `services/exploreCarouselEngine`, `services/newSizeStockRules` | → Product, Checkout, Login |
| `app/customer/(tabs)/taste.tsx` (422) | **Taste Matcher** quiz | `services/tasteMatcher`, store `saveTasteProfile` → `customerSupabaseRepository.saveTasteProfile` | → Taste Results |
| `app/customer/(tabs)/profile.tsx` (524) | **Profile** hub, avatar upload, menu, sign-out | `components/common/newUserProfileAvatar`, `services/newProfileAvatarRules`, `lib/supabaseStorage` | → Orders, Wishlist, Addresses, Settings, Support, etc. |
| `app/customer/product/[id].tsx` (961) | **Product detail**: sizes, quantity, add/buy/notify, sections | `services/newOutOfStockService`, `services/newSizeStockRules`, `services/productionBatchEngine` | → Checkout, Login |
| `app/customer/taste-results.tsx` (513) | Ranked recommendations from the quiz | `customerSupabaseRepository.fetchTasteMatcherProducts`, `services/tasteMatcher` | → Checkout, Taste |
| `app/customer/wishlist.tsx` (88) | Saved products | store `wishlist`; `components/cards/ProductTile` | → Explore |
| `app/customer/cart.tsx` (684) | Cart, quantities, promo code | store (`updateCartQty`, `removeFromCart`, `applyPromoCode`), `services/newCartPriceSync`, `services/newCartStepperRules`, `data/mock/comboOffers` | → Checkout, Explore |
| `app/customer/checkout.tsx` (435) | Address summary + delivery-slot choice | store `selectedAddress`; fixed `morning`/`evening` windows (passed to payment as `?slot=`; server books `new_delivery_slots` in `new_place_order`) | → Addresses, Payment, Cart |
| `app/customer/addresses.tsx` (363) | Address book add/edit/delete/default | store → `customerSupabaseRepository.syncAddresses` → `customer_addresses` | → Checkout (back) |
| `app/customer/payment.tsx` (879) | Payment method choice, Razorpay checkout, COD placement, verify/retry | `services/newPaymentApiClient`, `services/newRazorpayCheckoutContract`, `services/newRazorpayMobileSdk(.native)`, `services/newCustomerOrderService` | → Payment Success / Order |
| `app/customer/newPaymentSuccess.tsx` (421) | Post-payment confirmation overlay | `components/customer/newReceiptPrinter` | → Order detail, Orders, Explore |
| `app/customer/order-confirmation.tsx` (170) | Legacy confirmation screen | store | → Order detail, Orders, Home |
| `app/customer/orders.tsx` (497) | **Order history** with Realtime refresh | `services/newCustomerOrderService`, `services/newReturnTicketService`, `services/newReceiptService` | → Order detail, Tracking, Receipt, Returns |
| `app/customer/order/[id].tsx` (689) | **Order detail**, cancel, invoice, receipt, payment-status check, Realtime | `services/newCustomerOrderService`, `services/newPaymentApiClient`, `components/orders/newOrderInvoiceModal` | → Receipt, Tracking, Returns |
| `app/customer/tracking/[id].tsx` (424) | Delivery tracking timeline with Realtime | `services/newDeliveryTrackingRules`, `services/newDeliveryRealtime` | → Order detail, Support |
| `app/customer/newOrderReceipt.tsx` (392) | Animated thermal-printer receipt viewer; Print / PDF / Save | `services/newReceiptService` (RPC `new_receipt_get/save`), `services/newReceiptPrintRules`, `services/newReceiptPdf`, `services/newReceiptActions`, `components/customer/newThermalPrinter` | ← Orders, Order detail |
| `app/customer/returns.tsx` (880) | Return / replacement request with photo | `services/newReturnTicketService` → Edge Function `new-customer-returns`; Storage `customer-uploads` | ← Orders, Support |
| `app/customer/taste-feedback.tsx` (951) | Taste feedback form + history | `services/newTasteFeedbackService` → RPC `new_submit_taste_feedback` | ← Complaints |
| `app/customer/complaints.tsx` (306) | Quality complaint form | store `submitCustomerComplaint` → `customerSupabaseRepository.createComplaint` | → Taste Feedback |
| `app/customer/support.tsx` (196) | FAQ + callback request | `services/newSupportTicketService` → `new_support_tickets` | → Returns, Complaints |
| `app/customer/settings.tsx` (325) | Photo, language, alert toggles, reset, sign-out | store, `lib/i18n` | → Language |
| `app/customer/newStockNotifications.tsx` (202) | Restock subscriptions list | `services/newOutOfStockService` → Edge Function `new-stock-availability` | → Product |
| `app/customer/newLocationPermission.tsx` (122) | Location permission screen | `services/newLocationService`, `store/newLocationStore` | → Home |
| `app/customer/newCustomerAnalytics.tsx` (20) | Analytics wrapper | `services/newAnalyticsService` → RPC `new_customer_analytics` | Home area |
| `app/customer/newSplashAnimation.tsx` (710) | Post-login splash | `services/newSplashTimeline`, `services/newAuthSessionHelper` | → Home |
| `app/customer/avakaya-story.tsx` (65) | Static story page | `data/mock/images` | ← Home |

## 2. Authentication and onboarding (shared with all roles)

| File Path | Purpose | Connected Service | Connected Screen |
|---|---|---|---|
| `app/_layout.tsx` (221) | Root: i18n, Supabase `onAuthStateChange` (line 85), password-recovery redirect to `/reset-password` (line 93), toast | `lib/supabase.ts` | Everything |
| `app/index.tsx` (108) | Entry redirect (restores last dashboard or intro) | `services/newAuthSessionHelper`, `services/newSplashTimeline` | → Intro / Login / Dashboard |
| `app/newBrandIntro.tsx` (187) | Brand intro animation | `services/newBrandIntroTimeline` | → Onboarding / Login |
| `app/onboarding/{splash,index,language,role-select}.tsx` | First-run flow and language | `lib/i18n`, `constants/i18n` | → Login |
| `app/auth/login.tsx` (1577) | Email/password login, forgot password, invite setup | `data/repositories/customerSupabaseRepository.signInCustomer / resetPasswordForEmail`, `services/authRoleRouting` | → role dashboard |
| `app/auth/register.tsx` (1817) | Registration; customer, supplier, manufacturer branches (only customer is in scope) | `customerSupabaseRepository.signUpCustomer` | → Customer tabs or Login |
| `app/reset-password.tsx` (704) | Set new password from recovery link | `supabase.auth.updateUser` (line 268), `signOut({scope:'local'})` (line 286) | → Login |

## 3. Components used by the Customer role

| Folder | Files | Used for |
|---|---|---|
| `components/customer/` | `newReceiptPaper.tsx`, `newReceiptPrinter.tsx`, `newThermalPrinter.tsx` | Receipt visuals |
| `components/explore/` | `HangingRopeCarousel.tsx`, `HangingPickleJar.tsx` | Explore 3D jars |
| `components/cards/` | `ProductTile.tsx`, `ComboOfferTile.tsx` | Product / combo cards (wishlist heart) |
| `components/orders/` | `newOrderInvoiceModal.tsx` | Invoice modal |
| `components/common/` | `TopBar`, `SearchBar`, `Button`, `EmptyState`, `StatusBadge`, `FilterChips`, `ConfirmDialog`, `TabBar`, `newCustomerThemeCanvas`, `newPhotoAdjusterModal`, `newUserProfileAvatar`, `newSignOutConfirmation`, `newProductImageGallery`, … | Shared UI |
| `components/navigation/newRoleNavigationOverlay.tsx` | floating role navigation (hidden on the receipt screen by `services/newRoleNavigationRules.ts`) | Navigation |
| `components/brand/newLocationSelector.tsx` | Location chip/sheet | Home |
| `components/auth/RoleSelectionCarousel.tsx` | Role picker | Onboarding |

All source imports React Native through `@/theme/newThemedReactNative` (enforced by `services/newThemeImportGuard.test.ts`).

## 4. State, data access, backend client

| File | Role |
|---|---|
| `store/useAppStore.ts` (1825) | Zustand store (persisted key `picklepro-demo-storage-v1`): session flags, `customerUser`, cart, wishlist, addresses, orders, returns, complaints, catalog sync. |
| `store/newLocationStore.ts`, `store/newThemeStore.ts` | Location and theme state |
| `data/repositories/customerSupabaseRepository.ts` (1202) | The customer table/auth access layer (auth, profile, cart, wishlist, addresses, taste profile, hydrate, complaint/return legacy writers) |
| `lib/supabase.ts` (100) | Supabase client (`persistSession`, `autoRefreshToken`, AsyncStorage) |
| `lib/supabaseStorage.ts` | Storage upload helper (`customer-uploads`) |
| `lib/i18n.ts`, `constants/i18n.ts` | Translations |
| `services/newSupabaseEdgeClient.ts`, `services/newPaymentApiClient.ts` | Edge Function invocation (`supabase.functions.invoke`, JWT forwarded) |
| `data/mock/*` | Mock images and combo data — see findings M-03 and O-04 |

## 5. Backend folder (`supabase/`)

| Path | Purpose |
|---|---|
| `supabase/functions/new-customer-orders/index.ts` (631) | Orders Edge Function (place COD, my_orders, get_order, cancel, invoice, notifications_inbox, notification_read, manufacturer/admin actions) |
| `supabase/functions/create-payment-order`, `verify-payment`, `check-payment-status` | Razorpay (Test Mode) order creation, signature verification, reconciliation |
| `supabase/functions/new-razorpay-webhook` | Deployed webhook (`verify_jwt=false`, HMAC-verified in code) — kept |
| `supabase/functions/new-stock-availability` | Public availability, Notify-Me subscribe/unsubscribe |
| `supabase/functions/new-customer-returns` | Return create / list / review |
| `supabase/functions/_shared/*` | `newEdgeCommon`, `newRazorpay`, `newOrderLoad`, `newCustomerOrderMapper`, `newCustomerOrderRules` |
| `supabase/new_customer_01..09*.sql`, `new_receipt_01_customer_receipts.sql`, `new_mfg14_*.sql` | Migrations (customer schema, RLS, RPCs) |
| `supabase/tests/*` | SQL / Node / Playwright test scripts (see `NEW_CUSTOMER_TESTING_AUDIT.md`) |
| `supabase/NEW_CUSTOMER_MODULE_REPORT.md` and related | Earlier reports (DOCUMENTED evidence) |
