# Shop Owner: Technical Documentation

## RPCs (all SECURITY DEFINER, `anon` denied, caller checked inside)
| Function | Caller | Purpose |
|---|---|---|
| `new_shop_save_profile(...)` | any signed-in user | create/update shop; validates PIN, phone, e-mail, type; unique shop number and mobile; grants `shop_owner` on first save; returns `{ok, created, shopOwnerCode}` |
| `new_mfg_outlet_list_stock(finished_stock, jars, price, notes, packet_options)` | approved manufacturer | move eligible jars into a kg listing |
| `new_shop_browse_listings()` | shop owner | active, unexpired, ELIGIBLE listings with price, batch, expiry, packet options |
| `new_shop_submit_request(items, address, notes, idempotency_key)` | shop owner | one manufacturer per request, per-listing total checked against remaining kg, advisory lock, idempotent |
| `new_shop_cancel_request(id, reason)` | shop owner | until PREPARING; releases reservation if approved |
| `new_shop_respond_revision(id, accept, note)` | shop owner | accept suggested quantities (back to Pending) or decline (cancel) |
| `new_mfg_shop_request_review(id, decision, reason, adjustments)` | manufacturer | ACCEPT, REVISE, APPROVE (reserves), REJECT, CANCEL |
| `new_mfg_shop_request_advance(id, to, payload)` | manufacturer | PREPARING, DISPATCHED (courier required, partial quantities allowed) |
| `new_shop_confirm_receipt(id, items, note)` | shop owner | only after DISPATCHED; creates shop stock and ledger; shortage needs note |
| `new_shop_record_stock_movement(inventory, SOLD/WRITTEN_OFF, packets, note)` | shop owner | adjusts shop stock; write-off needs reason |
| `new_shop_home_overview()` | shop owner | dashboard counts from live rows |

## Frontend structure
- Service layer: `services/newMfgRedesignService.ts` (shop section) maps every RPC/table.
- Pure rules: `services/newShopOwnerRules.ts` (validation, calculator, statuses), `services/newAuthorizedRolesRules.ts` (role resolution).
- UI: `components/shopowner/newShopUi.tsx` (realtime hook, status badge, progress strip, request card), reuses `newMfgUi` design system.
- Guard: `useProtectedRoleGuard('shop_owner')` in `app/shop-owner/_layout.tsx`.

## Run in VS Code
```
npm install
cp .env.example .env     # then fill EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npm run dev              # web on http://localhost:3000
```
Use only the public anon/publishable key in `.env`. Never put a service-role key or any payment secret in the app.
