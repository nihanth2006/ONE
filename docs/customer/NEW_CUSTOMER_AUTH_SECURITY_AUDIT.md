# NEW_CUSTOMER_AUTH_SECURITY_AUDIT — Customer Role Technical Audit (Section 9)

Evidence tags: **CODE**, **LIVE-DB** (read-only on 2026-12-24), **UNIT**, **DOCUMENTED**, **NOT VERIFIED**. This audit did **not** attempt any attack, forged request or penetration test; every statement below is from reading code, policies, grants, function source and advisor output. A claim like "a customer cannot do X" is therefore a conclusion from configuration, and is marked as such unless a documented test exists.

## 1. Summary

| Area | Result | Basis |
|---|---|---|
| Authentication provider | Supabase Auth only (email + password); no Express/Firebase | CODE `lib/supabase.ts`, `customerSupabaseRepository.ts` |
| Role assignment | Server-side; client never sends a role | CODE (`signUpCustomer` comment + payload), LIVE-DB `platform_user_roles`, trigger `new_guard_customer_profiles` |
| Route protection (UI) | Present, but the *customer* section is open to any authenticated role | CODE `newAuthSecurityGuard.ts`, `newVerificationStatusRules.ts:224` (O-05) |
| Data isolation | RLS on every customer table; own-row policies; order tables SELECT-only | LIVE-DB policies and grants |
| Payment security | Server-priced, HMAC-verified, provider-confirmed capture; secrets only in Edge secrets | CODE (`create-payment-order`, `verify-payment`, `newRazorpay.ts`) |
| Verified live | 1 real Test-Mode capture (user-performed); everything else by reading | LIVE-DB, USER-PAYMENT |
| Critical findings | **0** | see `NEW_CUSTOMER_BUGS_AND_FINDINGS.md` |

## 2. Authentication

* **Provider/session:** `createClient(url, key, { auth: { storage: AsyncStorage wrapper, autoRefreshToken: true, persistSession: true, detectSessionInUrl: web only } })` (`lib/supabase.ts:80-88`). Only the **publishable/anon key** is read from `EXPO_PUBLIC_SUPABASE_*` env vars (`lib/supabase.ts:6-17`). A pattern search of `app/ components/ services/ store/ lib/ data/ constants/` (2026-12-24) for `service_role`, `SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `rzp_test_/rzp_live_` literals and JWT-shaped strings found only environment-variable *names* in `services/newRazorpayHelpers.ts` (server-side helper imported by tests only; reads `RAZORPAY_KEY_SECRET` from `process.env`, never `EXPO_PUBLIC_*`) and a redaction regex in `services/newOperationalMonitor.ts`; no key values. The only public Razorpay variable referenced is `EXPO_PUBLIC_RAZORPAY_KEY_ID`, which is a public identifier. This is a working-tree search, not a scan of git history (NOT VERIFIED for history). UNIT `newRazorpayHelpers` 7/7 and `newEdgeFunctionAudit` 7/7 pass.
* **Tokens at rest:** AsyncStorage (web: `localStorage`). Standard for Supabase JS; no secure-store hardening. Observation.
* **Login errors:** raw Supabase `error.message` is shown (`login.tsx` `setAuthError(res.error)`), including for unknown e-mail vs wrong password as returned by Supabase (Supabase returns the same "Invalid login credentials" for both, so no enumeration is added by the app). NOT live-verified.
* **Password reset:** `resetPasswordForEmail`; recovery handled by `PASSWORD_RECOVERY` event; after update the session is cleared locally (`signOut({scope:'local'})`).
* **Leaked-password protection:** **disabled** at the Supabase project (advisor `auth_leaked_password_protection`) → finding M-04.
* **E-mail confirmation:** `get_my_auth_context` returns `email_confirmed`; the register flow handles `needsEmailConfirm`. Whether confirmation is *enforced* by the Auth settings is NOT VERIFIED (dashboard setting not readable here).

## 3. Role assignment and escalation

| Question | Finding |
|---|---|
| Who decides a user's role? | `platform_user_roles` (rows with `revoked_at IS NULL`), read through `get_my_auth_context()`; signup inserts the lowest role `customer` through a DB trigger (CODE comment in repository; LIVE-DB: 6 active `customer` rows). The trigger body itself was not read in this audit. |
| Can a customer write `platform_user_roles`? | No: `authenticated` has **SELECT only** (LIVE-DB grants) and the single policy is a SELECT policy. |
| Can a customer change `customer_profiles.role`? | Not effectively: they hold UPDATE on the column, but the BEFORE trigger `new_guard_customer_profiles` raises `42501 "Profile role is managed by PicklePro and cannot be changed"` (function source read). The role column in `customer_profiles` is informational; authorization uses `platform_user_roles`. |
| Can a client insert a profile for someone else? | No: INSERT policy `id = auth.uid()` plus trigger check. |
| Admin detection | `is_admin()` SECURITY DEFINER, executable by `authenticated` only (LIVE-DB). |

## 4. Protected routes (UI)

* `app/customer/_layout.tsx` → `useProtectedRoleGuard('customer')`: unauthenticated + hydrated store → `router.replace('/auth/login')`; `/customer/newSplashAnimation` is public (`getProtectedRoleForPathname`, `services/newAuthSessionRules.ts:44`).
* `resolveSectionAccess({section:'customer'})` always returns `allowed:true` for an authenticated user — a supplier or manufacturer account can open `/customer/*` screens (O-05). Data is still RLS-bound to that user's own rows, so they would simply see an empty customer account.
* Supplier and manufacturer sections *are* gated by role and approval status (`newVerificationStatusRules.ts:227-243`) — outside the scope of this audit.
* UI guards are advisory; the backend is the authority (comment in `newAuthSecurityGuard.ts`). UNIT: `newRoleNavigationRules` 5/5, `authRoleRouting` 5/5, `newAuthAndRaiseTicketRules` 8/8 pass on 2026-12-24; they test pure routing logic, not Supabase.

## 5. Row Level Security and isolation (LIVE-DB `pg_policies`, `role_table_grants`)

| Table | Isolation mechanism | Cross-customer read possible? |
|---|---|---|
| `customer_profiles` | `id = auth.uid() OR is_admin()` | No |
| `customer_addresses`, `customer_cart_items`, `customer_wishlist` | `user_id = auth.uid()` (ALL) | No |
| `customer_orders` | `user_id = auth.uid() OR is_admin()`, SELECT only | No |
| `order_items` | own order OR own fulfilment (manufacturer) OR admin | No (other customers) |
| `new_payments` | `user_id = auth.uid() OR is_admin()` | No |
| `customer_returns` | owner, the order's manufacturer, admin | No |
| `customer_complaints` | INSERT own; SELECT own or admin | No |
| `new_taste_feedback`, `new_support_tickets`, `notifications`, `new_customer_stock_notifications`, `new_order_receipts`, `new_order_invoices`, `new_order_status_history`, `new_batch_allocations` | own-row or own-order predicates | No |
| `customer_products`, `categories`, `product_images` | public read (anon + authenticated); products limited to `is_active` | By design |
| `new_taste_feedback_investigations`, `new_promo_codes`, `new_payment_events`, `new_razorpay_webhook_events` | RLS on, **no policies** → no client access | No |

* No policy uses `USING (true)` on a table holding customer-private data (the only `true` policies are `categories_public_read` and `product_images_public_read`).
* All policy predicates use the `(SELECT auth.uid())` form (optimiser-friendly; no per-row re-evaluation).
* **Documented tests** (not re-run now): `supabase/tests/new_customer_rls_tests.sql` — 46/46 pass according to `supabase/NEW_CUSTOMER_MODULE_REPORT.md` ("anon, attacker, customer and manufacturer roles are each blocked from other users' data"). I read the report; I did **not** re-execute the SQL suite in this audit.
* Over-broad grants: `new_order_receipts` gives `authenticated` `TRUNCATE, TRIGGER, REFERENCES` (L-06). Not reachable through PostgREST.
* Anonymous-executable SECURITY DEFINER functions: `new_catalog_price`, `new_get_delivery_slots` (L-07).

## 6. Storage

| Bucket | Public | Policies | Concern |
|---|---|---|---|
| `customer-uploads` | no | `new_customer_uploads_storage_insert`, `new_customer_uploads_storage_select` | path-scoping predicate not fully inspected; DOCUMENTED "own-folder image". NOT VERIFIED by me. |
| `product-images` | yes | manufacturer insert-own, admin insert/select/update/delete | Public by design for catalogue photos. |

## 7. Payment security

| Control | Evidence |
|---|---|
| Amount cannot be chosen by the client | `create-payment-order` passes only product id/size/qty; the server total (`customer_orders.total`) is what is sent to Razorpay in paise; a mismatch from Razorpay is rejected (`Number(rzp.amount) !== amountPaise`). CODE |
| Direct order creation blocked | `customer_orders` has no INSERT/UPDATE grant for clients. LIVE-DB |
| Signature verification | `verifyCheckoutSignature`: HMAC-SHA256 `order_id|payment_id` with the key secret, constant-time compare. CODE `_shared/newRazorpay.ts` |
| Not trusting the callback alone | `verify-payment` additionally fetches the payment from Razorpay and requires status `captured`; `new_mark_order_paid` re-checks the amount in SQL. CODE |
| Ownership | `verify-payment` / `check-payment-status` reject if the order's `user_id` ≠ caller (404) (admin scope only for verification_admin/super_admin). CODE |
| Idempotency | `idempotencyKey`, `ALREADY_PAID` 409, `CHECKOUT_EXPIRED` 409, webhook event-id de-duplication. CODE |
| Secrets | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` read with `Deno.env.get`; the response returns only `keyId`. CODE. Secret values were not read or displayed. |
| Missing configuration is safe | `requireRazorpay()` → 503 before any order is created. CODE; DOCUMENTED test |
| Late/duplicate capture | `applyProviderPayment` + `new_mark_order_paid` start a refund if the order had expired. CODE; **never exercised** (`new_refunds` has 0 rows) |
| Webhook | Public endpoint (`verify_jwt=false`) guarded by HMAC of the raw body; 401 on bad signature, 503 if the secret is not set (source read through the Supabase MCP). **0 events have ever been received** (LIVE-DB), and the function source is *not* in the repository (removed in commit `f5ba465`; a repo test asserts it must not exist) while it remains deployed and active → finding M-07. |
| Live proof | One captured Razorpay payment, `signature_verified = true`, created by the project owner (USER-PAYMENT). **Payment failure, cancel-after-pay refund, webhook, COD-collection flows have no live evidence.** The integration must not be described as fully verified. |

## 8. Edge Function authentication (LIVE-DB `list_edge_functions` + CODE)

| Function | verify_jwt (platform) | In-function auth | Notes |
|---|---|---|---|
| `new-customer-orders` | true | `requireUser` for every action; user-scoped client for customer reads; manufacturer/admin actions check role | admin/manufacturer actions are reachable by the same endpoint; each handler checks (`requireManufacturer`, `isAdmin`) — spot-checked lines 45-50 |
| `create-payment-order` | true | `requireUser` | |
| `verify-payment` | true | `requireUser` + ownership | |
| `check-payment-status` | true | `requireUser` + ownership (admin override via role) | |
| `new-stock-availability` | true | public action for aggregate availability (uses `optionalUser`-style path) and `requireUser` for subscribe/unsubscribe/list | Public path returns aggregate availability only (code comment, line 69); not tested by me |
| `new-customer-returns` | true | `requireUser`; manufacturer list/review role-checked | |
| `new-razorpay-webhook` | **false** | HMAC signature | see above |

`verify_jwt=true` on the platform means the gateway rejects a missing/invalid JWT before the function runs, and the function validates again with `auth.getUser(token)`; CORS is `*` (headers `authorization, x-client-info, apikey, content-type…`), acceptable because the API is JWT-protected, though not locked to the app's origin (Observation).

## 9. Real issues found vs. not verified

**Real (code/DB evidence):** H-01 complaint success shown on failed insert; M-02 swallowed optimistic-write errors; M-04 leaked-password protection off; M-05 promo codes hard-coded in UI; M-07 deployed public webhook with no source in repo; L-06 excess grants on `new_order_receipts`; L-07 anon-executable definer functions; L-08 three functions with mutable `search_path`; O-05 customer section open to all authenticated roles.

**Not verified (could not be inspected or tested here):** Auth dashboard settings (e-mail confirmation enforcement, rate limits, site/redirect URLs, JWT expiry); exact Storage path predicates; Razorpay Dashboard webhook configuration; behaviour of every one of the 148 authenticated-executable SECURITY DEFINER functions (only those in `NEW_CUSTOMER_SUPABASE_DATABASE_MAPPING.md` §5 were reviewed); any live authenticated cross-user probing; `new_customer_rls_tests.sql` re-execution; native (iOS/Android) storage of tokens.
