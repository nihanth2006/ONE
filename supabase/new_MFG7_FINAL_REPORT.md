# PicklePro Manufacturer 7-Step Redesign — Final Report

Branch `claude/peaceful-bardeen-vt0dm8`. Live Supabase project `evinazsokefuaxxgrmob`.
Only things that were actually run are listed as passed. Anything not run is listed under **Not tested**.

## 1. Verification actually performed

| Check | Result |
|---|---|
| DB end-to-end suite `supabase/tests/new_mfg7_e2e_tests.sql` against the live DB (rolled back; live data confirmed unchanged afterwards) | **77 / 77 passed** (first runs failed on fixture bugs and one real ordering issue, fixed and re-run) |
| Unit tests `tsx --test services/*.test.ts` | **465 pass / 12 fail.** The same 12 fail on the original commit `5211c8f` (missing files such as `get-b2b-payment-data`, `new_phase4b_function_security.sql`, LFS image stubs). **0 new failures** |
| New/updated unit tests | workflow rules 19, production-start rules 6, history builder 5, palette/contrast 6 |
| `tsc --noEmit` | No errors in any file I touched. Pre-existing: `newRazorpayHelpers.ts` (3, missing `@types/node`), `newManufacturerReports.tsx` (2, `Burgundy.deepGreen`), `*.test.ts` type-lib noise |
| `expo export --platform web` | Builds |
| Playwright screenshots (public screens only) | Login, register, splash, language, role-select at phone / tablet / desktop widths reviewed visually |

## 2. Not tested (be aware)

* **No authenticated screen was rendered.** No user credentials exist in this environment, so the manufacturer, customer, supplier and admin screens were never opened. The recolour of ~135 files is verified by typecheck, unit tests and a token audit, not by eye. Expect to find some light-on-light text or oversized orange panels on authenticated screens; the fixes are the same as those made on role-select.
* **Razorpay Checkout and the Edge Function HTTP path** (`new-b2b-payments`) were not run: they need a user JWT and the Razorpay secrets. The DB layer behind it was tested.
* Native iOS/Android builds, Business Chat UI and the ATM-card icon wiring were not run.
* Hover / focus / transition behaviour is written for web and was not exercised in a browser with a pointer.

## 3. Phase by phase

**Phase 1 – Audit.** `supabase/new_MFG7_PHASE1_AUDIT.md`. Key finding: migration `new_start_production_direct_verify.sql` had removed the verified-recipe and assignment gates. Live batch `PB-261221-1017` has no recipe/snapshot, 0 consumed lines, 0 maturation days.

**Phase 2 – Seven-step board.** Exactly 7 steps, 6 statuses, blockers with reasons, "Do this next". History is not a step. DB: `new_manufacturer_dashboard()` extended additively (`new_mfg7_01`). Files: `newManufacturerWorkflowRules/Service(.test).ts`, `newWorkflow.tsx`, title renames.

**Phase 3 – Procurement & payment.** Edge Function reviewed in full: server-side HMAC verification, Razorpay order/amount/currency re-check, buyer ownership, one active request per PO, idempotent mark-paid, no webhooks. DB layer tested (wrong order id, wrong amount, repeat verification, late failure cannot downgrade PAID, client cannot flip PAID, dispatch needs a reference, dispatch adds no stock). **Deviation:** the payable amount is bound to the PO total rather than typed freely by the supplier.

**Phase 4 – Receiving.** Tested: over-ordered, empty, duplicate, discrepancy-without-reason, other manufacturer refused; only the 18 KG actually received entered stock. Receiving date is server time (`received_at`). Dispatched quantity is not tracked on the PO.

**Phase 5 – Raw stock.** Append-only ledger tested: no direct balance overwrite, no negative stock, adjustments need a reason, RLS isolation between manufacturers.

**Phase 6 – Recipe & ingredient validation.** Migration `new_mfg7_02` / `new_mfg7_03`: `new_production_check` returns every blocker plus required-vs-available lines. Tested: no recipe blocks, unassigned blocks, manufacturer cannot approve own recipe, admin approval stores a snapshot, 100 KG → AVAILABLE, 200 KG → INSUFFICIENT. UI: Start Batch now shows the server's Ingredient Validation table and errors and blocks start until the server check passes. `newPurchaseOrderLifecycleService` no longer marks recipe selection complete just because stock exists.

**Phase 7 – Production.** `new_start_production` is atomic (batch + FIFO lot consumption + ledger in one transaction), serialised, duplicate-batch guarded (checked before stock). Tested: oil 18→3 and salt 5→3, failed start leaves no batch and no movement, outsiders refused, eligible date = start + maturation days.

**Phase 8 – Preservation, QC, finished goods.** Tested: early completion refused, completion needs an observation, send-to-QC needs sign-off, QC maths (finished = produced − wasted; 100 kg of jars refused against 95 kg), scores < 3 cannot be approved, approval releases 90 jars, duplicate release refused, unique (batch, size) at table level, customers cannot read finished-stock tables. UI: finished-quantity summary, jar total check, two-step "Approve & Release Finished Stock".

**Phase 9 – History.** 13 categories (requests, payment requests, Razorpay payments, dispatch, orders/deliveries, receiving, stock ledger, recipes, production, preservation, quality, finished approvals, finished receipts) built from RLS-protected tables; partial load failures are shown, never hidden. No new DB objects.

**Phase 10 – Testing.** See section 1.

## 4. UI redesign – Glossy White & Orange

* Single source of truth `constants/newGlossyTheme.ts`; `newTheme`, `newGlassSystem`, `theme`, `newCustomerRoyalTheme` alias it, so existing token names now resolve to white / `#FF7900` / neutrals.
* Context-aware recolour of 135 files (text → contrast-safe values, fills/borders → orange or neutral ramps). Audit afterwards: the only off-palette colours left are in three pickle/jar/workflow **artwork** files, intentionally untouched.
* White glass top bar, white glass bottom bars with an orange active item and indicator, orange primary buttons with glow, white/orange-border secondary buttons, white inputs with orange focus ring, one shared glossy background replacing three per-role illustration canvases, gold/green ornate frame removed from login/register, hover lift on pressable cards, status badges now carry icons.
* PDF invoice and Razorpay checkout accent recoloured; no business logic changed.

**Contrast (measured):** `#17232D` on white 15.97:1; `#64748B` 4.76:1; `#B84F00` (orange text) 5.05:1; dark label on `#FF7900` 6.07:1. **White on `#FF7900` is 2.63:1 and white on `#E56A00` is 3.28:1: below AA for small text.** The spec asks for white labels on orange; labels are bold ≥ 14px on the darker gradient end. Status is not conveyed by colour alone (no red/green): errors are charcoal with a stronger border, plus icon and text.

## 5. Open issues and decisions for you

1. **Production is blocked on live data by design:** 0 verified recipes (56 templates are DRAFT) and 0 product assignments. An admin must validate recipes and assign products.
2. Live legacy batch `PB-261221-1017` has no recipe and NULL shelf life, so it can only be rejected / needs-review, not approved.
3. **Webhook residue left untouched** (violates "no webhooks"): Edge Function `new-razorpay-webhook`, table `new_razorpay_webhook_events`, `RAZORPAY_WEBHOOK_SECRET` in `.env.example`. Removing them is a separate, riskier change; say the word.
4. `supabase/tests/new_direct_verify_mapping_auth_tests.sql` and one source-reading test assert the removed direct-verify behaviour and are superseded.
5. 191 image files show as modified: Git LFS pointer stubs that predate this work. They were deliberately **not** committed.
6. Visually QA the authenticated screens; see section 2.
