# MA INTI PACHALLU — Multi-role green UI transformation: audit, plan and test report

Branch `claude/peaceful-bardeen-vt0dm8`. Frontend: React Native Expo + TypeScript only. Backend: Supabase only (no schema, RLS, auth, payment or Edge Function change was made).

## 1. Audit findings (Phase 1)

| Area | Finding |
|---|---|
| Stack | Expo SDK 58, expo-router 58, React Native 0.88, react-native-reanimated 4.7.1 (not needed: nav uses RN `Animated`), react-native-svg, expo-linear-gradient, expo-image, zustand. |
| Theme | One token source (`constants/newGlossyTheme.ts`) aliased by `newTheme.ts`, `newGlassSystem.ts`, `theme.ts` (`Burgundy`, `Colors`, `BrandPalette`). The old orange `#FF7900` family lived in those aliases plus ~760 literals in 117 files. |
| Header | `components/common/TopBar.tsx` used by 107 screens (white glass bar). |
| Navigation | Customer / supplier / shop-owner used `BottomTabBar`, manufacturer used `newManufacturerTabBar`; tab bars only showed on tab screens, not on stack screens (cart, orders, ...). Admin has no tab group: admin screens live under `app/manufacturer/` and are gated by `isAdmin` in the Manufacturer "More" list. |
| Logo | `BrandMark` re-typed the logo (jar + Telugu text). Replaced by the exact uploaded asset. |
| Product images | `getProductImageSource(uri)` is the single resolver used by cart, orders, returns, tiles, carousel, gallery. Gallery slide 1 and the Explore carousel drew a CSS jar instead of a photo. |
| Location | No location code existed. Home showed a hard-coded "Banjara Hills" and the store was seeded with fake addresses, cart and wishlist. |
| Not installed | `expo-location` (added, `^58.0.24`). |

## 2. Design system (Phase 2)

New files (all prefixed `new`): `constants/newBrandDesign.ts` (colours, gradients, spacing, radii, shadows, icon sizes, header/nav dimensions), `constants/newBrandAssets.ts`, `components/brand/newBrandLogo.tsx`, `newFlowingGreenHeader.tsx`, `newBrandJarPhoto.tsx`, `newJarShowcaseStrip.tsx`, `newLocationSelector.tsx`, `components/navigation/newFloatingExpandableNavigation.tsx` (pill + PLUS/X button), `newRoleNavigationOverlay.tsx`, `services/newRoleNavigationRules.ts`, `newBrandProductImageRules.ts`, `newLocationRules.ts`, `newLocationService.ts`, `store/newLocationStore.ts`, `app/customer/newLocationPermission.tsx`.

Existing shared components (`Button`, `StatusBadge`, `EmptyState`, `LoadingState`, `SearchBar`, `ConfirmDialog`, `SectionTitle`, `FilterChips`, `Card`) were **re-themed through the tokens** rather than duplicated, so every screen that already used them changed at once. Colours: Deep Green `#075B25`, Brand Green `#087B2E`, Fresh Green `#198C32`, Light Green `#DDF5D0`, Soft Mint `#F1FBEA`, White, Dark Text `#173B22`. Red/amber are kept only for real status (rejected/failed/pending).

## 3. Role rollout (Phases 3-6)

Because every role shares the tokens, `TopBar` and one navigation overlay, all four roles changed together:
- Header: gradient + SVG wave, exact logo on the left (compact, logo-less variant on nested screens that have a back button), notification, cart (customer) and profile.
- Navigation: collapsed PLUS by default; icon-only pill expands in 300 ms, PLUS rotates to X; selecting an item navigates, collapses and keeps the active state. Destinations are each role's existing routes. Admin approvals appears only when `isAdmin`. Hidden on checkout/payment/confirmation, the location permission screen and chat composers; lifted above the cart's pinned checkout bar.
- Customer: six original jar photos used for the six real products (ids below); location flow; demo seeds removed.
- Supplier / Manufacturer / Admin: same header and nav; a strip of the original jar photos on the home screens; manufacturer hub moved to the brand palette.

Jar mapping (real `customer_products` ids): `prod-mango-thokku`, `prod-sweet-mango`, `prod-magaya`, `prod-chicken`, `prod-avakaya`, `prod-gongura`. Other products (`Boneless Chicken`, `Gongura Chicken`, `Green Mango Thokku`, ...) are deliberately **not** given these photos.


## 4. Screen inventory

### Customer (26 screens)

`customer/addresses`, `customer/avakaya-story`, `customer/cart`, `customer/checkout`, `customer/complaints`, `customer/newCustomerAnalytics`, `customer/newLocationPermission`, `customer/newPaymentSuccess`, `customer/newSplashAnimation`, `customer/newStockNotifications`, `customer/order-confirmation`, `customer/orders`, `customer/payment`, `customer/returns`, `customer/settings`, `customer/support`, `customer/taste-feedback`, `customer/taste-results`, `customer/wishlist`, `customer/order/[id]`, `customer/tracking/[id]`, `customer/product/[id]`, `customer/(tabs)/explore`, `customer/(tabs)/index`, `customer/(tabs)/profile`, `customer/(tabs)/taste`

### Supplier (34 screens)

`supplier/analytics`, `supplier/incoming-requests`, `supplier/invoices`, `supplier/newAddIngredient`, `supplier/newDeliveryDetails`, `supplier/newDirectManufacturerChat`, `supplier/newFpoProfile`, `supplier/newGodownDetail`, `supplier/newGodowns`, `supplier/newIncomingRequestDetails`, `supplier/newIncomingRequests`, `supplier/newManageDelivery`, `supplier/newSupplierAuditLogs`, `supplier/newSupplierChatInbox`, `supplier/newSupplierHubDashboard`, `supplier/newSupplierInvoices`, `supplier/newSupplierOrderDetail`, `supplier/newSupplierProfile`, `supplier/newSupplierQuality`, `supplier/newSupplierQuotations`, `supplier/newSupplierSettings`, `supplier/newVerificationStatus`, `supplier/profile`, `supplier/publish-raw-material`, `supplier/quality`, `supplier/quotations`, `supplier/quotation/[id]`, `supplier/quality-certificates/[id]`, `supplier/order/[id]`, `supplier/dispatch/[id]`, `supplier/(tabs)/deliveries`, `supplier/(tabs)/index`, `supplier/(tabs)/more`, `supplier/(tabs)/orders`

### Manufacturer (+ Admin / Super Admin screens) (70 screens)

`manufacturer/admin-approvals`, `manufacturer/complaints`, `manufacturer/demand-forecasting`, `manufacturer/newAdminAnalytics`, `manufacturer/newAdminBusinessReadiness`, `manufacturer/newAdminIngredientCategories`, `manufacturer/newAdminOrderRouting`, `manufacturer/newAdminProductMapping`, `manufacturer/newAdminRecipeReview`, `manufacturer/newAdminSupplierApprovals`, `manufacturer/newBatchDetails`, `manufacturer/newBatchRecipeVerification`, `manufacturer/newCreateOpenRequest`, `manufacturer/newCustomerExploreStock`, `manufacturer/newCustomerOrderDetails`, `manufacturer/newCustomerOrders`, `manufacturer/newDeliveries`, `manufacturer/newDeliveryDetails`, `manufacturer/newIncomingShopRequests`, `manufacturer/newJarPackaging`, `manufacturer/newLeftoverStock`, `manufacturer/newMakeAvailable`, `manufacturer/newManufacturerChatConversation`, `manufacturer/newManufacturerChatInbox`, `manufacturer/newManufacturerReports`, `manufacturer/newMaterialReceiving`, `manufacturer/newMonthlySalesPlanner`, `manufacturer/newMrpPlanner`, `manufacturer/newMyIngredientRequests`, `manufacturer/newOpenRequestDetails`, `manufacturer/newOpenRequests`, `manufacturer/newOpeningStock`, `manufacturer/newOutStockManagement`, `manufacturer/newOutletAnalytics`, `manufacturer/newOutletDispatch`, `manufacturer/newOutletInvoices`, `manufacturer/newOutletOffers`, `manufacturer/newOutletOrders`, `manufacturer/newPickleOutletSales`, `manufacturer/newPreservationManagement`, `manufacturer/newProductCostInputs`, `manufacturer/newProductionManagement`, `manufacturer/newPurchaseOrderDetails`, `manufacturer/newPurchaseOrders`, `manufacturer/newQualityFinishedStock`, `manufacturer/newRawMaterialInventory`, `manufacturer/newRecipeDetails`, `manufacturer/newRecipeForm`, `manufacturer/newRecipeManagement`, `manufacturer/newRecipeTemplateDetails`, `manufacturer/newRecipeTemplates`, `manufacturer/newRegisteredShops`, `manufacturer/newSalesVerification`, `manufacturer/newSupplierHub`, `manufacturer/newSupplierIngredientDetails`, `manufacturer/newVerifiedBatches`, `manufacturer/onboarding-status`, `manufacturer/profile`, `manufacturer/settings`, `manufacturer/taste-approvals`, `manufacturer/taste-complaint-classification`, `manufacturer/taste-submissions`, `manufacturer/tools/cost-simulator`, `manufacturer/tools/notebook-digitization`, `manufacturer/(tabs)/index`, `manufacturer/(tabs)/more`, `manufacturer/(tabs)/newBusinessChat`, `manufacturer/(tabs)/newInventory`, `manufacturer/(tabs)/newManufacturerSections`, `manufacturer/(tabs)/notebook-digitization`

### Shop owner (11 screens)

`shop-owner/newIncomingRequests`, `shop-owner/newMyOrders`, `shop-owner/newMyShop`, `shop-owner/newPurchaseBills`, `shop-owner/newRequestPickles`, `shop-owner/(tabs)/index`, `shop-owner/(tabs)/newIncomingRequests`, `shop-owner/(tabs)/newMyOrders`, `shop-owner/(tabs)/newMyShop`, `shop-owner/(tabs)/newPurchaseBills`, `shop-owner/(tabs)/newRequestPickles`

### Shared (all roles) (4 screens)

`shared/chat-attachment`, `shared/chat`, `shared/conversations`, `shared/notifications`

### Auth (2 screens)

`auth/login`, `auth/register`

### Onboarding (4 screens)

`onboarding/index`, `onboarding/language`, `onboarding/role-select`, `onboarding/splash`

### Root (2 screens)

`index`, `reset-password`

## 5. Testing performed (and its limits)

**Passed**
- `tsc --noEmit`: no new errors (only the known `@types/node`, test-file and `newRazorpayHelpers` noise).
- Unit tests `npx tsx --test services/*.test.ts`: 510 / 511 pass. The one failure is the pre-existing `newTasteMatcher.test.ts`, which imports `bun:test`. New suites: jar mapping (4), role navigation (5), location rules (6), brand colour / WCAG contrast (4). Two older colour suites that asserted the old orange palette were rewritten for the green palette, not deleted.
- Browser (Chromium, web export without Supabase env, because the build container cannot reach Supabase):
  - 145 routes of all roles at 390x844: 0 page errors, 0 horizontal overflow.
  - Customer home / explore / product / cart at 360x800, 375x812, 390x844, 393x873, 412x915, and manufacturer / supplier / admin / shop-owner pages at the same five sizes (40 page loads): no overflow, header and PLUS button present, expanded pill inside the viewport (>= 12 px margin), PLUS 16 px from the bottom, cart lifts it above the checkout bar.
  - Landscape 844x390: header, nav and content render without overflow.
  - PLUS expands to the icon pill and rotates to X; selecting an item collapses it; the admin item is present for admins and absent for a manufacturer.
  - Location (emulated GPS, stubbed reverse-geocoder): permission screen shown once after login; allow -> Home shows "Image Gardens Road, Madhapur, Hyderabad 500081"; browser-denied -> clear error + manual path; geocoder failure -> no fake place; a manually chosen saved address is not replaced by a later GPS refresh and `selectedAddress` (checkout) follows the manual choice.

**Not verified - please test on your side**
- Native iOS / Android: the OS location dialogs, "services off", Open Settings, keyboard avoidance, animation smoothness on a device. Only the web path was run.
- Real reverse-geocoding on web calls the public OpenStreetMap Nominatim endpoint from the browser (sends the device coordinates to it). It was stubbed in tests because the build container cannot reach it. Native uses the OS geocoder.
- Screens against real Supabase data (the container cannot reach Supabase): populated lists, loaded product galleries, orders, chat. The colour-contrast probe only saw default / empty states, so a few text-on-green pairs in populated states may still need a tweak.
- Razorpay checkout end to end (unchanged; not part of this work).
- Checkout "delivery window" and payment-selection screens were re-themed by tokens but not individually click-tested.

## 6. Repository notes
- The seven brand assets (`assets/newbrand/*.webp`, 1.9 MB) are committed as normal git blobs through a scoped `.gitattributes` rule because `lfs.github.com` is blocked in the build session. The 191 existing LFS images were not touched.
- `expo-location` was added with `npm install` (`expo install` needs a blocked host); `app.json` has the plugin, Android coarse/fine permissions and the iOS when-in-use string. No background location.
- Removed seeded demo state from `useAppStore` (cart, wishlist, Banjara Hills addresses, demo orders / returns / complaints / taste feedback / notifications). Live data hydration is unchanged. Settings "Reset prototype demo data" now clears the local customer demo data instead of re-seeding fake orders. Supplier/manufacturer seed constants (`INITIAL_QUOTATIONS`, `INITIAL_SHIPMENTS`, `INITIAL_INVOICES`, ...) were not touched.
- Content-behind-button check: scrolled 141 routes to the bottom at 360x800; 6 screens hid content under the PLUS button and were given 116 px bottom padding; re-check flagged 0.

## 7. Hanging-bulb light switch and global dark mode

**What it is.** `components/brand/newHangingBulbSwitch.tsx` is one component, used everywhere: an Edison bulb hanging on a rope plus a separate pull-cord, top-right. Pull the cord (touch, mouse or drag) or tap it; the cord stretches and springs back, the bulb swings, the filament lights or goes dark, a full-screen veil dissolves (`newThemeTransitionVeil.tsx`) and the whole app switches theme. **Light mode = bulb OFF** (clear glass, visible filament, no halo or rays); **dark mode = bulb ON** (warm golden glow inside the glass, a soft halo, and a warm light wash on the nearby header surface, `header-light-reflection`). One pull switches light to dark and lights the bulb; the next pull switches back and the bulb goes dark. The bulb state is derived from the stored theme, so it always matches (`aria-checked` = bulb on = dark). Gesture: `react-native-gesture-handler` (`usePanGesture` + `GestureDetector`); motion: React Native `Animated` (native driver on iOS/Android). Keyboard (Enter/Space) and screen-reader `activate` are supported.

**Placement.** Inside `NewFlowingGreenHeader` (all roles, all `TopBar` screens) at the same offsets; the header reserves room so it never overlaps the logo, title, bell, cart or profile (checked at 360x800, 375x812, 390x844, 393x873, 412x915). Sign-in, registration, onboarding and password-reset screens have no header, so `newPreLoginBulbOverlay.tsx` hangs the same bulb in the same spot. Full-screen flows (splash, payment success, chat conversations) intentionally have no bulb.

**How the global theme works (and its limits).** The screens were written against static light-palette styles, so instead of editing ~200 files the app routes `react-native`, `@expo/vector-icons`, `expo-linear-gradient`, `expo-image` and `react-native-safe-area-context` through thin wrappers in `/theme`. In light mode they render the original component untouched. In dark mode they remap colours at render time (`services/newThemeColorMapping.ts`): white surfaces -> charcoal green `#12231A`, mint / light-green -> near-black forest, dark text and icons -> soft mint `#EAF7E4`, light borders -> `#26402F`, brand green buttons / badges / hero cards unchanged, white text unchanged. Dark dark-text-on-light-fill pairs stay dark. Only components whose mode changed re-render; nothing is remounted (typed text, route and navigator state survive a switch).
- Expo's web transformer rewrites named `react-native` imports before Metro can redirect them, so every app file now imports from `@/theme/newThemedReactNative` (207 files, mechanical). `services/newThemeImportGuard.test.ts` fails if a direct `react-native` import is added.
- New screens/components get dark mode automatically if they use the normal imports. Colours that never pass through a component (navigator `contentStyle`, SVG illustrations, `react-native-svg` fills, drawn jars) are not remapped; navigators use `useThemedColor`.
- Persistence: `store/newThemeStore.ts` (zustand + AsyncStorage, key `picklepro-theme-mode-v1`; localStorage on web). The web page background, `color-scheme` and `theme-color` follow the mode.

**Tested.** 11 unit tests for the colour mapping (incl. AA contrast of real text/background pairs in dark mode) + import guard; Chromium: mouse drag, tap, keyboard Enter, reload persistence, no remount, nav persistence; 141 routes x 2 modes at 360x800 (282 loads): 0 JS errors, 0 overflow; dark-mode contrast audit of 145 routes: 0 non-header low-contrast text; iOS and Android bundles compile. **Not tested:** on-device gesture feel and 60 fps on a phone (only web was run), the real OS status bar, and populated Supabase-driven screens in dark mode.

## 8. Explore: 56 hanging glass jars (additional requirements)

**Jars.** `components/explore/HangingPickleJar.tsx` renders every one of the 56 varieties with the same physically shaded jar system: golden hook and ring on the rope, knurled brass cap, glass neck, thick-walled glass body (back wall, oil and pickle fill in the product's own colours, air gap, meniscus, bubbles), cylindrical edge shading, curved specular streaks, thick glass base, and a cast shadow for depth. The arrangement of pickle pieces behind the glass is deterministic per product id (`services/newJarChunkLayout.ts`, tested: 56 distinct arrangements).
- The six photographed products (Mango Thokku, Sweet Mango, Magaya, Chicken, Andhra Avakaya, Gongura) show their **real printed label and real pickle contents**, cropped from the uploaded photographs (`assets/newbrand/labels/*`), instead of a flat square photo.
- The other 50 get a MA INTI PACHALLU label built from the **exact brand logo asset**, "Home Style Pickles", the product's real name, size and spice level. Nothing is invented; every label field comes from the `customer_products` record.
- Jars are wrapped in `NewNoTheme` so glass, labels and pickles keep their real colours in dark mode.

**Carousel and focus.** The existing hanging rope, swipe, arrows and keyboard stepping are unchanged. Selecting a jar now eases a focus amount (`computeJarLayout({focusAmount})`): the selected jar scales up and lifts, the rest scale down, dim and recede.

**Panel.** Name, rating, spice, real price, weight and availability, plus **Add to Cart**, **Buy Now** (adds the item and opens `/customer/checkout`) and **View Details**. They use the same `addToCart` store action and default size/price as the product screen; when the product is out of stock they are disabled and Notify Me is shown, and the store still refuses the add.

**Honest limits.** This is layered perspective 3D (View/LinearGradient layers, the carousel's `perspective` + `rotateY` + pendulum swing), not a WebGL mesh; a true mesh would need `expo-gl`/three.js, which is not installed and could not be tested on a device here. Only web (Chromium) was exercised; real-device frame rate was not measured. All 56 jars exist in the live table, but the container cannot reach Supabase, so the browser tests ran against the app's offline catalogue (same 56 names); the live-data path is the unchanged `customer_products` sync.

