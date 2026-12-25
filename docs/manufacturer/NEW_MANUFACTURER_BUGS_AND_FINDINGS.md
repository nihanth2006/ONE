# NEW_MANUFACTURER_BUGS_AND_FINDINGS — Manufacturer Role Technical Audit (Section 12)

**No fix was implemented.** Each item gives evidence, cause, impact and a recommended solution. Severity scale: **Critical** (data breach / money loss / total failure) · **High** (a core outcome can fail silently or is unproven) · **Medium** (degrades reliability or security posture) · **Low** (hygiene, small defect, dead code) · **Observation** (design fact the owner should know; not a defect).


| Severity | Count |
|---|---|
| Critical | **0** |
| High | **1** |
| Medium | **6** |
| Low | **6** |
| Observation | **6** |
| **Total** | **19** |

"0 Critical" (where shown) means none was found by reading code, policies, grants, function sources and advisors. It is not a penetration test, and the unverified areas at the end of this document remain open.

---

## High

### H-01 — B2B payment: only the successful capture has evidence; failure, cancel, abandon, duplicate and webhook paths are unproven
* **Evidence (LIVE-DB + CODE):** `new_supplier_payment_requests` has 10 rows, all `PAID` (Razorpay mode `test`, `signature_verified` true); `new_supplier_payment_history` 20 rows (10 CREATED `manufacturer_pay_now`, 10 PAID `checkout_verify`); no FAILED/CANCELLED row; `new_razorpay_webhook_events` 0 rows. The Edge Function `new-b2b-payments` (`verify`, `mark_failed`, `cancel`, `status`) is read and looks correct, but no recorded run exercised those branches.
* **Cause:** Only the happy path was run in Test Mode; the repository test script `supabase/tests/new_razorpay_b2b_payment_test.cjs` is documented but its non-happy branches have no recorded result.
* **Impact:** A manufacturer who closes the checkout, pays late, pays twice or whose payment is marked failed may see a wrong state, and the supplier may or may not be notified. Money-handling branches are unproven.
* **Recommended solution:** Run a Razorpay Test Mode matrix for B2B (failed card, user-cancel, delayed capture, duplicate verify, supplier cancel before pay, amount mismatch) and record results; do not describe B2B payments as verified beyond the successful capture until then.

---

## Medium

### M-01 — Taste-attribute screens depend on a table and an RPC that do not exist in the live database
* **Evidence (LIVE-DB + CODE):** `data/repositories/manufacturerSupabaseRepository.ts:565-610` (`submitTasteAttributes`, `fetchOwnTasteSubmissions`, `adminListTasteSubmissions`, `adminReviewTasteSubmission`) use `manufacturer_taste_attribute_submissions` and RPC `review_taste_attribute_submission`; `pg_class`/`pg_proc` return nothing for either; no SQL file in the repository creates them.
* **Cause:** Frontend written ahead of (or without) the migration.
* **Impact:** `taste-submissions` and `taste-approvals` fail with a database error if opened. `taste-submissions` has no navigation entry, so the failure is only reachable by URL; `taste-approvals` is linked from admin navigation only.
* **Recommended solution:** Either add the migration (table + RLS + RPC, reviewed by the owner) or remove the two screens and repository functions. No change was made in this audit.

### M-02 — Test payment data and its origin are not distinguishable from real business data
* **Evidence (LIVE-DB):** All 10 B2B payment requests are Test Mode; six are exactly ₹11; the amounts and the repo script `supabase/tests/new_razorpay_b2b_payment_test.cjs` (labelled E2E-PAY test data, with a cleanup script `new_razorpay_b2b_payment_cleanup.sql`) are consistent with test runs; the cleanup was not run. Related PO/shipment/invoice rows are part of the same live data set.
* **Cause:** Fixture data created in the production project without a marker column.
* **Impact:** Supplier receivables, manufacturer payment history and analytics include test amounts; a later switch to Live mode would mix test and real rows in reports.
* **Recommended solution:** Decide with the owner whether to keep or remove the fixtures; add a durable `is_test`/mode filter in analytics if they are kept. No data was changed.

### M-03 — No authenticated live session of the manufacturer role was run; most evidence is code reading, rolled-back SQL and unit tests
* **Evidence (NOT VERIFIED):** No credentials exist in this container; earlier reports document rolled-back SQL suites (MFG7–MFG16) and note that Edge Function, browser UI and native paths were blocked at the time; `supabase/NEW_MANUFACTURER_FINAL_REPORT.md` lists several screens as "NOT TESTED".
* **Cause:** Environment limitation plus no recorded browser run for most screens.
* **Impact:** Layout, navigation, loading/empty/error states, permission redirects and handler wiring of the 407 manufacturer handlers are unproven at runtime.
* **Recommended solution:** Run a scripted browser/device pass with a manufacturer fixture account and record screenshots/results per screen; start with Workflow, Production, Receiving and Pay Now.

### M-04 — Deployed webhook function has no source in the repository; its B2B behaviour is unknown
* **Evidence (CODE + LIVE-DB):** `new-razorpay-webhook` (v4, `verify_jwt` false) is deployed; no `supabase/functions/new-razorpay-webhook` directory exists; `new_razorpay_webhook_events` has 0 rows and 0 policies.
* **Cause:** Source removed from the repo while the deployed function was kept.
* **Impact:** Whether late or asynchronous B2B payment events are applied is unknown; the function cannot be reviewed or redeployed reproducibly.
* **Recommended solution:** Owner decision: restore the source to the repository and review it, or remove the deployed function. Nothing was changed.

### M-05 — Hard-coded and mock data is shown to manufacturers as if real
* **Evidence (CODE):** `app/manufacturer/profile.tsx:103-120` falls back to sample GSTIN `36AABCS1429B1Z5`, PAN `AABCS1429B`, FSSAI `13624012000481`, a Jeedimetla address, capacity "850 kg / shift" and "12 traditional regional pickles"; `settings.tsx` shows a hard-coded team (K. Narayana, R. Prasad, K. Madhavi), local-only toggles and `INITIAL_AUDIT_LOGS` (`data/mock/pickleData.ts:675`), and has a "Reset all prototype demo data" button (`resetDemoData`, `store/useAppStore.ts:1739`); `(tabs)/more.tsx:21,38` counts "open general complaints" from `INITIAL_MANUFACTURER_COMPLAINTS` (two invented complaints); `More` also defaults the status text to "Approved" when the profile is missing; `newCreateOpenRequest.tsx:27` prefills delivery location "Jeedimetla Plant, Hyderabad"; `newOutletOffers.tsx:37` hard-codes batch id `BATCH-2026-042`; `newCreateOpenRequest.tsx:53` and `newOpenRequests.tsx:23` fall back to the user id `mfg-demo-user` when no session user is loaded; `tools/notebook-digitization.tsx:623-627` offers a bundled demo ledger that is explicitly not stored as sales data.
* **Cause:** Prototype-era demo content left in screens that now sit on a live backend.
* **Impact:** A manufacturer with an incomplete profile sees credentials (GST/FSSAI/PAN) that are not theirs; the audit trail and complaint count on screen are not the real ones; the reset button can wipe local state. This conflicts with the project rule of no dummy data.
* **Recommended solution:** Show "Not provided" instead of sample values; read the audit trail from `manufacturer_audit_logs`; derive the complaint count from `new_taste_feedback`/real complaints; remove the demo-reset button and hard-coded defaults.

### M-06 — Shop-owner / outlet management runs on two code paths; the legacy one is device-local and the Supabase one is partly unreachable
* **Evidence (CODE + LIVE-DB):** `newIncomingShopRequests`, `newOutletOffers`, `newOutletDispatch`, `newOutletInvoices`, `newOutletAnalytics`, `newPickleOutletSales` use Zustand arrays (`outletRequests`, `outletOffers`, `outletOrders`, `outletShops`, init `[]`, persisted on the device) and never call Supabase; `newOutletInvoices` "Paid" only shows a toast; the Supabase-backed `newRegisteredShops` (`new_outlets`, 2 rows) and `newOutletOrders` (`new_outlet_orders`, 0 rows) are linked only from the unlinked hub `newPickleOutletSales`.
* **Cause:** Older local prototype kept after the Supabase shop-request flow (`newShopRequests`, `newShopOutletStock`) was added.
* **Impact:** If anyone opens the legacy screens by URL, data entered is stored only on that device and is lost on reinstall; the real outlet-orders screen is hidden from menus.
* **Recommended solution:** Delete the legacy screens/store arrays, or link `newRegisteredShops` and `newOutletOrders` from More and retire the local copies.

---

## Low

### L-01 — Excess table privileges for `authenticated` (TRUNCATE / TRIGGER / REFERENCES) on manufacturer tables
* **Evidence (LIVE-DB):** `information_schema.role_table_grants` shows `authenticated` holds TRUNCATE, TRIGGER and REFERENCES on 17 tables: `manufacturer_products`, `new_batch_ingredient_confirmations`, `new_batch_manual_confirmations`, `new_batch_packing`, `new_batch_packing_history`, `new_batch_publications`, `new_ingredient_aliases`, `new_manufacturer_pickle_preparation_steps`, `new_order_receipts`, `new_outlet_stock_ledger`, `new_outlet_stock_listings`, `new_product_price_history`, `new_production_drafts`, `new_quotation_versions`, `new_shop_owner_profiles`, `new_shop_request_items`, `new_shop_requests`. Same pattern as customer finding L-06.
* **Cause:** Default grants applied by table creation scripts.
* **Impact:** RLS does not constrain TRUNCATE. I did not test whether the API exposes it; the risk is unproven but the grant is unnecessary.
* **Recommended solution:** Revoke unneeded privileges in a reviewed migration (least privilege).

### L-02 — Admin screens inside `app/manufacturer` are not all covered by the client route guard
* **Evidence (CODE):** `ADMIN_ROUTES` in `services/newVerificationStatusRules.ts` contains only `admin-approvals` and `newAdminSupplierApprovals`; `newAdminProductMapping`, `newAdminOrderRouting`, `newAdminRecipeReview`, `newAdminAnalytics`, `newAdminBusinessReadiness`, `newAdminIngredientCategories` and `taste-approvals` open for any approved manufacturer by URL.
* **Cause:** Admin screens were placed in the manufacturer folder.
* **Impact:** UI shell is visible; data is protected server-side (LIVE-DB: the `new_admin_*` RPCs read call `is_super_admin()`; `new_admin_product_readiness`, `new_admin_recipe_queue`, `new_admin_template_set_validation` check admin). Result: cosmetic exposure, not data exposure.
* **Recommended solution:** Add the admin routes to `ADMIN_ROUTES` or move them under an admin folder.

### L-03 — Role/approval gate not demonstrated in `new_receive_goods` and `new_recipe_from_template`
* **Evidence (LIVE-DB):** The scanned lines of both function bodies show only a sign-in check (`auth.uid()` not null); `new_receive_goods` delegates to an inner call my scan did not resolve; writes are owned by the caller (`manufacturer_user_id = v_uid`).
* **Cause:** Gate may exist in the inner call or in table triggers; not proven.
* **Impact:** If no gate exists, a non-manufacturer account could create self-owned rows such as a recipe draft. I did not establish whether `new_receive_goods` rejects a PO the caller does not own; no cross-user effect was demonstrated.
* **Recommended solution:** Read the inner function and add an explicit approved-manufacturer check if absent; add a negative test.

### L-04 — Fourteen manufacturer-folder screens cannot be reached from any menu
* **Evidence (CODE):** Reachability computed from literal route strings (roots = tabs, layouts and non-screen files such as `services/newMfgStages.ts`, `newRoleNavigationRules.ts`): no inbound path for `complaints`, `newMonthlySalesPlanner`, `newPickleOutletSales`, `newRecipeDetails`, `taste-submissions`, `newAdminBusinessReadiness`, `newAdminIngredientCategories`; reachable only from the unlinked hub `newPickleOutletSales`: `newIncomingShopRequests`, `newLeftoverStock`, `newOutletDispatch`, `newOutletInvoices`, `newOutletOffers`, `newOutletOrders`, `newRegisteredShops` (the last two are Supabase-backed). `newAdminIngredientCategories` is not declared in the Stack.
* **Cause:** Features built but not linked after menu simplification.
* **Impact:** Unreachable by users; dead or hidden functionality; maintenance cost.
* **Recommended solution:** Link or remove.

### L-05 — Mock-data remnants in manufacturer-reachable code
* **Evidence (CODE):** `app/manufacturer/newCustomerOrders|newCustomerOrderDetails|newOutStockManagement` import `getProductImageSource` from `data/mock/images` (image mapping only); `store/useAppStore.ts:416` still initialises `supplierComparisons` with `INITIAL_SUPPLIER_COMPARISON` mock data; a search found no consumer of `supplierComparisons`; `INITIAL_NOTIFICATIONS` (`data/mock/pickleData.ts:808`, includes invented supplier notifications such as PO-2026-0084) is imported in the store but never used.
* **Cause:** Prototype state not removed.
* **Impact:** No user-visible fake data found; dead mock state adds confusion.
* **Recommended solution:** Move the image map out of `data/mock`; delete the unused store field.

### L-06 — Supabase Auth leaked-password protection is disabled and some functions have a mutable search_path
* **Evidence (LIVE-DB):** Advisor `auth_leaked_password_protection` WARN; `function_search_path_mutable` for `new_ist_today`, `new_slot_label`, `new_classify_taste_feedback`; `anon_security_definer_function_executable` for `new_catalog_price`, `new_get_delivery_slots` (customer-facing helpers).
* **Cause:** Dashboard setting and three functions without `SET search_path`.
* **Impact:** Weak-password hygiene; low-risk function-hijack surface. None of the manufacturer RPCs inspected had a mutable search_path.
* **Recommended solution:** Enable leaked-password protection; add `SET search_path` to the three functions.

---

## Observation

### O-01 — Any approved manufacturer can read all active supplier listings and godown records, including godown addresses
* **Evidence (LIVE-DB):** Policies `ingredients_market_read` on `new_supplier_ingredients` and `godowns_mfg_read` on `new_supplier_godowns`.
* **Impact:** By design for a marketplace; suppliers should know their godown address is visible to every approved manufacturer.
* **Recommended solution:** Confirm intent with the owner; the privacy migration `new_supplier_02_listing_privacy_policy.sql` was not applied (DOCUMENTED).

### O-02 — Several tables are empty, so large parts of the role have never run on live data
* **Evidence (LIVE-DB):** Rows: shop requests 0, outlet orders 0, outlet stock listings 0, batch cost statements 0, product cost inputs 0, price history 0, manufacturer bank details 0, order invoices 0, supplier invoice receipts 0.
* **Impact:** Shop-owner, costing and pricing features are untested on real rows.
* **Recommended solution:** Plan data-bearing tests before enabling these features.

### O-03 — All 56 recipe templates are VERIFIED but all 3 own recipes are DRAFT; production does not require recipe approval
* **Evidence (LIVE-DB + DOCUMENTED):** LIVE-DB template/recipe status; earlier requests removed recipe-approval blockers from production start (DOCUMENTED `new_MFG15`).
* **Impact:** Business rule decision recorded in earlier reports; noted so reviewers are not surprised.
* **Recommended solution:** None needed.

### O-04 — 148 SECURITY DEFINER functions are executable by `authenticated`; each must carry its own check
* **Evidence (LIVE-DB):** Advisor `authenticated_security_definer_function_executable` ×148. For ~100 manufacturer/supplier RPCs a source pattern scan found admin or approval helpers in about 40; the rest scope rows by `auth.uid()` ownership (not a vulnerability by itself).
* **Impact:** Correctness depends on every function body; see L-03.
* **Recommended solution:** Optional: add a CI test that calls every RPC as an unrelated user.

### O-05 — The `customer` route section is open to manufacturers
* **Evidence (CODE):** `resolveSectionAccess` always allows the customer section (same as customer observation O-05).
* **Impact:** A manufacturer account can also shop; intended.
* **Recommended solution:** None.

### O-06 — Product pricing source decision is still pending with the owner
* **Evidence (DOCUMENTED):** `docs/new_PRICING_ARCHITECTURE_REPORT.md`; the owner answered "Not yet" to Option A; 16 product prices unchanged.
* **Impact:** Manufacturer price publishing is only partially complete until decided.
* **Recommended solution:** Owner decision.

---

## Items the audit could not verify (not defects)

* Any authenticated browser or device session as a manufacturer (screen rendering, navigation, states).
* Native Android/iOS behaviour, push notifications and file pickers.
* Razorpay B2B failure/cancel/abandon/duplicate paths and webhook handling.
* Whether deployed Edge Function code equals the repository copy (not byte-compared); the webhook has no repository copy.
* Supabase Auth dashboard settings (email confirmation, rate limits, MFA).
* Re-execution of the SQL/Node suites in `supabase/tests/` (56 files plus a `shadow/` folder; the manufacturer- and supplier-related ones are listed in the testing audit) (their recorded results are DOCUMENTED, not re-run).
* Admin screens inside `app/manufacturer` (out of scope).
