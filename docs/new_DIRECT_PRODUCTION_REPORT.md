# Manufacturer: production without Admin assignment or recipe verification

## What changed
- A manufacturer can pick any of the 56 pickles and start production. The "not assigned to your manufacturing unit" and "no verified recipe" blockers are gone.
- A recipe is chosen (any of the manufacturer's own, newest by default), created from scratch, or copied from the library, then saved and used immediately. No Admin or Verification Admin approval.
- Kept: approved-manufacturer ownership check, valid recipe data (name + quantity above 0 for every ingredient), maturation days, raw-material availability, FIFO allocation, expiry/quarantine exclusion, immutable recipe snapshot on each batch, inventory ledger entries, manual preservation verification, mandatory QC, jar packing and price/catalogue/FSSAI publishing gates.
- Shelf life is never defaulted. It comes from the recipe or is entered on the batch with its basis (`new_batch_set_shelf_life`), and is still required before QC approval and before stock goes to customers.

## Database (applied live; files in `supabase/`)
- `new_mfg12_01_direct_production.sql`: new `new_production_check(product, kg, recipe_id?)` and `new_start_production(..., recipe_id?)` (old versions dropped), `new_recipe_save` (a DRAFT or SUBMITTED copy is edited in place; APPROVED/ARCHIVED are never modified), `new_my_assigned_products` (all active pickles), `new_batch_link_verified_recipe`, new `new_batch_set_shelf_life`, `new_pci_can_enter`, `new_recipe_use_verified_template` (assignment check removed), `new_batch_publish_check` (assignment blocker removed).
- `new_mfg12_02_latest_recipe_first.sql`: newest revision is the default choice.
- No table dropped or emptied; RLS unchanged; historical assignments, recipes, snapshots and batches untouched; admin assign/review functions still exist.
- Tests: `supabase/tests/new_mfg12_direct_production_e2e_tests.sql` (rolled back).

## Test results (observed)
- Previously blocked pickle `prod-avakaya` (Andhra Avakaya): no assignment/verification wording; recipe saved and used at once; 10 kg batch started (status IN_PRODUCTION, snapshot created, FIFO consumed lemons 8 kg and oil 2 kg, 4 ledger rows).
- Rejected: empty ingredient list, zero quantity, missing maturation days, 2000 kg batch (insufficient oil), expired oil, quarantined oil, plain customer (check, start, recipe save).
- Publish check still blocks on QC, preservation verification, packing and shelf life; no assignment blocker.
- Newest recipe is the default; an older approved recipe can still be chosen explicitly.
- Unit tests 561/562 pass (only failure: the old `newTasteMatcher.test.ts` importing `bun:test`); `tsc` clean.

## Limits
- Screens were checked by type-check and unit tests, not in a browser against Supabase (the container cannot reach it).
- `new_product_manufacturer_map` is empty today. If an admin later maps a pickle to a different manufacturer, customer availability will follow that mapping, so an unmapped manufacturer's stock would not show to customers. `new_place_order` was not changed.
- `new_qc_inspect` still says "verified recipe" in its message when shelf life is missing; its rule is unchanged.
