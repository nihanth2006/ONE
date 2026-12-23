# Simplified manufacturer workflow: report

Four stages are unchanged (Procurement, Production, Quality Control & Packaging, Finished Goods & Customer Stock). Theme, cards and navigation are unchanged.

## Root causes found in the cloud project
| Problem | Real cause |
|---|---|
| "No purchase order exists for this requirement" (Gongura 300 kg) | Requirements raised from a supplier listing never get a PO (POs were only created by the chat-quotation trigger). The `new-procurement` Edge Function only looked a PO up and otherwise answered with that message. All 6 existing requirements are `fulfilled` with 0 POs. |
| "No recipe exists for this pickle yet" (Andhra Tomato, 40 kg) | The 56 library recipes live in `new_recipe_templates` (all DRAFT, 338 ingredient rows). Production read only the manufacturer's own `new_recipes` table (1 row in the whole DB). The preparation steps on screen come from a third table, so steps showed while the recipe lookup failed. |
| Shelf-life / preservation / QC gates | `new_batch_publish_check`, `new_fs_release_gate` and `new_batch_preservation_check` demanded shelf life, actual duration + temperature, and five QC scores. |

## Database changes (applied live; SQL in `supabase/`)
- `new_mfg13_01_procurement.sql`: `new_po_from_requirement` (row-locked, idempotent, price from the supplier listing, PO is DISPATCHED when the supplier fulfilled it, received qty stays 0); unique index one active PO per requirement; `new_receive_goods` (received = accepted + rejected + damaged, idempotency key stored on `new_material_receipts`, only the accepted qty becomes a lot and a RECEIVED ledger row).
- `new_mfg13_02_recipes_ready.sql`: all 56 library templates (all had ingredients, process steps and preparation steps) set VERIFIED with an audit entry in `version_log`; shelf life and maturation left PENDING_VALIDATION (nothing invented); `new_recipe_ensure_for_product` copies the library recipe once into the manufacturer's recipes.
- `new_mfg13_03_simple_production.sql`: tables `new_production_drafts` (server-generated unique Batch ID `PB-YYMMDD-NNNN` from the existing sequence, one open draft per pickle, cancelled drafts kept and never reused) and `new_batch_manual_confirmations` (both RLS, owner read-only); `new_production_check` (shortage is no longer an error; library recipe fallback); `new_batch_draft_open / set_plan / cancel`; `new_start_production_from_draft` (idempotent, FIFO consumes only recorded usable stock with ledger rows, never negative; shortfalls the manufacturer physically confirmed are recorded separately and never create stock); simple preservation (`new_preservation_save_dates`, `new_preservation_confirm_simple`, new `expected_completion_date`, relaxed CHECK and guard); `new_batch_confirm_quantity` (finished + wastage, packaging cap = finished); `new_batch_publish_check/new_batch_publish` without shelf-life, temperature or score blockers; `new_fs_release_gate` now only needs preservation COMPLETED.
- Kept (unchanged): every RLS policy; historical QC/preservation/recipe rows; the old `new_qc_inspect`, `new_preservation_verify_complete` and `new_start_production` functions (not used by the app any more).

## Frontend
New: `app/manufacturer/newStartProduction.tsx` (Steps A to E), `components/manufacturer/newBatchBanner.tsx`, `services/newSimpleProductionRules.ts`.
Rewritten: `newQualityFinishedStock.tsx` (Quality & Quantity Recording), `newJarPackaging.tsx` (Packaging Calculator, 250 g / 500 g / 1 kg, mixed sizes), `newMakeAvailable.tsx` (Push to Customer Stock), `components/manufacturer/newBatchMaturationPanel.tsx`.
Edited: `newPreservationManagement.tsx`, `newProductionManagement.tsx`, `newMaterialReceiving.tsx`, `newCustomerExploreStock.tsx`, `services/newMfgBackendService.ts`, `newPhase1InventoryService.ts`, `newPurchaseOrderWorkflow.ts`, `newMfgStages.ts`, `newManufacturerSectionsRules.ts`, `newPreservationRecordService.ts`, `supabase/functions/new-procurement/index.ts` (source only; see limits).
Removed: `app/manufacturer/newBatchRecipeVerification.tsx` (mandatory recipe verification step).

## Tests actually run
- Live, rolled back (`supabase/tests/new_mfg13_simple_workflow_e2e_tests.sql`, Andhra Tomato `prod-tomato`, 40 kg planned): draft ID created and reopened with the same ID; recipe auto-linked from the library; check ok with 7 ingredients, 7 not in recorded stock; start blocked without confirmation naming all 7; start with confirmation keeps the draft's ID, records 7 manual confirmations; repeat start returns `alreadyStarted` (1 batch); no negative stock; quantity blocked before preservation; preservation completed; 38 kg confirmed (difference 2); 39 kg packaging blocked; 40 x 250 g + 30 x 500 g + 13 x 1 kg = 38 kg saved; publish asks for best-before (not invented); pushed 83 jars in 3 sizes; second push blocked; stock visibility shows packaged/available/reserved/sold/outlet/published; inventory 40 / 30 / 13; customer product `available_jars` = 83.
- Live, rolled back (`supabase/tests/new_mfg13_procurement_e2e_tests.sql`, Gongura 300 kg): PO created twice = 1 PO (DISPATCHED, qty 300, received 0); mismatched and reason-less receipts rejected; receipt 300 = 290 accepted + 10 rejected gives one receipt, 290 kg lot, 1 RECEIVED ledger row, PO PARTIALLY_RECEIVED with pending 10; replay with the same key returns the same receipt.
- `npx tsc --noEmit`: no errors in app code.
- `npx tsx --test services/*.test.ts`: 581 tests, 580 pass; the one failure is the pre-existing `newTasteMatcher.test.ts` (imports `bun:test`). New: `newSimpleProduction.test.ts` (9), `newMfg13SimpleWorkflow.test.ts` (10).

## Honest limits
- The UI was type-checked and unit-tested but not clicked through against Supabase from this container (the browser here cannot reach Supabase). Backend behaviour above was exercised directly through the same RPCs the screens call.
- The `new-procurement` Edge Function source was updated but not redeployed; the app no longer depends on it for this (it calls `new_po_from_requirement` directly).
- Quality ratings, pH and shelf-life entry were removed at the owner's request, which overrides the earlier rule that QC scoring was mandatory. Old inspection rows are untouched.
- Shelf life is never defaulted. A best-before period is asked only on the Push to Customer Stock step when the batch has none, because `new_finished_batch_stock.expiry_date` is required for FIFO, expiry sweeps and customer allocation.
- The six historical `fulfilled` requirements still have no PO; none was auto-created (LEMONS and SUNFLOWER OIL are already in stock, so a receipt would double-count). Gongura's PO is created when the manufacturer taps Create Purchase Order, then receipt is entered by hand.
- `new_product_manufacturer_map` is empty, so customer availability sums all manufacturers.
