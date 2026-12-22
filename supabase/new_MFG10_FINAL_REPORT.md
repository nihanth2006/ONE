# PicklePro · Manufacturer workflow rebuild · final report

## What was tested, and how
All database tests ran against the live Supabase project inside one transaction that is rolled back (nothing persisted; live data checked afterwards: 1 batch, 0 finished stock, 0 packing, 0 publications).

| Suite | Result |
|---|---|
| `new_mfg10a_delivery_sync_e2e_tests.sql` (live delivery, quantities, chat) | 21/21 pass |
| `new_mfg10b_packing_publish_e2e_tests.sql` (exact jar maths, QC split, Make Available, availability, overselling, 100 g) | 56/56 pass |
| `new_mfg10c_marketplace_request_e2e_tests.sql` (MOQ, request card) | 11/11 pass for the request part; the set-MOQ RPC checks were run in two smaller transactions (6/6 and 1/1) |
| `new_mfg9_preservation_e2e_tests.sql` (updated to the new QC -> packing -> publish flow) | 59/59 pass |
| `new_mfg8_no_approval_e2e_tests.sql` (updated to the new flow) | **edited but NOT re-run** |
| Unit tests `npx tsx --test services/*.test.ts` | 495/496; the one failure is `newTasteMatcher.test.ts`, which uses `bun:test` and cannot run under this runner (pre-existing) |
| `npx tsc --noEmit` | no errors outside the known `@types/node` / test-file / `newRazorpayHelpers.ts` noise |

## Not verified
* **Razorpay end to end (TEST 4)** cannot be run from this container. Supplier Request Payment -> manufacturer Pay Now -> Razorpay Checkout -> PAID is still pending on your side. The payment integration must not be called complete.
* **Realtime delivery on a real device**: the DB, the publication and the subscription code are tested/type-checked; I have not observed a live push in a browser or phone.
* **UI screens** (hub, jar packaging, make available, recipe stock check, chat card) are type-checked and bundled into the web export, but I have not clicked through them.
* Older SQL suites (`new_mfg7_e2e_tests`, `new_mfg_03/04`, `new_stage1`, `new_direct_verify_mapping_auth_tests`) still call the old 9-argument `new_qc_inspect` and will fail until updated.
* Edge Function source changes from earlier sessions are not deployed. No Edge Function was changed in this stage.

## Decisions that differ from the brief
* The library holds **56** recipes, not 53. All 56 are shown; none deleted or hidden.
* Marketplace "unit": every marketplace quantity is kilograms, so no second unit column was added; MOQ is `min_order_quantity_kg`.
* The "agreed price" is not stored on the request. The listed price is shown on the request card and the agreed price lives on the purchase order, as before.
* 100 g jars can be packed; publishing is blocked until the product has a real 100 g size and price.
* `OUT_FOR_DELIVERY` was added after `IN_TRANSIT`; existing shipments stay valid.

## Migrations applied (all additive)
`new_mfg10a_delivery_realtime_sync`, `new_mfg10b_jar_packing_and_make_available` (+ `b2` array fix, `b3` grants), `new_mfg10c_marketplace_moq_request_card` (+ `c2`, `c3` trigger fixes, `c4` set-MOQ RPC), `new_mfg10d_recipe_stock_check`.
Key rule change: `new_qc_inspect` now records quality only. Finished stock is created only by the manufacturer's `new_batch_publish` (no admin step, no auto-publish).

## Old components removed
`app/manufacturer/(tabs)/newWorkflow.tsx`, `services/newManufacturerWorkflowRules.ts`, `services/newManufacturerWorkflowService.ts` (+ test), `components/manufacturer/newWorkflowStepChrome.tsx`, the step banners/footers on four screens, the home "7-step" card and strip. Historical records are untouched.

## Remaining gaps against the brief
Reports are the existing history/reports screen extended with packaging and availability history; pickle-wise / packaging-distribution / wastage charts were not added. Recipe "snapshot on batch" already happens at production start (existing behaviour, tested in mfg9). The live batch PB-261221-1017 still needs a verified Amla recipe linked before it can be released.
