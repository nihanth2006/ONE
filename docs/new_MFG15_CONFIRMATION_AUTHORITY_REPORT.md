# Production start: the manufacturer's ingredient tick is the authority (MFG15)

## What changed
- **Screen (`app/manufacturer/newStartProduction.tsx`)** – Step D is now an *Ingredient Checklist*. Every ingredient shows its **name, required quantity and a checkbox**. The NO STOCK / Available / Short / "Not in recorded stock" badges and every low/expired-stock message are gone. Step E enables **VERIFY & START PRODUCTION** when the pickle, quantity and recipe are in place and **all** ingredients are ticked. An unticked ingredient shows *"Please confirm the ingredient: X."* – never a stock message.
- **Rules (`services/newSimpleProductionRules.ts`, `newProductionStartRules.ts`)** – readiness depends only on the ticks. The "Not enough raw material stock…" translation and the "low or expired stock" warning were removed.
- **Database (`supabase/new_mfg15_01_confirmation_authority.sql`, applied live)**
  - `new_start_production_from_draft` no longer compares recorded stock with the requirement. It only checks that every recipe ingredient was ticked (`Please confirm the ingredient(s): …`).
  - `new_start_production` (the older direct start still used by older app builds, and the source of *"Insufficient Black Pepper to start production"*) no longer refuses on stock.
  - **Inventory stays truthful:** only recorded stock (ACTIVE, unexpired, unreserved; FIFO) is consumed, so balances cannot go negative. Nothing is created or increased. The part of the requirement the records do not cover is stored separately as *unrecorded use* in `new_batch_manual_confirmations` for later reconciliation, and every ticked ingredient is recorded per batch in the new table `new_batch_ingredient_confirmations` (RLS: the owning manufacturer and admins only).
- No change to the four workflow stages, Customer or Supplier flows, auth or RLS.

`new_production_check` still returns recorded-stock figures; they are informational (procurement planning) and the production screen neither shows nor uses them.

## Live test (real manufacturer + customer accounts under RLS, rolled-back transaction) – `supabase/tests/new_mfg15_confirmation_authority_tests.sql`
Setup (Gongura Pickle, 20 kg): gongura and salt sufficient, red chilli 40 % of the need, garlic and mustard zero, groundnut oil only in an **expired** lot.

| ID | Scenario | Result |
|---|---|---|
| CA-001 | Recorded stock states as set up | PASS |
| CA-002 | Scenario 6 – garlic not ticked → refused with *"Please confirm the ingredient(s): Garlic Cloves."* (no stock wording) | PASS |
| CA-003 | …and that attempt created no batch and changed no stock | PASS |
| CA-004 | Scenarios 1–5 – all six ticked (sufficient / zero / insufficient / expired) → batch IN_PRODUCTION | PASS |
| CA-005 | Sufficient: consumed exactly the requirement, nothing unrecorded | PASS |
| CA-006 | Insufficient: consumed only the recorded 0.842 of 2.106 kg; 1.264 kg kept as unrecorded; lot at 0, not negative | PASS |
| CA-007 | Zero stock: nothing consumed, 1.308 kg unrecorded, no lot created | PASS |
| CA-008 | Expired lot untouched; 3.918 kg unrecorded | PASS |
| CA-009 | No fake stock: lot count 8→8; on-hand fell by exactly the recorded consumption (29.294 kg) | PASS |
| CA-010 | No negative balances | PASS |
| CA-011 | Only RESERVED/CONSUMED ledger entries were written | PASS |
| CA-012 | 6 confirmations stored; 4 unrecorded-use rows | PASS |
| CA-013 | Starting twice: alreadyStarted, 1 batch, no double consumption | PASS |
| CA-014 / 014b | Older direct start no longer refuses; balances stay ≥ 0 | PASS |
| CA-015 | A customer cannot read confirmation / unrecorded-use records | PASS |

**15/15 + 1 passed** (CA-014 was first run on a pickle without the manufacturer's own recipe; that older function never supported library-only recipes – unrelated to stock – so it was re-run on a pickle with an own recipe). After the run the live database held no test batches, drafts or confirmations. Unit tests: 610/611 pass (the one failure is the pre-existing `newTasteMatcher` `bun:test` import); `tsc` clean.

**Not run:** the screen itself in a browser against live Supabase (the container cannot reach Supabase).

## Notes
- The screenshots show an older layout ("Ingredient Stock Checklist", "Ready Check") that no longer exists in the code, and an older build calls the direct-start function; both paths now follow the new behaviour. Deploy the new web build to see the new checklist.
- Older historical SQL test scripts that assert the previous "insufficient stock refuses" behaviour (e.g. `new_mfg7`, `new_mfg_03`) describe the superseded rule; `new_mfg13` and `new_mfg14` scripts were updated to tick every ingredient.
