# PicklePro · Supplier → Manufacturer workflow audit (22 stages) · NO intermediate approvals

Branch `claude/peaceful-bardeen-vt0dm8` · Supabase project `evinazsokefuaxxgrmob` · Razorpay Test Mode only.
Everything below was actually run unless it is marked BLOCKED or NOT RUN.

## 1. Direct answer

**Can the manufacturer complete the entire workflow from supplier material request to finished-goods inventory without unnecessary intermediate approvals?**

**YES at the database / RPC / RLS layer — demonstrated by 90 end-to-end tests that all passed** (real RPCs, triggers and RLS under simulated user JWTs, rolled back).

**NOT demonstrated, and so not claimed:**
- the Razorpay Checkout widget and the HMAC signature check inside the Edge Function (no Razorpay secrets, no access to Razorpay hosts in this environment) — **BLOCKED**;
- Edge Function HTTP calls and the logged-in UI against real data (no credentials, no network path to Supabase from the browser here) — **BLOCKED**.

**Two one-time administrator prerequisites remain. They are data prerequisites, not stage approvals, and are kept on purpose:**
1. **Lab validation + verification of a library recipe.** All 56 library recipes are still `DRAFT`. No real lab evidence exists, so no manufacturer can select a recipe in production yet. I did not invent evidence. An administrator must enter real shelf-life/maturation evidence and verify each recipe.
2. **Product-to-manufacturer assignment** (`new_admin_assign_product`). Kept because the brief says assignment validation must not be bypassed.

## 2. Per-stage table

| # | Stage | Frontend | Supabase backend | Approval gate present? | Test result | Final status |
|---|---|---|---|---|---|---|
| 1 | Supplier adds raw material | supplier listings screens | `new_supplier_ingredients`, `new_supplier_ingredient_guard`, category check | No | PASS (2 tests) | COMPLETE |
| 2 | Manufacturer sends material request | manufacturer request flow | `new_manufacturer_requirements` + `new_requirement_guard` | No | PASS (2) | COMPLETE |
| 3 | Supplier receives inquiry | supplier inbox | RLS on requirements | No | PASS (2) | COMPLETE |
| 4 | Existing Business Chat | existing chat screens | `new_business_conversations/messages` + RLS | No | PASS (3) | COMPLETE (DB layer; UI not run with real data) |
| 5 | Price agreement in chat | chat quotation card | `new_business_chat_quotations`, `new_quotation_guard/after`, `new_po_from_quotation` | **Manufacturer accepts the supplier's quote — this is the price agreement itself, not a stage approval.** Kept | PASS (4) | COMPLETE |
| 6 | Supplier enters amount with ATM-card icon | existing ATM icon | `new_b2b_payment_register` (service-role only), `new_b2b-payments` fn | No | PASS (3) | COMPLETE (DB layer) |
| 7 | Manufacturer receives request in same chat | existing chat | `chat_message_id` on the payment request | No | PASS (1) | COMPLETE |
| 8 | Razorpay Test Mode payment | existing payment UI | `new-b2b-payments`, `create-payment-order` | No | **NOT RUN** | **BLOCKED** (no Razorpay secrets or network) |
| 9 | Server-side signature verification, PAID only when verified | – | `new_b2b_payment_mark_paid` (service-role only); HMAC check is in the Edge Function; no webhook | No | DB layer PASS (8: wrong order id, wrong amount, idempotent, no downgrade, client cannot set PAID). **HMAC check itself NOT RUN** | PARTIAL (DB layer complete; signature check BLOCKED) |
| 10 | Supplier prepares and dispatches after verified payment | supplier order detail, deliveries | `new_ship_create`, `new_ship_advance` | **Found and removed:** a manual "Accept order for fulfilment" step | PASS (4) | COMPLETE |
| 11 | Supplier records delivery; no auto stock | deliveries screen | `new_ship_advance` → DELIVERED (proof required) | No | PASS (3) | COMPLETE |
| 12 | Manufacturer confirms actual quantity, records discrepancy | receiving screen | `new_receive_material` | No | PASS (5) | COMPLETE |
| 13 | Stock only after confirmed receipt; ledger formula | raw stock screens | `new_raw_material_lots/ledger`, append-only | No | PASS (7, incl. Closing = Opening + Receipts − Consumption + Adjustments) | COMPLETE |
| 14 | Select a verified recipe | recipe library → "Use this verified recipe" | `new_recipe_use_verified_template` (new) | **Found and removed:** copy → evidence → submit → admin review queue for lab-verified recipes | PASS (8) | COMPLETE (needs real lab data, see §1) |
| 15 | Validate ingredients vs stock; block only on real failure | production screen | `new_production_check` | No (message reworded; no approval wording) | PASS (5) | COMPLETE |
| 16 | Production: validate, create batch, record consumption atomically | production screen | `new_start_production` (advisory lock, FIFO consume) | No | PASS (6) | COMPLETE |
| 17 | Preservation and maturation; auto-unlock | maturation panel, QC screen | `new_preservation_add_observation` → `new_preservation_try_complete`; daily cron sweep | **Found and removed:** manual "Mark maturation complete" sign-off and manual "Send to QC" button | PASS (8) | COMPLETE |
| 18 | Quality and quantity recording | QC screen | `new_complete_production`, `new_qc_inspect` | **Kept:** mandatory final quality inspection (food safety) | PASS (5) | COMPLETE |
| 19 | Finished stock release | QC screen (existing two-step confirm) | release happens inside the passing QC inspection | **Kept:** only the final quality check; no second release approval | PASS (1) | COMPLETE |
| 20 | Finished goods receipt, no duplicates | – | `new_finished_batch_stock`, unique (batch, size) | No | PASS (4) | COMPLETE |
| 21 | Finished-goods inventory, separate from raw | finished stock screen | separate table; RLS | No | PASS (2) | COMPLETE |
| 22 | Profile → More → History | `newManufacturerReports` | History reads 11 RLS tables | No | PASS (2: all sources populated; other manufacturer sees none) | COMPLETE (DB sources; UI not run with real data) |

## 3. Test totals

| Suite | Result |
|---|---|
| **New** `supabase/tests/new_mfg8_no_approval_e2e_tests.sql` (22 stages + 9 no-approval tests + security), rolled back | **90 passed / 0 failed** (85 in the stage rows above + 4 NA9 "no approval status" checks + the rollback marker) |
| Regression `new_mfg7_e2e_tests.sql` (previous workflow suite) | 77 passed / 0 failed |
| `new_mfg7_all_templates_approval_test.sql` rewritten for the new path (validate → verify → assign → select → production check) for all 56 library recipes | 56 / 56 |
| Unit tests `tsx --test services/*.test.ts` | 484 passed / 1 runner mismatch (`newTasteMatcher.test.ts` uses `bun:test`; 19/19 under `bun test`). New `newNoIntermediateApprovals.test.ts`: 8/8 |
| `tsc --noEmit` | only the 3 pre-existing `@types/node` errors in `newRazorpayHelpers.ts`; test files omit node types (pre-existing) |
| UI render of the changed routes, 3 widths | 18 loads, 0 page errors, 0 overflow (unconfigured mode, no real data) |
| **BLOCKED / NOT RUN** | Razorpay Checkout; Edge Function HTTP + HMAC verification; authenticated UI with real data; a real recipe selection (needs real lab data) |

Failures along the way, all test-fixture mistakes and not product defects: an invalid ingredient category (`Oils`), a wrong `stock_status` case, a plpgsql variable named `stage` clashing with a column, and an expectation of 9 kg finished where the release correctly reported 8 kg (sum of released jars). Each was fixed in the test, then the whole suite was re-run.

### The 9 required no-approval tests

| # | Test | Result |
|---|---|---|
| 1 | Request leads to the next action without manual approval (NA1) | PASS |
| 2 | Payment verification makes supplier preparation available (NA2) | PASS |
| 3 | Supplier delivery makes manufacturer receiving available, no admin (NA3) | PASS |
| 4 | Receipt confirmation updates stock immediately (NA4) | PASS |
| 5 | Verified recipe selection starts ingredient validation directly (NA5, NA5b) | PASS |
| 6 | Passing validation starts production with no extra approval (NA6) | PASS |
| 7 | Maturation completion makes quality recording available (NA7 sweep, NA7b on-observation) | PASS |
| 8 | Passing the mandatory final quality check releases to finished stock in the same step (NA8) | PASS |
| 9 | No approval queue or waiting status exists in the workflow (NA9: no CHECK constraint contains PENDING_APPROVAL / APPROVAL_REQUIRED / AWAITING_APPROVAL; no row in such a state; no recipe left SUBMITTED) | PASS |

## 4. Unnecessary approval gates

**Found and removed or simplified**

| Gate | Where | Fix | Why it was safe |
|---|---|---|---|
| Supplier must press "Accept order for fulfilment" after payment | `new_supplier_confirm_po`, supplier order screens | Trigger `new_po_auto_accept_trg` sets `supplier_confirmed_at` when a PO becomes `CONFIRMED` (payment verified or credit granted). Accept buttons and the service method removed. | Payment verification and credit grant are the real conditions. `new_ship_create` still requires a CONFIRMED PO and the owning approved supplier. |
| Manual "Mark maturation complete" sign-off + "Send to QC" button | `new_preservation_complete`, `new_batch_ready_for_qc`, maturation panel, QC screen | `new_preservation_add_observation` completes maturation by itself when the maturity date has passed and an inspection is recorded; a daily pg_cron sweep (`new-preservation-autocomplete`) covers observations entered before maturity. Buttons removed. | The same two food-safety conditions (maturity date reached, ≥1 inspection) are enforced server-side; only the extra click is gone. |
| Recipe copy → evidence → submit → admin review queue, for lab-verified library recipes | `new_recipe_from_template`, `new_recipe_submit`, `new_recipe_review` | `new_recipe_use_verified_template`: for a `VERIFIED` template with lab evidence, assigned product and an approved manufacturer, creates the approved recipe + immutable snapshot immediately. Idempotent. | The lab validation and verification already happened once at template level. The per-manufacturer review added nothing for an unmodified verified recipe. |
| Production-check wording ("submit the recipe for approval first") | `new_production_check` | Reworded to "select a verified recipe"; logic unchanged | Wording only |

**Reviewed and deliberately kept (not stage approvals)**

| Item | Reason |
|---|---|
| Admin lab validation + verification of a library recipe (`new_admin_template_set_validation`, `new_recipe_template_verify`) | Food-safety data entry (shelf life, maturation, evidence). Happens once per recipe, not per batch. |
| Admin product assignment (`new_admin_assign_product`) | Explicitly required by the brief |
| Admin review of customised / unverified recipes (`new_recipe_submit` / `new_recipe_review`) | A changed formula is not lab-verified; this is outside the 22-stage path |
| Manufacturer accepting a supplier quotation | It is the price agreement that creates the PO |
| Final quality inspection + release | The one mandatory final check; passing it releases stock in the same step |
| `new_confirm_requirement_and_reserve_stock`, `new_accept_open_request_offer` | Supplier/manufacturer negotiation responses, not on the 22-stage chat→PO path |
| `new_cost_input_review`, `new_sales_verify` | Out of scope (finance / sales) |

**Left in place on purpose (dependency analysis)**
- `new_supplier_confirm_po`, `new_preservation_complete`, `new_batch_ready_for_qc` RPCs remain. Older tests and SQL reference them, and they are harmless: the first can never apply because the trigger has already set the value; the other two are still valid fallbacks. Nothing was dropped.
- The History filter label "Finished Approvals" (category `APPROVALS`) still reads as approval wording. It lists the final QC release record. Not renamed because `newManufacturerHistory.test.ts` pins it.

## 5. Files and database objects changed

**New**
- `supabase/new_mfg8_no_intermediate_approvals.sql` (migration, applied live as `new_mfg8_no_intermediate_approvals`)
- `supabase/tests/new_mfg8_no_approval_e2e_tests.sql`
- `services/newNoIntermediateApprovals.test.ts`
- `supabase/new_MFG8_WORKFLOW_AUDIT_REPORT.md`

**Changed**
- `app/supplier/newSupplierOrderDetail.tsx`, `app/supplier/(tabs)/orders.tsx`, `app/supplier/(tabs)/deliveries.tsx`
- `services/newSupplierOpsService.ts`, `services/newSupplierOpsRules.ts`, `services/newSupplierOpsRules.test.ts`
- `app/manufacturer/newRecipeTemplateDetails.tsx`, `services/newRecipeTemplateService.ts`
- `components/manufacturer/newBatchMaturationPanel.tsx`, `app/manufacturer/newQualityFinishedStock.tsx`
- `supabase/tests/new_mfg7_all_templates_approval_test.sql`, `supabase/tests/new_mfg7_e2e_tests.sql` (the maturation step now reflects automatic completion)

**Supabase (live)**
- Functions: `new_po_auto_accept` (new), `new_preservation_try_complete` (new, internal), `new_preservation_autocomplete_due` (new, internal), `new_recipe_use_verified_template` (new), `new_preservation_add_observation` (replaced), `new_production_check` (replaced; wording only).
- Trigger: `new_po_auto_accept_trg` on `new_purchase_orders`.
- Cron job: `new-preservation-autocomplete` (daily 00:10 UTC).
- **No tables, columns, enums, RLS policies or data were changed.** Live data was verified unchanged after the rolled-back test runs (0 recipes, 0 assignments, 0 validations, 56 DRAFT templates, 7 POs, 1 batch, no E2E fixture users).
- **No Edge Function changed → nothing to deploy.**

## 6. Security / RLS results (all tested)

- Authentication and ownership: another manufacturer cannot receive, produce, inspect or select a recipe for someone else's order or product; an attacker or customer cannot select a recipe or start production.
- Payment: `new_b2b_payment_register` and `new_b2b_payment_mark_paid` are service-role only; a supplier or manufacturer calling them is denied. The client cannot set a PO to PAID/CONFIRMED. Wrong order id or amount refused. Duplicate verification is idempotent. A late failure cannot downgrade a PAID payment.
- Stock: no direct balance overwrite; adjustments below zero refused; no negative lot anywhere; duplicate receipt refused; closing balance equals the ledger sum.
- Finished goods: duplicate release refused; unique (batch, size) enforced at table level; customer cannot read finished stock.
- New functions: `new_recipe_use_verified_template` executable by `authenticated` only (anon denied); the two preservation system functions are not executable by any user role.
- No service-role key or Razorpay secret in frontend code (asserted by unit test). No Express/Node backend. No webhook.

## 7. Remaining issues and external blockers

1. **BLOCKED — Razorpay Test Mode checkout and the server-side HMAC verification** need `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` and access to Razorpay hosts. Only the database layer behind the Edge Function was tested.
2. **BLOCKED — logged-in UI with real data and Edge Function HTTP paths**: no credentials, and the browser here cannot reach Supabase.
3. **Real lab data required** for the 56 library recipes before any production can start.
4. **Not deployed / not done by me:** the live `new-razorpay-webhook` Edge Function from the earlier task still exists (no delete tool); the earlier Edge Function code changes are still undeployed. This task changed no Edge Function.
5. Nothing here proves a Razorpay payment succeeds in Test Mode. This report does not say the app is production-ready.

## 8. Final statuses

COMPLETE: stages 1–7, 10–22. PARTIAL: stage 9 (DB layer complete, signature check blocked). BLOCKED: stage 8. FAILED: none. NOT IMPLEMENTED: none.
