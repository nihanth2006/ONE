# NEW_CUSTOMER_BUGS_AND_FINDINGS — Customer Role Technical Audit (Section 12)

**No fix was implemented.** Each item gives evidence, cause, impact and a recommended solution. Severity scale: **Critical** (data breach/money loss/total failure) · **High** (a core customer outcome can fail silently or is unproven) · **Medium** (degrades reliability/security posture) · **Low** (hygiene, dead code, least-privilege) · **Observation** (context, decisions, not defects).

| Severity | Count |
|---|---|
| Critical | **0** |
| High | **2** |
| Medium | **7** |
| Low | **9** |
| Observation | **12** |
| **Total** | **30** |

"0 Critical" means none was found by reading code, policies, grants, function sources and advisors. It is not a penetration-test result, and the unverified areas listed in `NEW_CUSTOMER_AUTH_SECURITY_AUDIT.md` §9 remain open.

---

## High

### H-01 — Complaint submission shows success even when the database rejects it
* **Evidence (CODE):** `complaints.tsx:86` → store `submitCustomerComplaint` (`store/useAppStore.ts:1209-1222`) sets local state and toast "Complaint … recorded for review", then calls `customerSupabaseRepository.createComplaint(entry).catch(() => {})`. `createComplaint` (`customerSupabaseRepository.ts:1114-1128`) awaits `supabase.from('customer_complaints').insert(...)` and **never inspects the returned `{error}`** (the Supabase client does not throw on RLS/trigger/constraint errors), and returns early without any signal if `supabase` or the user id is missing.
* **Cause:** prototype-era optimistic store action reused for a live backend.
* **Impact:** a rejected insert (trigger error "Order not found for your account", network failure, expired session) leaves the customer believing a quality complaint was registered when nothing exists in `customer_complaints`; the manufacturer is never notified. Also the entry carries a hard-coded `createdAt: '16 Jun 2026'` and a random `CR-2026-####` id.
* **Recommended solution:** create the complaint through an awaited function that returns `{ok, error, row}`; show success only on `ok`; use the database-generated id/`created_at`; surface the trigger's message; add a unit test with a failing insert. (Same pattern for H-01 applies to M-02.)

### H-02 — Payment paths other than one successful capture have no live evidence
* **Evidence (LIVE-DB):** `new_payments`: 1 `CAPTURED` Razorpay row (`signature_verified = true`); `new_payment_events`: only `RAZORPAY_ORDER_CREATED`, `PAYMENT_CAPTURED` (source `verify`), `COD_ORDER_PLACED`; `new_razorpay_webhook_events`: **0 rows**; `new_refunds`: **0 rows**. The capture was made by the project owner (USER-PAYMENT).
* **Cause:** only the happy path was exercised; earlier documented tests could not use Razorpay (secrets were not configured then).
* **Impact:** failed/cancelled payment recovery (`check-payment-status`), unpaid-order expiry release, late-capture auto-refund, paid-order cancellation refund (`cancelOrder → processRefund`) and the webhook are unproven in the deployed system. A real refund would be created when a paid order is cancelled; that code has never run.
* **Recommended solution:** run a Razorpay Test Mode matrix (failed card, user-cancel, delayed UPI, duplicate verify, cancel-after-paid, return-refund) with captured evidence; configure and test the webhook in the Razorpay Dashboard; only then call payments verified. **Until then do not describe the payment integration as verified.**

---

## Medium

### M-01 — Taste Matcher ranking engine has no executing test
* **Evidence:** `services/newTasteMatcher.test.ts` imports `bun:test` and fails under the project runner (0/1). 628/629 other tests pass.
* **Impact:** ranking weights (spice 25, tanginess 20, oil 15, ingredients 25, garlic 15) and parsing are unprotected against regressions.
* **Recommended solution:** port the file to `node:test`, add cases for each weight and for missing attributes.

### M-02 — Optimistic client writes swallow database errors (cart, wishlist, addresses, avatar, taste/profile)
* **Evidence:** `store/useAppStore.ts:772, 808, 835-848, 879-933, 526` all use `.catch(() => {})`; the repository methods also ignore `{error}` for several writes.
* **Impact:** a failed write is invisible; the UI and the database diverge until the next hydrate (e.g. an address or wishlist item "saved" on screen but absent server-side; a cart row missing at checkout is rebuilt from the client cart so orders are unaffected).
* **Recommended solution:** return `{ok,error}` from repository writes, roll back or flag the local change on failure, and show a retry toast.

### M-03 — Home combo offers and combo cart rendering use hard-coded mock data
* **Evidence:** `app/customer/(tabs)/index.tsx:35,371` render `COMBO_OFFERS` from `data/mock/comboOffers.ts`; `cart.tsx`, `checkout.tsx`, `payment.tsx` call `getComboOffer` from the same file. LIVE-DB `new_combo_offers` (2 rows, same ids and offer prices 749, original 849/879) — identical *today*.
* **Impact:** if a manufacturer/admin changes a combo in the database, the customer sees the old title/price while the server charges the new price (the server is authoritative, so this is a display/trust problem, not an overcharge).
* **Recommended solution:** read combos from `new_combo_offers` and `new_combo_offer_items` (both already have public-read policies and anon/authenticated SELECT grants, LIVE-DB), then delete the mock file.

### M-04 — Leaked-password protection is disabled in Supabase Auth
* **Evidence:** advisor `auth_leaked_password_protection` (WARN).
* **Impact:** customers can register with passwords known from breaches.
* **Recommended solution:** enable it in Auth settings (project owner action).

### M-05 — Promo codes are hard-coded in the UI
* **Evidence:** `store/useAppStore.ts:851-859` accepts only `AVAKAYA10`/`PICKLE10` and displays "10% demo discount"; the authoritative table `new_promo_codes` (LIVE-DB: the same two codes) is read only inside `new_place_order`; the UI discount in `placeCustomerOrder`-style math is a fixed 10 %.
* **Impact:** any new promo code, change of percentage or expiry in the database cannot be applied through the cart; the cart preview can disagree with the server-calculated total.
* **Recommended solution:** validate codes through a server RPC that returns the percentage/validity (no direct table access needed), remove the literals and the word "demo".

### M-06 — Complaint business id is generated on the client and is not unique in the database
* **Evidence:** `customer_complaints` PK is `row_id`; `id` is plain text; the store uses `CR-2026-${1050 + random(8900)}`.
* **Impact:** with ~8,900 possible values, duplicate ids become likely after a few hundred complaints (≈ 43 % at 100), making references ambiguous for customers and staff.
* **Recommended solution:** generate the id server-side (sequence or trigger) and add a unique index.

### M-07 — A public, JWT-less webhook function is deployed but its source is not in the repository
* **Evidence:** LIVE-DB `list_edge_functions`: `new-razorpay-webhook` v4 `ACTIVE`, `verify_jwt=false`. Repo: `supabase/functions/new-razorpay-webhook` does not exist (removed in commit `f5ba465`), and `services/newPhase6Decommissioning.test.ts:154-155` asserts it must not exist. The deployed source (read through the MCP) is HMAC-gated and idempotent, and 0 events were ever received.
* **Impact:** the production project runs code that is not version-controlled; a future redeploy/audit cannot reproduce it; the repo test and the platform disagree. The function is believed safe (401 on bad signature, 503 without secret) but the webhook secret's presence is NOT VERIFIED.
* **Recommended solution:** the project owner decides: either restore the source into the repo (and drop the "must not exist" assertion) and complete the webhook test, or delete the deployed function. Per the standing instruction it was **not** touched by this audit.

---

## Low

| ID | Finding | Evidence | Recommended solution |
|---|---|---|---|
| L-01 | Dead demo logic remains in the store: `placeCustomerOrder` (random `PP-C-` id, fixed 8.5 % tax, `CONFIRMED` status), `cancelCustomerOrder`, `advanceCustomerOrderStep`, `submitReturnRequest` (random `RET-2026-####`, `'16 Jun 2026'`) | `store/useAppStore.ts:1040-1195`; no customer screen calls the first three (grep) | remove or quarantine; keep only the live API paths |
| L-02 | Legacy direct-insert order fallback in `placeCustomerOrderApi` (random id, client totals) | `services/newCustomerOrderService.ts:173-250`; clients have no INSERT grant on `customer_orders` so it can only produce a "permission denied" message | delete the fallback; surface "service unavailable" instead |
| L-03 | Other dead fallbacks that attempt direct writes denied by grants: notify-me upsert (`newOutOfStockService.ts:275`), return insert (`newReturnTicketService.ts` fallback after line ~110) | grants: SELECT-only on `new_customer_stock_notifications`, `customer_returns` | remove; return the Edge error |
| L-04 | Customer-side read of `new_finished_batch_stock` returns no rows (RLS `fbs_read` is manufacturer/admin only), so `saleableFinishedJars` is always 0 on customer devices | `newOutOfStockService.ts:67`, policy `fbs_read` | stop selecting it for customers; use `size_stock` |
| L-05 | Sign-out is fire-and-forget; if the server call fails the refresh token is not revoked though local state is cleared | `store/useAppStore.ts:506-510` | await and retry `signOut`, or accept `scope:'local'` knowingly |
| L-06 | `authenticated` holds `REFERENCES, TRIGGER, TRUNCATE` on `new_order_receipts` | LIVE-DB `role_table_grants` | `REVOKE` all but SELECT (not exposed by PostgREST, but least-privilege) |
| L-07 | `new_catalog_price` and `new_get_delivery_slots` (SECURITY DEFINER) are executable by `anon`; the latter is unused by the frontend | advisor `anon_security_definer_function_executable`; grep | revoke `anon` EXECUTE unless intentionally public |
| L-08 | Three functions have a mutable `search_path`: `new_ist_today`, `new_slot_label`, `new_classify_taste_feedback` | advisor `function_search_path_mutable` | `SET search_path = public` on each |
| L-09 | Settings alert toggles (order/promo) are local `useState`, not persisted or used | `app/customer/settings.tsx:37-38,178,191` | persist to a profile column or remove the switches |

---

## Observations

| ID | Observation | Evidence |
|---|---|---|
| O-01 | Only 1 of 56 active products is currently purchasable; 55 show Out of Stock/Notify Me (consistent with the finished-stock model: 1 `new_finished_batch_stock` row) | LIVE-DB |
| O-02 | `newOrderReceipt` is not declared in `app/customer/_layout.tsx` `Stack.Screen` list (default transition applies) | CODE |
| O-03 | Guest (signed-out) browsing of Explore is blocked by the customer layout guard after hydration although anon read policies exist; a live signed-out run was not performed | CODE `newAuthSessionRules.ts:44-58` |
| O-04 | Screens still import `@/data/mock/images` / `@/data/mock/pickleData` for static images (Home, Product, Cart, Stock notifications, Story) | CODE |
| O-05 | `resolveSectionAccess('customer')` allows every authenticated role into `/customer/*` (data stays RLS-isolated) | `newVerificationStatusRules.ts:224-225` |
| O-06 | 16 products have `customer_products.price` ≠ default-size price; owner has not approved a correction (Option A "Not yet") | `docs/new_PRICING_ARCHITECTURE_REPORT.md` |
| O-07 | The production project contains test artefacts (3 `CMP-E2E-*` complaints, fixture-account orders) mixed with the owner's real payment | LIVE-DB |
| O-08 | Delivery windows are two fixed options in the UI; `new_get_delivery_slots` is unused; slot capacity is booked inside `new_place_order` | CODE |
| O-09 | Tax is displayed as 8.5 % from a client constant; the server value comes from its settings (they agree on `PP-C-300029`: 345 + 29 = 374) | CODE + LIVE-DB |
| O-10 | The post-payment receipt overlay (`components/customer/newReceiptPrinter.tsx`) still uses the old visual, unlike the new receipt viewer; owner decision pending | repo history |
| O-11 | Taste Matcher has no saltiness/oiliness preference beyond the oil-base question | DOCUMENTED report §19 |
| O-12 | Edge Functions answer `Access-Control-Allow-Origin: *`; protection relies on JWT + RLS, not origin | `_shared/newEdgeCommon.ts` |

---

## Items the audit could not verify (not defects)
Auth dashboard settings; exact Storage path predicates; Razorpay Dashboard webhook URL; native-device behaviour (Razorpay SDK, print/share, secure token storage); Realtime delivery latency; the 148 authenticated-executable SECURITY DEFINER functions beyond those mapped; any authenticated cross-user probing.
