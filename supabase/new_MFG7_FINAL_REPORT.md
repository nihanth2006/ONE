# PicklePro Manufacturer 7-Step Redesign — Final Report (rev 2: pre-production verification)

Branch `claude/peaceful-bardeen-vt0dm8`. Live Supabase project `evinazsokefuaxxgrmob`.
Only things that were actually run are listed as passed. Everything that could not be run is listed under **Not tested / blocked**.

## 0. Verdict

**I cannot confirm "production-ready".** The code, database logic and UI are in good shape and every check that could run here passes,
but four production gates are open (section 4): live Razorpay Test Mode checkout was never run, real lab-validated recipe
values do not exist yet, the redesigned screens were never seen with real data/credentials, and the Edge Function code changes
(including the webhook removal) have not been deployed. Details and owners are in section 4.

## 1. What was actually run (this revision)

| Check | Result |
|---|---|
| DB E2E suite `supabase/tests/new_mfg7_e2e_tests.sql` (rolled back) | **77 / 77** (last run before this revision; no DB object has changed since) |
| **NEW** all-templates pipeline `supabase/tests/new_mfg7_all_templates_approval_test.sql` (rolled back, live data re-checked unchanged afterwards: 0 recipes, 0 assignments, 0 validations, 56 DRAFT templates) | **56 / 56** templates went validate -> verify -> manufacturer copies to recipe -> evidence -> submit -> super admin approves -> super admin assigns product -> `new_production_check` reports no recipe/assignment blocker. 56 recipes approved, 56 products assigned inside the transaction |
| Unit tests `tsx --test services/*.test.ts` | **476 pass / 1 fail** (was 465 / 12). The 1 "failure" is `newTasteMatcher.test.ts`, written for `bun:test`; `bun test services/newTasteMatcher.test.ts` = **19 pass / 0 fail** |
| `tsc --noEmit` (non-test files) | 3 pre-existing errors, all `services/newRazorpayHelpers.ts` (missing `@types/node`). The 2 `Burgundy.deepGreen` errors were fixed |
| Logged-in screen audit (see 2) | 426 page loads, 0 load failures, 0 page errors, **0 horizontal overflow** |
| `expo export --platform web` | Builds |

## 2. Item 1 & 2 — logged-in screens, contrast, layout

**How it was done (and its limit).** There are no real credentials here, so the app was exported for web with no Supabase configuration and
the persisted Zustand session was seeded in the browser for each role (customer, shop owner, supplier, manufacturer, admin). This renders
every logged-in screen's real layout, theme and empty/error states, but **with no live data** (screens show "Backend is not configured"
or empty lists). It is a layout/contrast audit, not a data test.

* Coverage: **142 routes x 3 viewports (phone 390, tablet 820, desktop 1366) = 426 loads**: 75 customer, 33 shop-owner, 102 supplier, 180 manufacturer, 36 admin.
* Automated check per page: computed text colour vs effective background (including gradient stops), horizontal overflow, share of viewport filled with solid orange, page errors. Screenshots reviewed by eye for a sample of ~15 screens.
* **Defects found and fixed:** brand name invisible in every header (`BrandMark` still used white "light" text on the new white bars); orange-on-white text everywhere (headings, kickers, prices — theme tokens used as text colours resolved to `#FF7900`, 2.5:1); manufacturer status text; customer home greeting and shop-owner hero invisible (white on white gradient); Explore header was a solid orange slab and the carousel sat on a red curtain image (replaced by a white/soft-orange stage; the image file is untouched); cart/checkout/payment footers were orange bars holding orange buttons (now white); admin approvals hero gradient ran to charcoal (now orange only); light-tint text on orange bands made solid white.
* **Result after fixes:** orange-on-white text (previously ~600 samples) is gone from the audit except 3 decorative cases; no white-on-white text remains except icon glyphs; no page overflows at any width.
* **Remaining, not fixed:**
  * **White text on brand orange `#FF7900` is 2.63:1** (below WCAG AA). 528 samples (buttons, badges, step circles, orange cards). This is what the spec requires (white label on orange); the alternative is dark text on orange (6.07:1) or a darker orange, which is a design decision for you.
  * ~45 pages still carry a few small low-contrast items (e.g. 12px slate on the soft-orange wash is 4.39:1, light-orange kicker text on an orange hero, splash timer text). Marginal, listed by the audit script, not fixed.
  * **Tablet and desktop render the app as a centred phone-width column** (existing design). No overflow, but there is no true multi-column desktop layout.
  * Charts, modals/popups opened by interaction, loading skeletons and hover/animation states were not exercised.
  * Real-data rendering (long names, many rows) was not seen.

## 3. Items 3–8

**3. The 191 "LFS image" files — verified; my earlier explanation was wrong.** All 191 working-tree files are byte-identical to the blobs committed in `5211c8f` (176 PNG, 14 JPG, 1 WebP; all decode). They only show as "modified" because `.gitattributes` routes `*.png/*.jpg/*.webp` through the Git LFS clean filter while the original commit stored them as raw blobs, so git computes a different (pointer) hash. They are **not** stubs and the artwork is intact. They were deliberately not committed (committing would rewrite 191 blobs into LFS pointers whose objects were never uploaded). Fix if you want a clean status: either `git lfs migrate import` them properly, or remove the LFS rule for existing paths. Not done without your decision.

**4. Razorpay checkout and payment — NOT tested live.** Blocked here: the sandbox cannot reach `*.supabase.co` or Razorpay hosts, has no Razorpay secrets and no user JWT or test-user password. Run `supabase/tests/new_razorpay_b2b_payment_test.cjs` and `new_razorpay_customer_payment_test.cjs` (they need `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `TEST_PASSWORD`). What *was* verified: the database rules behind payments (wrong order id, wrong amount, repeat verification, late failure cannot downgrade PAID, client cannot write PAID, one active request per PO, 77-test suite) and that payment-confirming RPCs are executable by `service_role` only (checked against the live grants: `anon` and `authenticated` = false for `new_mark_order_paid`, `new_b2b_payment_mark_paid`, `new_b2b_payment_register`, `new_claim_refund`, `new_record_refund_result`).

**5. Webhook files — removed from the repo.** The live `new_razorpay_webhook_events` table had **0 rows** (never received an event) and the repo's own architecture tests already stated "No Razorpay webhook Edge Function may exist". Removed: `supabase/functions/new-razorpay-webhook/`, `verifyWebhookSignature`, its deploy lines in the GitHub workflow and `scripts/deploy-supabase-edge-functions.sh`, `RAZORPAY_WEBHOOK_SECRET` in `.env.example`, and the tests that required it. One functional consequence was handled: refunds that Razorpay leaves `PROCESSING` used to be finalised by the webhook; `processPendingRefundsForOrder` now also picks up `PROCESSING` refunds so an admin "retry refunds" re-reads the provider refund (`new_claim_refund` only re-claims a refund stuck > 10 minutes, so a fresh one is skipped safely).
**Not done (needs you):** (a) the function is **still deployed live** (`new-razorpay-webhook`, `verify_jwt=false`, no secret configured so it answers 503) — I have no tool to delete an Edge Function: run `supabase functions delete new-razorpay-webhook --project-ref evinazsokefuaxxgrmob`; (b) the empty table `new_razorpay_webhook_events` and the `p_webhook_event_id` columns/params in the DB were left (schema change, no data); (c) the changed shared code (`newRazorpay.ts`, `check-payment-status`) is **not deployed**.

**6. The 12 unit-test failures — resolved.** Eleven tests asserted an architecture that no longer exists (nine "Razorpay functions" such as `get-b2b-payment-data`, `verify-b2b-payment`, deleted SQL files `new_automatic_order_routing_migration.sql` / `new_phase4b_function_security.sql`, old helper names, an old Start-Batch screen, `app.json` splash key). They were rewritten to assert the equivalent *current* contract (the 4 live payment functions, the SQL files that now hold those grants, `verifyCheckoutSignature`, current screen headings, the `expo-splash-screen` plugin). The 12th is a runner mismatch (`bun:test`), passes under `bun test`. Rewriting changed expectations, so these tests now guard the current design rather than the historical one. Also fixed: the webhook-absence assertions pointed at a directory name (`razorpay-webhook`) that never existed; they now point at `new-razorpay-webhook`.

**7. 56 recipes approved and products assigned through the admin path — verified at the database layer only.** All 56 templates complete the pipeline in a rolled-back transaction (section 1). **Not verified:** the admin screens (`newRecipeTemplates`, `newAdminRecipeReview`, `newAdminProductMapping`) were rendered only in their empty state, and no recipe was approved in production. An approval needs a validated shelf life and maturation period **with an evidence reference (≥ 10 characters) and a named validator**; the test used "TEST evidence (rolled back)" strings that were never stored. I will not invent lab values: an administrator must enter real ones.

**8. Complete end-to-end test.** The database-level end-to-end (77 + 56 checks) passed. A full application end-to-end (UI -> Edge Function -> Razorpay -> DB with a real login) was **not possible** here and has not been run.

## 4. Open gates before calling it production-ready (owner: you unless stated)

1. **Razorpay Test Mode**: run the two live payment test scripts and one manual Checkout in a real browser/device. (blocked here)
2. **Deploy** the changed Edge Function code and **delete** the live `new-razorpay-webhook` function (commands in 3.5). (needs your authorisation/credentials)
3. **Real recipe data**: validated shelf life/maturation + evidence for each of the 56 templates, then approve and assign. Until then no real batch can start (by design). Live legacy batch `PB-261221-1017` has no recipe and NULL shelf life.
4. **Authenticated visual QA** on a device with real data (section 2 limits). Decide the white-on-orange contrast question (2.63:1).
5. Decide the 191-image LFS question (3.3).

## 5. Phase summary (unchanged results from rev 1)

* **Phase 1 audit**: `new_MFG7_PHASE1_AUDIT.md`. **Phase 2**: exactly 7 steps, 6 statuses, real counters, blockers with reasons; `new_mfg7_01_dashboard_steps.sql`.
* **Phases 3–5** procurement/payment, receiving, raw stock: Edge Function reviewed (server-side HMAC, order/amount/currency re-check, buyer ownership, idempotent, one active request per PO); ledger append-only, no negative stock. Deviations: payable amount is bound to the PO total; receiving date is server time; dispatched quantity is not tracked on the PO.
* **Phases 6–8** recipe gate, production, preservation, QC: `new_mfg7_02`/`03` (`new_production_check`, atomic FIFO consumption, duplicate-batch guard, QC maths, release once). UI shows the server's ingredient validation and blocks Start Batch until it passes.
* **Phase 9** history: 13 categories from RLS-protected tables, partial failures shown. **Phase 10** testing: this report.
* **UI redesign**: single theme `constants/newGlossyTheme.ts`; 135 files recoloured; white glass bars, orange primary buttons, orange focus rings. Pickle/jar artwork files (`exploreCarouselEngine.ts`, `HangingPickleJar.tsx`, `newWorkflowIllustrations.tsx`, 355 literals) intentionally keep their own colours; product photography/banners are untouched.
