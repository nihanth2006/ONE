# NEW_CUSTOMER_ROUTE_MAPPING — Customer Role Technical Audit (Section 3)

Evidence: **CODE** — route files, `router.push/replace/<Redirect>` calls extracted by script from every file under `app/customer/**`, `app/auth/**`, `app/onboarding/**`, `app/index.tsx`, `app/_layout.tsx`, `app/reset-password.tsx`, plus a repo-wide search for inbound references to each route (2026-12-24).

## 1. Counts

| Item | Count |
|---|---|
| Files under `app/customer/` | 29 |
| …of which layouts | 2 (`_layout.tsx`, `(tabs)/_layout.tsx`) |
| Customer screens (routes) | **27** |
| Tab screens | 4 (`index`, `explore`, `taste`, `profile`) — tab bar is hidden (`tabBar={() => null}`); navigation is via the floating overlay and in-screen buttons |
| Dynamic routes | 3 (`product/[id]`, `order/[id]`, `tracking/[id]`) |
| Shared/auth routes the customer passes through | `/` , `/newBrandIntro`, `/onboarding/{splash,index,language,role-select}`, `/auth/login`, `/auth/register`, `/reset-password` |

## 2. Authentication model that applies to all customer routes

* `app/customer/_layout.tsx` calls `useProtectedRoleGuard('customer')` (`services/newAuthSecurityGuard.ts`).
* If the store is hydrated and there is no authenticated session, `shouldRedirectUnauthenticatedToLogin` → `router.replace('/auth/login')`.
* `resolveSectionAccess({section:'customer'})` (`services/newVerificationStatusRules.ts:224`) returns `{allowed:true}` for **any** authenticated user. A signed-in supplier or manufacturer is not redirected away from `/customer/*`. Data access is still restricted by RLS, so this is a UI-level observation (finding O-05), not a data leak.
* Public (no sign-in) customer-side browsing: Explore/Product read `customer_products`, `categories`, `product_images` with the `anon` role (RLS `products_anon_read`, `categories_public_read`, `product_images_public_read`). Add-to-cart / Buy Now / Notify Me for a guest redirect to `/auth/login` (CODE `explore.tsx:286`, `product/[id].tsx:419`). Note: `getProtectedRoleForPathname` (`services/newAuthSessionRules.ts:44`) treats every `/customer/*` path except `/customer/newSplashAnimation` as protected, so once the store has hydrated the customer layout redirects an unauthenticated user to `/auth/login` even from Explore. The Explore/Product anon-read policies therefore matter for the web build's first paint and for the Edge Function `new-stock-availability` public action, not for a signed-out browsing mode. A live signed-out run was NOT VERIFIED (finding O-03).

## 3. Route table

"Role restriction": the UI guard allows every authenticated role; "Customer data" is protected by RLS regardless.

| # | Path | File | Screen | Purpose | How reached | Next screens | Auth required | Dynamic / nested |
|---|---|---|---|---|---|---|---|---|
| 1 | `/customer/newSplashAnimation` | `app/customer/newSplashAnimation.tsx` | Splash | Post-login brand animation | redirect target from `services/newAuthSessionRules.ts` after login | `router.replace(restoredDashboard ?? targetRoute)` (line 74) → Home | Yes | – |
| 2 | `/customer/(tabs)` → `/customer/(tabs)/index` | `app/customer/(tabs)/index.tsx` | **Home** | Dashboard | login, registration (`register.tsx:165,184`), `newLocationPermission` | Profile, Explore, Taste, Product, Story, Location | Yes | tab |
| 3 | `/customer/(tabs)/explore` | `…/explore.tsx` | **Explore** | Browse/buy jars | Home, Cart empty-state, Payment success, Order empty-state | Product, Checkout, `/auth/login` | Yes (guard) | tab |
| 4 | `/customer/(tabs)/taste` | `…/taste.tsx` | **Taste Matcher** | Quiz | Home CTA | `/customer/taste-results` | Yes | tab |
| 5 | `/customer/(tabs)/profile` | `…/profile.tsx` | **Profile** | Hub | Home avatar | Orders, Wishlist, Addresses, Returns, Complaints, Support, Settings, Stock Notifications, Analytics (menu `item.route`) | Yes | tab |
| 6 | `/customer/product/[id]` | `app/customer/product/[id].tsx` | **Product detail** | Details, sizes, buy | Explore, ProductTile, Taste results, Stock notifications | Checkout, Login | Yes | **dynamic `id`** |
| 7 | `/customer/taste-results` | `taste-results.tsx` | Taste results | Ranked products | Taste (`router.push` line 170) | Checkout, Taste | Yes | – |
| 8 | `/customer/wishlist` | `wishlist.tsx` | Wishlist | Saved items | Profile menu, TopBar | Explore, Product | Yes | – |
| 9 | `/customer/cart` | `cart.tsx` | Cart | Edit cart, promo | TopBar, Checkout back | Checkout (line 399), Explore | Yes | – |
| 10 | `/customer/checkout` | `checkout.tsx` | Checkout | Address + slot | Cart, Explore Buy Now, Product Buy Now, Taste results | Payment (line 115), Addresses (217), Cart (162) | Yes | – |
| 11 | `/customer/addresses` | `addresses.tsx` | Addresses | Address book | Checkout, Profile, location sheet, TopBar | (stays) | Yes | – |
| 12 | `/customer/payment` | `payment.tsx` | Payment | Razorpay / COD | Checkout (`?slot=`) | `newPaymentSuccess`/`order/[id]` via `router.replace` (lines 189, 562) | Yes | query `slot` |
| 13 | `/customer/newPaymentSuccess` | `newPaymentSuccess.tsx` | Payment success | Receipt overlay for **online (Razorpay)** payments | `payment.tsx:189` (`router.replace`) | Order (105), Orders (108), Explore (112) | Yes | query `orderId` |
| 14 | `/customer/order-confirmation` | `order-confirmation.tsx` | Order confirmation | **Cash on Delivery** success page | `payment.tsx:562` (`router.replace`, params `orderId`, `total`) | Order (87), Orders (93), Home (37) | Yes | query |
| 15 | `/customer/orders` | `orders.tsx` | **Order history** | List + Realtime | Profile, TopBar, receipt back | Order (260), Tracking (409), Receipt (346), Returns (387), Taste feedback | Yes | – |
| 16 | `/customer/order/[id]` | `order/[id].tsx` | **Order detail** | Detail, invoice, cancel | Orders, Receipt, Payment success | Receipt (268), Returns/Taste feedback (491, 504) | Yes | **dynamic `id`** |
| 17 | `/customer/tracking/[id]` | `tracking/[id].tsx` | **Tracking** | Timeline | Orders | Order (277), Support (281) | Yes | **dynamic `id`** |
| 18 | `/customer/newOrderReceipt` | `newOrderReceipt.tsx` | **Receipt** | Printer animation | Orders (346), Order detail (268) | Order (160), Orders back (199) | Yes | query `orderId`; not declared as a `Stack.Screen` in `_layout.tsx` (works through expo-router auto-registration; default transition) |
| 19 | `/customer/returns` | `returns.tsx` | Returns & refunds | Return request | Orders, Order detail, Support, Profile | – | Yes | query (orderId) |
| 20 | `/customer/taste-feedback` | `taste-feedback.tsx` | Taste feedback | Feedback + history | Orders, Order detail, Complaints, Profile | – | Yes | query `orderId` |
| 21 | `/customer/complaints` | `complaints.tsx` | Complaints | Complaint form | Support, Profile | Taste feedback (129) | Yes | – |
| 22 | `/customer/support` | `support.tsx` | Support | FAQ + callback | Tracking, Profile, TopBar | Returns (77), Complaints (84) | Yes | – |
| 23 | `/customer/settings` | `settings.tsx` | Settings | Photo, language, alerts | Profile, TopBar, language screen | `/onboarding/language?returnTo=settings` (161) | Yes | – |
| 24 | `/customer/newStockNotifications` | `newStockNotifications.tsx` | Restock alerts | Subscriptions | Profile menu only | Product (105), Explore (97) | Yes | – |
| 25 | `/customer/newLocationPermission` | `newLocationPermission.tsx` | Location | Permission | Home location chip | Home (`router.replace`, line 26) | Yes | – |
| 26 | `/customer/newCustomerAnalytics` | `newCustomerAnalytics.tsx` | My Insights | Own-order analytics | Profile menu | – | Yes | – |
| 27 | `/customer/avakaya-story` | `avakaya-story.tsx` | Story | Static brand page | Home (385) | – | Yes | – |

## 4. Entry flow (shared routes)

| Step | Route | File | Behaviour (CODE) |
|---|---|---|---|
| 1 | `/` | `app/index.tsx` | `<Redirect>` to `restoredDashboard` (existing session) or `targetRoute` (intro/login) using `newAuthSessionHelper` |
| 2 | `/newBrandIntro` | `app/newBrandIntro.tsx` | Animated intro; `router.replace(restored ?? targetRoute)` (line 109) |
| 3 | `/onboarding/splash` → `/onboarding` → `/onboarding/language` → `/auth/login` | `app/onboarding/*` | First-run steps; language saved via `lib/i18n` |
| 4 | `/onboarding/role-select` | `role-select.tsx` | Role picker, pushes to login/register with the role |
| 5 | `/auth/login` | `login.tsx` | Sign-in; `navigateToRoleWorkspace` / `router.replace(targetRoute)` (lines 170, 210) |
| 6 | `/auth/register` | `register.tsx` | Customer form → `completeCustomer`; success `router.replace('/customer/(tabs)')` (165, 184) or back to login when e-mail confirmation is required |
| 7 | `/reset-password` | `reset-password.tsx` | Reached from `app/_layout.tsx:93` on the `PASSWORD_RECOVERY` auth event; success `router.replace('/auth/login?reset=success')` (line 289) |

## 5. Route observations

* **27 customer routes; all 27 are reachable from at least one in-app link** (verified by inbound-reference search). Weakest links: `newCustomerAnalytics` and `newStockNotifications` are reachable only from the Profile menu; `avakaya-story` only from Home.
* Two different success screens exist by design: Razorpay → `newPaymentSuccess` (`payment.tsx:189`), Cash on Delivery → `order-confirmation` (`payment.tsx:562`). The user sees different post-order experiences per payment method.
* `newOrderReceipt` is missing from the explicit `Stack.Screen` list in `app/customer/_layout.tsx` (Observation O-02).
* Android hardware Back is handled uniformly by `useProtectedRoleGuard` (`resolveRoleBackAction`), never signs the user out and never returns to login (CODE `newAuthSecurityGuard.ts`; unit-tested logic only).
