# NEW_SUPPLIER_BUGS_AND_FINDINGS — Supplier Role Technical Audit (Section 12)

**No fix was implemented.** Each item gives evidence, cause, impact and a recommended solution. Severity scale: **Critical** (data breach / money loss / total failure) · **High** (a core outcome can fail silently or is unproven) · **Medium** (degrades reliability or security posture) · **Low** (hygiene, small defect, dead code) · **Observation** (design fact the owner should know; not a defect).


| Severity | Count |
|---|---|
| Critical | **0** |
| High | **1** |
| Medium | **4** |
| Low | **4** |
| Observation | **5** |
| **Total** | **14** |

"0 Critical" (where shown) means none was found by reading code, policies, grants, function sources and advisors. It is not a penetration test, and the unverified areas at the end of this document remain open.

---

## High

### H-01 — B2B payment: only the successful capture has evidence; failure, cancel, abandon, duplicate and webhook paths are unproven
* **Evidence (LIVE-DB + CODE):** 10 `new_supplier_payment_requests`, all PAID (`razorpay_mode` test, `signature_verified` true); 20 history rows; no FAILED/CANCELLED row; `new_razorpay_webhook_events` 0 rows. `new-b2b-payments` actions `create`, `cancel`, `status` (used by the supplier) were read but only the success path was exercised.
* **Cause:** Only the happy path was run in Test Mode.
* **Impact:** A supplier who cancels a request, or a manufacturer who abandons or double-pays, may see an unexpected state; the supplier cannot tell from the data whether those branches work.
* **Recommended solution:** Run and record a Test Mode matrix (cancel before pay, expired order, duplicate verify, amount mismatch, late capture) and the webhook; until then describe B2B payments as verified only for a successful capture. (Same item as manufacturer H-01.)

---

## Medium

### M-01 — Every approved manufacturer can read all active supplier listings and godown records, including godown address, contact person and phone
* **Evidence (LIVE-DB):** Policies `ingredients_market_read` (`is_active AND is_approved_manufacturer()`) on `new_supplier_ingredients` and `godowns_mfg_read` on `new_supplier_godowns`; `new_supplier_godowns` columns include `address`, `contact_person`, `contact_number`, `registration_details`, `photo_paths`. The drafted privacy migration `new_supplier_02_listing_privacy_policy.sql` is not applied (DOCUMENTED) and a test file `new_supplier_03_listing_privacy_tests.sql` exists.
* **Cause:** Marketplace visibility chosen first; restriction migration not applied.
* **Impact:** A supplier's contact number and warehouse address are visible to every approved manufacturer before any business relationship exists.
* **Recommended solution:** Owner decision: apply a reviewed privacy migration (expose contact/address only after an accepted quotation or PO) or confirm the open marketplace intentionally.

### M-02 — No authenticated live session of the supplier role was run; most evidence is code reading, rolled-back SQL and unit tests
* **Evidence (NOT VERIFIED):** No credentials in this container. `docs/new_SUPPLIER_VISUAL_TEST_REPORT.md` (2026-12-19) rendered supplier screens read-only in a browser; populated detail screens were "blocked by business data" at that time and Android was not tested; payments were postponed.
* **Cause:** Environment limitation; business data now exists but the browser pass was not repeated.
* **Impact:** Layout, states, permission redirects and the 94 supplier handlers are unproven at runtime today.
* **Recommended solution:** Repeat the browser pass with a supplier fixture account now that POs, shipments and invoices exist; record screenshots per screen; add a phone run.

### M-03 — Test payment and fixture data cannot be told apart from real business data
* **Evidence (LIVE-DB):** All 10 B2B payments are Test Mode (six are exactly ₹11); data matches the repository script `supabase/tests/new_razorpay_b2b_payment_test.cjs` (E2E-PAY labelled); cleanup script not run. Supplier receivables (11 invoices ISSUED) and analytics include these rows.
* **Cause:** Fixtures created in the production project without a marker.
* **Impact:** Revenue, receivables and analytics shown to suppliers include test amounts; a later switch to Live mixes test and real rows.
* **Recommended solution:** Owner decision: keep with a durable test marker or remove with the cleanup script; do not change data without approval.

### M-04 — Deployed webhook function has no source in the repository; B2B behaviour unknown
* **Evidence (CODE + LIVE-DB):** `new-razorpay-webhook` (v4, `verify_jwt` false) is deployed; no source directory in `supabase/functions`; `new_razorpay_webhook_events` has 0 rows and 0 policies.
* **Cause:** Source removed while the deployed function remains.
* **Impact:** Late or asynchronous payment events for supplier payment requests may or may not be applied; cannot be reviewed or redeployed reproducibly.
* **Recommended solution:** Owner decision: restore source and review, or remove the function.

---

## Low

### L-01 — Excess table privileges for `authenticated` on a table the supplier shares
* **Evidence (LIVE-DB):** `new_quotation_versions` (read by suppliers in negotiation) carries TRUNCATE/TRIGGER/REFERENCES for `authenticated`; the other supplier tables checked (`new_shipments`, `new_purchase_orders`, `new_supplier_invoices`, `new_supplier_payment_*`, `supplier_profiles`, `supplier_documents`, godowns, ingredients) carry only the privileges they need.
* **Cause:** Default grants.
* **Impact:** RLS does not govern TRUNCATE; not tested for exposure.
* **Recommended solution:** Revoke in a reviewed migration.

### L-02 — Legacy alias routes and one screen without any navigation entry
* **Evidence (CODE):** 10 files are 3–7 line re-exports; `newIncomingRequestDetails` has no inbound navigation (reachability from literal routes and alias re-exports); `dispatch/[id]`, `publish-raw-material`, `quotation/[id]`, `quality-certificates/[id]` are only reachable by old links.
* **Cause:** Refactoring kept old URLs.
* **Impact:** Maintenance noise; a dead screen.
* **Recommended solution:** Remove after confirming no external link uses them.

### L-03 — Unused mock state remains in the shared store
* **Evidence (CODE):** `INITIAL_NOTIFICATIONS` (`data/mock/pickleData.ts:808`, invented supplier notifications such as PO-2026-0084) is imported by `store/useAppStore.ts:14` and never used; `supplierComparisons` is initialised from `INITIAL_SUPPLIER_COMPARISON` (store line 416) with no consumer. No supplier screen reads a mock array (search of `app/supplier`).
* **Cause:** Prototype leftovers.
* **Impact:** No user-visible fake data found for suppliers.
* **Recommended solution:** Delete the unused imports and fields.

### L-04 — Supabase Auth leaked-password protection is disabled; three functions have a mutable search_path
* **Evidence (LIVE-DB):** Advisors `auth_leaked_password_protection`; `function_search_path_mutable` for `new_ist_today`, `new_slot_label`, `new_classify_taste_feedback` (not supplier functions).
* **Cause:** Dashboard setting; three functions lack `SET search_path`.
* **Impact:** Weak-password hygiene; low-risk.
* **Recommended solution:** Enable the setting; add `SET search_path`.

---

## Observation

### O-01 — Purchase orders no longer need a supplier "accept" step
* **Evidence (CODE + LIVE-DB):** Trigger `new_po_auto_accept` stamps `supplier_confirmed_at` when a PO becomes CONFIRMED (after verified payment); `newSupplierOpsRules.ts` buckets: NEW (awaiting payment) → CONFIRMED → PREPARING → COMPLETED; a "Decline order" button remains.
* **Impact:** Business rule recorded in earlier reports; suppliers see POs only after payment is verified.
* **Recommended solution:** None.

### O-02 — Edge Function `new-procurement` supplier actions are deployed but not called by the app
* **Evidence (CODE):** `supplier_requests`, `supplier_inbox`, `respond_request` exist in `supabase/functions/new-procurement`; a search of `app`, `components`, `services` found no caller (the supplier app uses `new-supplier-hub` and RPCs instead).
* **Impact:** Dead server surface (still gated to approved suppliers).
* **Recommended solution:** Remove or document.

### O-03 — Large parts of the supplier module have never run on live rows
* **Evidence (LIVE-DB):** `new_supplier_invoice_receipts` 0 rows; one godown only; one supplier profile in DRAFT; 1 open-request offer never accepted.
* **Impact:** Receipt recording, multi-godown transfers and offer acceptance are untested on live data.
* **Recommended solution:** Plan data-bearing tests.

### O-04 — 148 SECURITY DEFINER functions are executable by `authenticated`; each must carry its own check
* **Evidence (LIVE-DB):** Advisor ×148. The 16 supplier-module RPCs read all are SECURITY DEFINER with no anon EXECUTE; 12 have an approval helper found by pattern scan; the other four are admin-checked or ownership-scoped (`admin_set_supplier_document_status`, `new_chat_unread_total`, `new_supplier_set_min_order`, `submit_supplier_application`).
* **Impact:** Correctness depends on every function body.
* **Recommended solution:** Optional CI test calling each RPC as an unrelated user.

### O-05 — Quality screen shows only uploaded documents
* **Evidence (CODE):** `newSupplierQuality.tsx` header: inspection records are shown only if they exist; earlier invented sample records were removed.
* **Impact:** A supplier cannot record inspection results in the app; only documents.
* **Recommended solution:** Product decision.

---

## Items the audit could not verify (not defects)

* Any authenticated browser or device session as a supplier (screen rendering, navigation, states).
* Native Android/iOS behaviour, camera/file pickers and push notifications.
* Razorpay B2B failure/cancel/abandon/duplicate paths and webhook handling.
* Whether deployed Edge Function code equals the repository copy (not byte-compared); the webhook has no repository copy.
* Supabase Auth dashboard settings (email confirmation, rate limits, MFA).
* Re-execution of the supplier SQL/Node suites in `supabase/tests/` (their recorded results are DOCUMENTED, not re-run).
* Supplier admin approval flow (admin role, out of scope).
