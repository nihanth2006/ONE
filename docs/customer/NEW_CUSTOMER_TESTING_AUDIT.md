# NEW_CUSTOMER_TESTING_AUDIT — Customer Role Technical Audit (Section 11)

## 0. How results are classified (read this first)

| Type | Meaning | Where it touches Supabase |
|---|---|---|
| **UNIT** | Pure-logic test of a `services/*.test.ts` file run with `npx -y tsx --test` | Never |
| **MOCKED** | Real UI in a real browser (Playwright/Chromium) but the Supabase network is faked | Fake |
| **ROLLED-BACK SQL** | SQL script executed against the live DB inside a transaction that raises/rolls back | Real DB, data not kept |
| **LIVE-API / LIVE-BROWSER** | Real HTTP/Auth/Edge calls or a browser against the deployed project, data kept (fixture accounts) | Real |
| **USER-PAYMENT** | A real Razorpay Test Mode payment performed by the project owner | Real |
| **DOCUMENTED** | Result written in a repo report; the script exists but **was not re-run by me** | – |
| **NOT TESTED / NOT VERIFIED** | No evidence | – |

**What I personally ran in this audit (2026-12-24):**
1. `npx -y tsx --test services/*.test.ts` — **629 tests, 628 pass, 1 fail** (`services/newTasteMatcher.test.ts` cannot start: it imports `bun:test`; pre-existing, unrelated to the audit). 74 suites.
2. `npx tsc --noEmit -p .` filtered as in the project convention — **0 type errors** in app code (test files, `@types/node` noise and `newRazorpayHelpers` are excluded by the filter).
3. Per-file re-runs of 30 customer-relevant test files (table in §2).
4. **Read-only** SQL against the live project (policies, grants, counts, function sources, advisors). These are inspections, not functional tests.

**What I did not run:** any authenticated live browser/device session as a customer (no credentials in this container), the SQL/Node/Playwright suites in `supabase/tests/`, any native build, any new payment.

## 1. Test types available in the repo for the Customer module

| Script | Type | Notes |
|---|---|---|
| `services/*.test.ts` (92 files) | UNIT | run by me today |
| `supabase/tests/new_customer_rls_tests.sql` | ROLLED-BACK SQL | 139 lines; documented 46/46 |
| `supabase/tests/new_customer_e2e.mjs` | LIVE-API | documented 94/94 (first run 81/94 then fixed) |
| `supabase/tests/new_customer_concurrency.mjs` | LIVE-API | documented 2/2 (3 jars, 6 parallel orders → exactly 3 accepted) |
| `supabase/tests/new_customer_ui_smoke.mjs` | LIVE-BROWSER (Playwright on built web app) | documented 8/8 |
| `supabase/tests/new_razorpay_customer_payment_test.cjs` | LIVE-API | requires Razorpay secrets; **no result recorded that I could verify** |
| `supabase/tests/new_receipt_e2e_tests.sql` | ROLLED-BACK SQL | receipt RPCs |
| `supabase/tests/new_mfg14_e2e_recipe_to_customer_tests.sql` | ROLLED-BACK SQL | manufacturer publish → customer visibility |
| `supabase/tests/new_phase1_rls_tests.sql`, `new_stage5_*` | ROLLED-BACK SQL | platform RLS/privilege equivalence |
| Receipt browser harness (session scratchpad, not in repo) | MOCKED | 23/23 checks earlier in this project |

## 2. Unit tests re-run today (UNIT)

| File | Tests / pass | Covers |
|---|---|---|
| `newCustomerRegistration.test.ts` | 2 / 2 | registration payload rules |
| `newAuthAndRaiseTicketRules.test.ts` | 8 / 8 | auth + ticket rules |
| `authRoleRouting.test.ts` | 5 / 5 | post-login role routing |
| `newRoleNavigationRules.test.ts` | 5 / 5 | floating navigation visibility |
| `newCustomerOrderRules.test.ts` | 5 / 5 | order rules/totals |
| `newCartPriceSync.test.ts` | 3 / 3 | cart re-pricing from live sizes |
| `newCartStepperRules.test.ts` | 3 / 3 | quantity stepper limits |
| `newSizeStockRules.test.ts` | 7 / 7 | per-size stock |
| `newOutOfStockRules.test.ts` | 9 / 9 | out-of-stock rules |
| `newPaymentApiClient.test.ts` | 3 / 3 | Edge Function URL/contract |
| `newRazorpayCheckoutContract.test.ts` | 4 / 4 | checkout options |
| `newRazorpayHelpers.test.ts` | 7 / 7 | server-side helper (env names/placeholder checks) |
| `newReceiptRules.test.ts` | 12 / 12 | receipt data rules |
| `newReceiptWorkflow.test.ts` | 11 / 11 | receipt workflow |
| `newReceiptPrintRules.test.ts` | 6 / 6 | print timeline rules |
| `newDeliveryTrackingRules.test.ts` | 6 / 6 | tracking timeline |
| `newStage3CustomerMigration.test.ts` | 3 / 3 | migration text contracts |
| `newStage2MockContracts.test.ts` | 28 / 28 | contract checks |
| `exploreCarouselEngine.test.ts` | 8 / 8 | carousel engine |
| `newLocationRules.test.ts` | 6 / 6 | location rules |
| `newProfileAvatarRules.test.ts` | 8 / 8 | avatar rules |
| `newProductImageGalleryService.test.ts` | 7 / 7 | gallery |
| `newSupabaseErrorKind.test.ts` | 7 / 7 | error classification |
| `newAutomaticOrderRouting.test.ts` | 7 / 7 | routing logic |
| `newOrderWorkflowIntegration.test.ts` | 5 / 5 | workflow logic |
| `newEdgeFunctionAudit.test.ts` | 7 / 7 | static scan of Edge Function sources (no secrets etc.) |
| `newPlatformContracts.test.ts` | 10 / 10 | contract checks |
| `newPhase4aDatabaseAudit.test.ts` | 1 / 1 | static checks of SQL files |
| `newPhase4bSecurityAudit.test.ts` | 2 / 2 | static checks of security SQL |
| **`newTasteMatcher.test.ts`** | **0 / 1 (fails to start)** | Taste Matcher — imports `bun:test` |

These are logic/static tests: they prove the *rules* and *file contents*, not that the deployed system behaves accordingly.

## 3. Testing audit table

| Feature | Test type(s) available | Result | Evidence | Remaining issues |
|---|---|---|---|---|
| Registration | UNIT; LIVE-API (documented) | UNIT 2/2 pass; live signup documented only | `newCustomerRegistration.test.ts`; report §18 | Live signup/e-mail-confirmation not re-run; Auth dashboard settings not verified |
| Login / logout / session restore | UNIT; LIVE-API (documented) | UNIT pass; live not run | `authRoleRouting`, `newAuthAndRaiseTicketRules` | No authenticated browser/device test; native token storage NOT VERIFIED |
| Password recovery | none found | **Not tested** | – | recovery link, `updateUser` flow never exercised in any recorded test |
| Role isolation / RLS | ROLLED-BACK SQL (documented 46/46); LIVE-DB policy read (mine) | Policies and grants read: consistent with isolation; suite not re-run | §5 of auth audit | Re-run `new_customer_rls_tests.sql` to confirm |
| Home | none | **Not tested** (report: "NOT TESTED") | – | combo strip uses mock data (M-03) |
| Explore / Product | LIVE-BROWSER (documented, Explore); UNIT | UNIT pass; Explore documented WORKING; Product "NOT TESTED" | `exploreCarouselEngine`, `newSizeStockRules`, `newOutOfStockRules` | Product screen not browser-driven; guest mode unverified |
| Notify Me / restock | LIVE-API (documented) | documented; trigger `new_trg_restock_alerts` not exercised by me | LIVE-DB: 3 subscriptions | end-to-end alert delivery not demonstrated |
| Taste Matcher | UNIT (broken) | **Test cannot run**; engine unverified by an executing test | `newTasteMatcher.test.ts` imports `bun:test` | M-01 |
| Wishlist | none | **Not tested** | LIVE-DB 0 rows | sync errors swallowed (M-02) |
| Cart | UNIT | UNIT pass (stepper 3/3, price sync 3/3) | – | live cart sync/trigger not tested by me |
| Checkout / delivery slots | LIVE-API (documented) | documented: server totals, idempotency, slot booking, over-stock refusal; 6-parallel-order test | report §18 | not re-run |
| Razorpay payment (happy path) | USER-PAYMENT; UNIT | **1 real capture** (`PP-C-300029`, `signature_verified=true`, via `verify-payment`) | LIVE-DB `new_payments`, `new_payment_events` | performed by the owner, not by me; single sample |
| Razorpay failure / cancel / retry / status check | UNIT contract only | **No live evidence** | LIVE-DB shows only `PAYMENT_CAPTURED` events | H-02 |
| Razorpay webhook | none | **Never received** (0 rows in `new_razorpay_webhook_events`) | LIVE-DB | H-02, M-07 |
| Refund | none live | **Not tested** (0 rows in `new_refunds`) | LIVE-DB | H-02 |
| Cash on Delivery | LIVE-API (documented) | documented placed → DELIVERED; LIVE-DB has 3 DELIVERED COD orders | LIVE-DB statuses | not re-run |
| Order history / detail / cancel | LIVE-API (documented); UNIT | documented pass; LIVE-DB shows 9 CANCELLED | – | cancel-after-paid refund path untested |
| Tracking + Realtime | UNIT (rules) | rules pass; Realtime delivery **not measured** | `newDeliveryTrackingRules` 6/6 | report says not tested |
| Batch traceability | LIVE-DB read | 1 allocation row exists; UI display NOT VERIFIED | LIVE-DB | – |
| Receipt viewer | UNIT; MOCKED browser | UNIT 29/29 (12+11+6); MOCKED 23/23 | earlier session + today's unit run | no live "Save" (0 saved receipts); native print/PDF share not tested |
| Returns | LIVE-API (documented) | documented: delivered-only, own-folder image, duplicate → 409 | report | real refund NOT TESTED |
| Taste feedback | LIVE-API + SQL + browser (documented) | documented pass; LIVE-DB 2 rows | report | not re-run |
| Complaints | LIVE-API (documented, "PARTIALLY WORKING") | filing + RLS documented; staff handling untested | LIVE-DB 3 `CMP-E2E-*` rows | H-01 (UI success on failed insert) not covered by any test |
| Support callback | LIVE-API (documented: toast after timing fix) | documented | LIVE-DB 4 tickets | – |
| Profile photo / language | LIVE-API (documented partially) | "PARTIALLY WORKING" in report | – | restore-on-sign-in not browser-tested |
| Concurrency (stock) | LIVE-API (documented) | 2/2 documented | report | not re-run |
| Type check | `tsc` | 0 app errors (re-run today) | command output | – |

## 4. Evidence gaps (what would make this audit stronger)

1. Re-run, with an authorised fixture account, `new_customer_rls_tests.sql` (ROLLED-BACK SQL) and `new_customer_e2e.mjs` (LIVE-API) and attach the output.
2. Run `new_customer_ui_smoke.mjs` plus a customer path test (login → Explore → cart → COD → tracking) in Playwright against the deployed web build, with real credentials.
3. Run Razorpay Test Mode failure and cancel cases and a refund, and configure the webhook, before any statement that payments are "verified".
4. Make `newTasteMatcher.test.ts` runnable under the project's test runner (replace `bun:test`) and extend it.
5. Native: run on a physical Android/iOS device (Razorpay SDK, print/share, location, token storage).
6. Clean up fixture data in the production project (all 3 complaints are `CMP-E2E-*` test rows and most of the 16 orders appear to come from fixture-account test runs; the exact split was not determined — see `NEW_CUSTOMER_BUGS_AND_FINDINGS.md` O-07).
