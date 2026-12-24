# NEW_CUSTOMER_TECHNICAL_AUDIT_REPORT — PicklePro Customer Role (Sections 13 and 14, consolidated)

| | |
|---|---|
| **Audit date** | 2026-12-24 |
| **Scope** | Customer role only (registration → profile). Manufacturer, Supplier, Shop Owner and Admin modules were not audited and not touched. |
| **Nature** | Inspection and documentation. **No application code, Supabase table, policy, function, Edge Function or record was changed.** No new payment, order or data was created. |
| **Method** | Source reading with scripted extraction; read-only SQL on project `evinazsokefuaxxgrmob`; re-run of the unit suite and type-check; reading of repo test reports. |
| **Not done** | Any authenticated live browser/device session as a customer (no credentials available); re-execution of the SQL/Node/Playwright suites in `supabase/tests/`; native builds; new payments. |
| **Companion documents** | `NEW_CUSTOMER_MODULE_OVERVIEW`, `…_FOLDER_STRUCTURE`, `…_ROUTE_MAPPING`, `…_SCREEN_FUNCTIONALITY`, `…_BUTTON_CLICK_MAPPING`, `…_SUPABASE_DATABASE_MAPPING`, `…_FRONTEND_BACKEND_FLOW`, `…_AUTH_SECURITY_AUDIT`, `…_WORKFLOW_DIAGRAMS`, `…_TESTING_AUDIT`, `…_BUGS_AND_FINDINGS`, `…_EXECUTIVE_SUMMARY` |

## 1. Feature implementation status (Section 13)

Only these statuses are used: **Implemented and verified**, **Implemented but not live-tested**, **Partially implemented**, **Mocked**, **Not implemented**, **Blocked**, **Unknown**.

"Implemented and verified" is used only where an executed test or real data produced by the running system exists. Where that evidence is a result recorded in an earlier repo report that I did not re-run, the feature is listed as *Implemented but not live-tested* with the documented result noted. Evidence sources: UNIT (re-run today), LIVE-DB (read-only today), USER-PAYMENT, DOCUMENTED, MOCKED-BROWSER.

| # | Feature | Status | Evidence / reason |
|---|---|---|---|
| 1 | Customer registration | Implemented but not live-tested | UNIT 2/2; live API documented (94/94 suite, not re-run); LIVE-DB has 14 profiles |
| 2 | Login, session persistence, role routing | Implemented but not live-tested | UNIT 5/5 + 8/8; no live login run |
| 3 | Role assignment on signup (server-side, no client role) | Implemented but not live-tested | code + trigger source read; `platform_user_roles` has 6 active customer rows |
| 4 | Password recovery (email link, update password) | Implemented but not live-tested | code only; no test of any kind found |
| 5 | Leaked-password protection | Not implemented | disabled in Auth (advisor) |
| 6 | Home dashboard | Partially implemented | combo strip and some images from mock files (M-03, O-04); documented "NOT TESTED" |
| 7 | Home combo offers | Mocked | rendered from `data/mock/comboOffers.ts` (values equal DB today) |
| 8 | Explore catalogue (3D jars, search) | Implemented but not live-tested | UNIT 8/8 + 7/7 + 9/9; Explore documented working in an earlier browser run (not re-run) |
| 9 | Explore category filtering | Partially implemented | `?category=` deep link from Home shortcuts focuses the first matching jar (`explore.tsx:136-169`); there is no on-screen category filter control (CODE) |
| 10 | Product detail, sizes, quantity, stock caps | Implemented but not live-tested | UNIT; screen documented "NOT TESTED" |
| 11 | Product pricing consistency (headline vs size price) | Partially implemented | 16 products differ; owner decision pending (O-06) |
| 12 | Notify Me subscribe / unsubscribe | Implemented and verified | 3 live subscription rows created through `new_stock_subscribe` (LIVE-DB) |
| 13 | Restock alert generation to subscribers | Implemented but not live-tested | trigger `new_trg_restock_alerts` exists; not exercised |
| 14 | Taste Matcher quiz + save to `taste_profile` | Implemented and verified | 1 live profile holds a saved `taste_profile` (LIVE-DB) |
| 15 | Taste Matcher ranking | Implemented but not live-tested | the only test cannot run (M-01) |
| 16 | Wishlist | Implemented but not live-tested | 0 rows live; no test |
| 17 | Cart (add, quantity, remove, server re-pricing trigger) | Implemented but not live-tested | UNIT 3/3 + 3/3; trigger exists; 0 rows live |
| 18 | Promo codes | Partially implemented | server validates against table; UI accepts two hard-coded literals (M-05) |
| 19 | Address book | Implemented and verified | 4 live address rows written by the app path (LIVE-DB) |
| 20 | Checkout summary and delivery window | Partially implemented | two fixed windows in UI; server books capacity (O-08) |
| 21 | Server-side order placement and pricing (`new_place_order`) | Implemented and verified | live orders exist (16) incl. server-priced Razorpay order; concurrency/over-stock tests documented |
| 22 | Cash on Delivery order → delivered | Implemented and verified | 3 COD orders reached DELIVERED, 6 COD payments `PENDING_COLLECTION` (LIVE-DB; produced by earlier test runs) |
| 23 | Razorpay: successful payment capture and verification | Implemented and verified | 1 real capture, `signature_verified=true`, via `verify-payment` (USER-PAYMENT; I did not run it) |
| 24 | Razorpay: failure, cancel, retry, status-check, expiry | Implemented but not live-tested | no live events other than a capture (H-02) |
| 25 | Razorpay webhook | Implemented but not live-tested | deployed, 0 events received; source not in repo (M-07) |
| 26 | Refunds (cancel-after-paid, returns) | Implemented but not live-tested | 0 rows in `new_refunds` (H-02) |
| 27 | Order history / detail / cancel | Implemented but not live-tested | documented pass; LIVE-DB shows 9 CANCELLED |
| 28 | Order tracking with Realtime | Implemented but not live-tested | UNIT 6/6; Realtime latency not measured |
| 29 | Batch traceability to customer | Partially implemented | schema + RLS + 1 live allocation; UI display not verified |
| 30 | Invoice view / PDF | Implemented but not live-tested | code + `new_order_invoices`; not exercised by me |
| 31 | Receipt viewer (animation, print, PDF) | Implemented but not live-tested | UNIT 29/29; MOCKED-BROWSER 23/23 with real receipt JSON; native untested |
| 32 | Save receipt to My Orders | Implemented but not live-tested | 0 rows in `new_order_receipts` |
| 33 | Post-payment receipt overlay (old style) | Implemented but not live-tested | works in code; visual not updated (O-10) |
| 34 | Return request with photo | Implemented and verified | 1 live return row via `new-customer-returns` (LIVE-DB); refund part untested |
| 35 | Taste feedback | Implemented and verified | 2 live rows through `new_submit_taste_feedback` (LIVE-DB) |
| 36 | Complaint submission | Partially implemented | rows exist (3) but UI reports success without checking the insert (H-01) |
| 37 | Support callback ticket | Implemented and verified | 4 live tickets (LIVE-DB) |
| 38 | Profile photo upload | Implemented but not live-tested | 0 profiles have an avatar |
| 39 | Language preference | Implemented but not live-tested | column populated for all 14 profiles (default); change flow not exercised |
| 40 | Settings alert toggles | Partially implemented | UI only, not persisted (L-09) |
| 41 | Location selection | Implemented but not live-tested | local service; native untested |
| 42 | My Insights analytics | Implemented but not live-tested | RPC `new_customer_analytics` exists; not exercised |
| 43 | In-app notifications | Implemented but not live-tested | table + Realtime publication; 465 estimated rows platform-wide |
| 44 | RLS / data isolation | Implemented but not live-tested | policies and grants read live (consistent); 46/46 SQL suite documented, not re-run |
| 45 | Payment secret handling (no secret in app) | Implemented and verified | working-tree search found none; secrets only read via `Deno.env` in functions |
| 46 | Native (iOS/Android) behaviour of Razorpay SDK, print/share, token storage | Unknown | no device available |
| 47 | Guest (signed-out) browsing of Explore | Unknown | layout guard redirects; no signed-out live run |

## 2. Counts (Section 14)

Exact tally of the table in §1 (recomputed from the rows):

| Status | Rows | Count |
|---|---|---|
| Implemented and verified | 12, 14, 19, 21, 22, 23, 34, 35, 37, 45 | **10** |
| Implemented but not live-tested | 1, 2, 3, 4, 8, 10, 13, 15, 16, 17, 24, 25, 26, 27, 28, 30, 31, 32, 33, 38, 39, 41, 42, 43, 44 | **25** |
| Partially implemented | 6, 9, 11, 18, 20, 29, 36, 40 | **8** |
| Mocked | 7 | **1** |
| Not implemented | 5 | **1** |
| Blocked | – | **0** |
| Unknown | 46, 47 | **2** |
| **Total** | | **47** |

| Metric | Count | How counted |
|---|---|---|
| Customer route files (`app/customer`) | **29** (27 screens + 2 layouts) | file listing |
| Tab screens / dynamic routes | **4 / 3** | `(tabs)` folder; `[id]` files |
| Shared auth/entry route files used by the customer | **10** | `app/index.tsx`, `_layout.tsx`, `newBrandIntro.tsx`, `reset-password.tsx`, `auth/{login,register}.tsx`, `onboarding/{index,language,role-select,splash}.tsx` |
| Customer-specific components | **8** | `components/customer` 3, `explore` 2, `cards` 2, `orders` 1 (plus shared `components/common/*`) |
| Customer-relevant service modules | **37** | existence-checked list |
| Core data files | **3** | `store/useAppStore.ts`, `data/repositories/customerSupabaseRepository.ts`, `lib/supabase.ts` |
| Tables mapped | **33** (11 requested + 22 supporting) | `pg_class`/policy queries; all 33 have RLS enabled |
| RLS policies read | **38** on 29 tables; 4 tables intentionally with 0 policies | `pg_policies` |
| Edge Functions deployed (project) | **13** | `list_edge_functions` |
| Edge Functions the customer app calls | **6** (`new-customer-orders`, `create-payment-order`, `verify-payment`, `check-payment-status`, `new-stock-availability`, `new-customer-returns`) + **1** deployed webhook not called by the app | code + deploy list |
| RPCs called directly by the customer app | **5** (`get_my_auth_context`, `new_receipt_get`, `new_receipt_save`, `new_submit_taste_feedback`, `new_customer_analytics`); more run behind Edge Functions | code |
| Storage buckets used | **2** (`customer-uploads`, `product-images`) | code + LIVE-DB |
| Realtime subscription sites | **4** files (`orders.tsx`, `order/[id].tsx`, `tracking/[id].tsx`, `newTasteFeedbackService.ts`) | code |
| Workflows diagrammed | **10** | `NEW_CUSTOMER_WORKFLOW_DIAGRAMS.md` |
| Unit tests (whole repo, run today) | **629 run, 628 pass, 1 fail** (92 files, 74 suites) | `tsx --test` |
| Type errors (app code, project filter) | **0** | `tsc --noEmit` |
| Documented live checks (not re-run) | 94 (e2e) + 2 (concurrency) + 46 (RLS SQL) + 8 (UI smoke) = **150** | `supabase/NEW_CUSTOMER_MODULE_REPORT.md` |
| Mocked-browser checks (receipt) | **23 of 23** | earlier in this project |
| Findings | **30**: Critical 0 · High 2 · Medium 7 · Low 9 · Observation 12 | `NEW_CUSTOMER_BUGS_AND_FINDINGS.md` |
| Security headline | RLS on 33/33 tables; client has no write grant on orders, items, returns, payments, receipts, feedback, subscriptions; no secret in app code | LIVE-DB + CODE |

## 3. Conclusion

**What is solid.** The customer module is a coherent, server-authoritative design. Prices, tax, promo, stock reservation, delivery-slot capacity and order creation happen inside Postgres functions; the customer cannot insert or edit orders, items, returns, payments, receipts, feedback or subscriptions directly; every customer table has RLS with own-row predicates; the Razorpay secrets live only in Edge Function secrets and the signature plus provider capture are both checked. One real Razorpay Test Mode capture is recorded end to end, and live data shows COD orders reaching DELIVERED, a return, taste feedback, support tickets, address-book writes and Notify-Me subscriptions.

**What is not proven.** I did not run any authenticated live customer session, so every "works in the app" statement rests on code reading, the unit suite, earlier repo reports (150 documented live checks that I did not re-run) and the database state those runs left behind. Payment failure/cancel/expiry, refunds and the webhook have no live evidence (H-02). Native device behaviour is unknown.

**What should be fixed first (recommendations, none applied):**
1. H-01 — make complaint submission await and report the database result; stop generating ids/dates on the client.
2. H-02 — run a Razorpay Test Mode failure/cancel/refund/webhook matrix before calling payments verified.
3. M-07 — decide the fate of the deployed webhook function (restore source to the repo or remove it).
4. M-04 — enable leaked-password protection.
5. M-02, M-03, M-05 — remove silent error swallowing, mock combos and hard-coded promo codes.
6. M-01 — make the Taste Matcher test executable.
7. Clean-up of dead demo code (L-01…L-03) and least-privilege grants (L-06, L-07, L-08).
8. Business: only 1 of 56 products is purchasable today (O-01), and the 16-product price decision (O-06) is still waiting for the owner.

**Overall assessment:** structurally sound and secure by design; **not yet fully verified in live operation**. Suitable for continued Test Mode use; before taking real money the items in the first three recommendations and the unverified areas should be closed.
