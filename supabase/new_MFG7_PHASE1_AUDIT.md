# PicklePro Manufacturer — 7-Step Redesign: Phase 1 Audit

Read-only audit. Repo branch `claude/peaceful-bardeen-vt0dm8`; live Supabase project `evinazsokefuaxxgrmob`
(queried 2026-12-21). Nothing was changed while auditing.

## 1. Headline findings

1. **A 7-step workflow already exists** and is the app's Workflow tab (`app/manufacturer/(tabs)/newWorkflow.tsx`)
   plus a "Continue your workflow" card on Home (`(tabs)/index.tsx`). There is no 8-step or duplicate dashboard left.
2. **Step names differ from the new spec** in steps 1, 4 and 7 (and step 1's scope):
   `Supplier Request`, `Select Pickle Recipe`, `Quality Check & Finished Stock` → must become
   `Supplier Hub & Procurement`, `Recipe & Ingredient Validation`, `Quality Control & Finished Goods`.
3. **Step status is derived by heuristics, not by the backend operation that should complete it**
   (`services/newManufacturerWorkflowRules.ts`). Examples:
   - Step 1 is "Completed" as soon as a PO exists, even if payment/dispatch has not happened.
   - Step 4 is "Completed" when `verifiedBatchesCount > 0` (`newBatchService.fetchAllBatches()`), i.e. it is not tied to a verified recipe or an ingredient check.
   - Step 5/6 completion is inferred from batch status counts only.
   - Status vocabulary has `Ready to Start` / `Waiting for Approval`; the spec asks for Not Started / Pending / In Progress / Action Required / Completed / Blocked.
4. **The data feeding the dashboard is partly legacy.** `fetchManufacturerWorkflowOverview` mixes
   `new_manufacturer_dashboard` (live, good) with `fetchManufacturerAnalyticsDashboard`, `newBatchService`,
   `newPhase1InventoryService`, `newSupplierHubService`. The RPC does not expose pending payments, paid-awaiting-dispatch,
   deliveries awaiting receiving, approved recipes or preserving counts in step-specific form.
5. **The backend is largely built and live** (see §3). Receiving, ledger, preservation, QC and FIFO stock are RPC-based and atomic. Two serious problems on the production path:
   - **Production bypasses the recipe and assignment gates (CRITICAL, contradicts spec Parts 6, 7, 13).** Migration `new_start_production_direct_verify.sql` (live) removed the "approved recipe required" and "product assigned to this manufacturer" checks.
     `new_production_check` returns `ok: true` with no requirements when no approved recipe exists, and `new_start_production` then creates a batch with `recipe_id = NULL`, no recipe snapshot, **no ingredient consumption**, and `maturation_days = 0`.
     The one live batch (`PB-261221-1017`) is exactly that: no recipe, no snapshot, 0 consumed lines, 0-day maturation, already `QC_PENDING`. So the live stock ledger and the batch history are not connected for it.
   - **0 verified recipes.** `new_recipe_templates` has all 56 pickles but every row is `DRAFT` with `shelf_life_status = maturation_status = PENDING_VALIDATION`; `new_recipes` (manufacturer recipe) has 0 rows. Quantities, maturation and shelf life must not be invented — an admin must validate them. `new_product_manufacturer_map` and `manufacturer_products` are also empty (0 assignments).
   - Consequence: restoring the gates (Phase 6) will block all production until recipes are verified and products assigned. That is the spec's intent but it is a business decision, so I have **not** changed it yet.
6. **Payments**: the chat ATM-card flow already exists end to end (`newBusinessChatWorkspace` → `newSupplierPaymentRequestModal` →
   `new-b2b-payments` Edge Function: `create`, `checkout_config`, `verify`, `mark_failed`, `status`, `cancel`, `pay_now`; DB `new_b2b_payment_*`).
   Live: 6 payment requests, all `PAID`, `razorpay_mode = test`, `razorpay_signature_verified = true`, each with a payment id.
   The function does not use webhook events (`p_webhook_event_id` is always null).
7. **Webhook residue (not touched, flagged):** an Edge Function `new-razorpay-webhook` (verify_jwt = false, customer module),
   table `new_razorpay_webhook_events`, and `RAZORPAY_WEBHOOK_SECRET` in `.env.example` exist from the earlier customer phase.
   The manufacturer/B2B path does not use them. They conflict with a "no webhook anywhere" reading of the spec, so I did **not** modify or remove them (customer module). Say if you want them decommissioned.
8. **History** already lives at Manufacturer → More → "History & Business Reports" (`newManufacturerReports.tsx`) with 7 categories
   (REQUESTS, RECEIVING, RAW, PRODUCTION, PRESERVATION, QC, FINISHED). The spec's 13 categories add payments, dispatch/delivery, recipe history; not yet present.
9. **Unit tests**: baseline was 198 run / 157 pass / 41 fail before any manufacturer work (per `NEW_MANUFACTURER_FINAL_REPORT.md`).
   Not re-measured in this phase.

## 2. Step → screen → service → Supabase map (current)

| # | Current title | Screen | Service(s) | Supabase objects | State |
|---|---|---|---|---|---|
| 1 | Supplier Request | `newSupplierHub` (+ `newSupplierIngredientDetails`, `newMyIngredientRequests`, `newPurchaseOrders`, `(tabs)/newBusinessChat`) | `newSupplierHubService`, `newSupplierPaymentService`, `newBusinessChatService` | `new_supplier_ingredients`, `new_manufacturer_requirements`, `new_business_conversations/messages/chat_quotations`, `new_purchase_orders`, `new_supplier_payment_requests/history`, EF `new-supplier-hub`, `new-b2b-payments` | Backend working (live paid rows). UI not run. Title/scope outdated. |
| 2 | Material Receiving | `newMaterialReceiving` | `newPhase1InventoryService` | `new_receive_material`, `new_material_receipts`, `new_po_update_status` | Backend working (13 receipts live). UI not run. |
| 3 | Raw Material Stock | `newRawMaterialInventory` | `newMfgBackendService` | `new_raw_material_lots`, `new_raw_material_ledger` (append-only), `new_raw_stock_action`, `new_raw_opening_stock` | Backend working. UI not run. |
| 4 | Select Pickle Recipe | `newRecipeManagement`, `newRecipeDetails`, `newRecipeForm`, `newRecipeTemplates` | `newRecipeWorkflowService` | `new_recipe_templates` (56), `new_recipes` (0), `new_recipe_ingredients`, `new_recipe_snapshots`, `new_recipe_save/submit/review`, `new_production_check` | Library present; **no verified/approved recipe exists**; ingredient-vs-stock check is only inside `new_production_check` and the verification screen. |
| 5 | Production & Verification | `newProductionManagement`, `newBatchRecipeVerification`, `newVerifiedBatches`, `newBatchDetails` | `newMfgBackendService`, `newBatchService` | `new_production_check`, `new_start_production`, `new_production_batches`, `new_batch_lot_consumption` | Backend working; **blocked live by no approved recipe + no assignment.** |
| 6 | Preservation & Maturation | `newPreservationManagement` | `newMfgBackendService` | `new_batch_preservation`, `new_preservation_complete`, `new_preservation_add_observation` | Backend working (1 batch matured). |
| 7 | Quality Check & Finished Stock | `newQualityFinishedStock` | `newMfgBackendService` | `new_qc_inspect`, `new_quality_inspections`, `new_finished_batch_stock`, trigger `new_fs_release_gate`, `new_product_inventory` | Backend working; 1 batch awaiting QC live. UI not run. |
| – | History | More → `newManufacturerReports` | `newManufacturerReportsService` | `new_manufacturer_report` + client union of lists | 7 of 13 categories. |

Navigation: 5 tabs (Home, Workflow, Inventory, Chat, More) via `newManufacturerTabBar`. Single navigation system; no duplicates found.

## 3. What the spec asks for vs what is live (gap list)

| Area | Status |
|---|---|
| Supplier listings / requests / chat / ATM icon / Razorpay test / server-side verification | Present and live-tested by data (6 PAID verified). Not re-exercised in this phase. |
| Receiving, ledger, no negative stock, duplicate protection | Present (rolled-back DB suites, 39/39 earlier). |
| Recipe snapshot on batch | Table present, but **not written for direct-verify batches** (see §1.5). |
| Production gated on verified recipe + assignment + ingredient consumption | **Broken by `direct_verify` migration (live).** Fix in Phase 6, after a decision. |
| Verified recipe for all 56 pickles | **Missing — data, requires admin validation of quantities / maturation / shelf-life.** |
| Product ↔ manufacturer assignment | **Missing — 0 rows; admin action.** |
| Dashboard figures from Supabase | Partial: RPC lacks pending payments, paid-awaiting-dispatch, awaiting-receiving, approved recipes. |
| Step status tied to backend ops | **Not met** (heuristics). |
| History 13 categories | **Partial (7).** |
| Approval wording "Approve & Release Finished Stock" | QC screen uses inspection result flow; wording/flow to be checked in Phase 8. |

## 4. Redesign plan (Phase 2 scope, this change)

1. Rename steps 1, 4, 7 and rewrite descriptions to the spec; keep routes (no new screens).
2. Status vocabulary → Not Started / Pending / In Progress / Action Required / Completed / Blocked.
3. Add one additive migration `new_mfg7_01_dashboard_steps.sql` that extends `new_manufacturer_dashboard()` with
   step-specific counters from real tables (existing keys unchanged).
4. Rewrite `computeManufacturerWorkflowState` so each step's *Completed* requires its backend record, and every blocked step carries a plain-language reason.
5. Workflow tab: simpler card, explicit "Do this next" panel, blocker text for every blocked step.
6. Keep Home's card; it reads the same overview.
7. Update the existing unit tests for the new rules; run `tsc --noEmit`.

Phases 3–10 (payment re-verification, receiving, recipes, production, preservation, QC, history, E2E) follow after this phase is reviewed.
