# Shop Owner Role: Implementation Report

Shop Owner is a role inside the existing PicklePro app: same Expo frontend, same Supabase project, same auth. No new backend, no duplicate login.

## 1. What was found first
Shop Owner support already partly existed (migration `new_mfg11_03`): profile, outlet listings, requests, ledgers, manufacturer review RPCs. It was reused and extended. The extra tables proposed in the brief (`shop_owner_stock_requests`, `manufacturer_outlet_stock_listings`, ...) were **not** created because equivalents already exist; duplicates would split the stock truth.

Gaps closed: no route guard on `/shop-owner`; no Shop Owner registration; role resolver ignored `shop_owner`; one-step statuses; no receiving workflow; no shop stock; no idempotency.

## 2. Migrations applied to the live project
| Migration | Purpose |
|---|---|
| `new_shop_01_shop_owner_role` | profile ids (unique Shop Owner ID, shop number, mobile), statuses, request/item columns, `new_shop_request_events`, `new_shop_inventory` + `new_shop_inventory_ledger`, all RPCs, RLS, realtime |
| `new_shop_02_event_clock` | history timestamps keep order inside one transaction |
| `new_shop_03_request_manufacturer_name` | manufacturer name on each request (trigger fills it) |

Files: `supabase/new_shop_01_*.sql`, `new_shop_02_*.sql`, `new_shop_03_*.sql`.

## 3. Tables used
Reused: `new_shop_owner_profiles`, `new_outlet_stock_listings`, `new_outlet_stock_ledger` (append-only), `new_shop_requests`, `new_shop_request_items`, `platform_user_roles`, `notifications`, `new_finished_batch_stock`.
New: `new_shop_request_events` (append-only history), `new_shop_inventory`, `new_shop_inventory_ledger` (append-only).
RLS: each table has one read policy (owner / manufacturer party / admin). `authenticated` has no insert/update/delete; every write goes through a SECURITY DEFINER RPC that checks the caller. `anon` has no access.

## 4. Status model
Pending (SUBMITTED) -> Accepted -> Revision requested -> Approved (stock reserved) -> Preparing -> Dispatched -> **Fulfilled (only when the shop owner confirms receipt)**; plus Rejected, Cancelled.
Stock rules: submitting deducts nothing; approval reserves (ALLOCATED ledger row); reject / cancel / partial dispatch release (RELEASED rows); receipt writes shop stock + ledger. Dispatched and received quantities are stored separately; a shortage needs a note and notifies the manufacturer.

## 5. Routes
Shop Owner (`app/shop-owner/`): `(tabs)/index` Home, `newShopMarketplace`, `newShopMyRequests`, `newShopStock`, `newShopMore`, `newMyShop` (profile + details), `newShopPickleDetails` (calculator + request), `newShopRequestDetails`, `newShopReceiveStock`, `newShopDeliveryHistory`, `newShopNotifications`, `newShopSettings`, `newShopHelp`. Old links (`newIncomingRequests`, `newMyOrders`, `newPurchaseBills`, `newRequestPickles`) now point at the new screens.
Registration: `/auth/register?role=shop_owner` (also a link on the role screen). The 3 existing carousel cards are unchanged.
Manufacturer: More > Business Management > **Pickle Outlet Sales** (`newShopRequests`) with Accept, Request revision, Approve and reserve, Reject, Start preparing, Dispatch (full or partial), Cancel; `newShopOutletStock` lets the manufacturer choose which packet sizes shops may request.

## 6. Security
- `useProtectedRoleGuard('shop_owner')` on the section layout; `resolveSectionAccess` sends other roles home. Shop owners are redirected out of manufacturer, supplier and admin routes.
- Client role resolution moved to a pure, tested file `services/newAuthorizedRolesRules.ts` and now understands `shop_owner` (bug found during browser check: without it a real shop owner resolved to Customer and was redirected away).
- The app never chooses a role: it is granted by `new_shop_save_profile` on the server. No service-role key or payment secret is in frontend code.

## 7. Files created or changed
New: 11 screens under `app/shop-owner`, `components/shopowner/newShopUi.tsx`, `components/shopowner/newShopOwnerRegistration.tsx`, `services/newShopOwnerRules.ts`, `services/newAuthorizedRolesRules.ts` (+ two test files), 3 migrations, 2 SQL test files.
Changed: `register.tsx`, `_layout` files, nav rules and overlay (live badge), guard/session rules, `newMfgRedesignService.ts`, `customerSupabaseRepository.ts` (role resolver extracted), manufacturer `newShopRequests`, `newShopOutletStock`, `more.tsx`.

## 8. Remaining limitations (honest)
- One pickle/listing per request in the app UI (the database supports several lines).
- Realtime subscriptions are wired but delivery to a live second device was **not** tested.
- No real Supabase Auth sign-up/sign-in was run (it would create permanent accounts); registration was tested at database level and form validation in the browser only.
- Manufacturer sees the shop's name/number/phone/address on each request; the shop owner's email is not shown.
- No payment is taken for outlet orders in this version.
- Supabase Auth "leaked password protection" is off project-wide (pre-existing advisor warning).
