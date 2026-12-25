# PicklePro · Preservation / Maturation / QC fix (new_mfg9) — batch PB-261221-1017 (Amla Heritage Pickle)

## 1. Root causes (found before changing anything)
| Symptom | Root cause |
|---|---|
| "Maturation 0 days" | The screen showed `new_production_batches.maturation_days`, which is the **recipe-recommended** value copied at production start. This batch was started before recipe gating, has no recipe, so it is 0. The manufacturer's real "15 days / 33 °C" lived only as free text in an observation. There was no structured actual-duration column. |
| "QC eligible", "N days to QC" | The badge compared `eligible_date` with today's calendar date; `new_batch_ready_for_qc`, `new_qc_inspect`, `new_preservation_complete`, the dashboard's `preservationReady` and a daily cron sweep (added in new_mfg8) all used `current_date`. |
| "process notes / shelf life / maturation not specified" | Read from `new_batch_preservation.requirements`, which is `{}` because the batch has no recipe/snapshot. |
| "Set shelf life days on this batch…" | `new_qc_inspect` requires `new_production_batches.shelf_life_days`, which is copied only from a verified recipe snapshot at production start. This batch has no recipe, so it is NULL. No UI could set it, and the message did not say why. |
| Dashboard: Production + Preservation "Completed" while Recipe + QC "Action Required" | `deriveStep5` returned Completed whenever any batch existed; step 6 used the calendar; nothing flagged a batch with no recipe / no shelf life. A unit test even enshrined that contradictory combination. |

## 2. Changes
**SQL** (`supabase/new_mfg9_manual_preservation_verification.sql`, applied live as `new_mfg9_manual_preservation_verification` and `new_mfg9b_completed_requires_values`):
- New columns on `new_batch_preservation`: `actual_duration_days`, `actual_temperature_c`, `verified_at`. `completed_by` is the verifier; `completed_on`/`verified_at` are audit only.
- Status `MATURATION_COMPLETE` renamed `COMPLETED`; CHECK requires duration (1–3650), temperature (−30…90), verifier and timestamp for COMPLETED, and none of them for PRESERVING (explicit `IS NOT NULL`, because a CHECK passes on NULL — caught by the new test).
- New `new_preservation_verify_complete(batch, days, temp_c, start_date, notes)` — the only way to complete preservation. Validates owner, approved manufacturer, batch state, values; no current-date comparison. Moves MATURING → QC_PENDING; audits user/source/values.
- Removed: cron job `new-preservation-autocomplete`, `new_preservation_try_complete`, `new_preservation_autocomplete_due`. `new_preservation_complete` now raises (cannot complete without values). `new_preservation_add_observation` is a plain optional log (no auto-complete, no future-date check).
- `new_batch_ready_for_qc`, `new_fs_release_gate`, `new_qc_inspect`: no date logic; require preservation COMPLETED with recorded duration + temperature; `new_qc_inspect` gives specific shelf-life errors ("no verified recipe" vs "linked recipe has no validated shelf life").
- New `new_batch_link_verified_recipe(batch, confirmation)` for batches started without a recipe: links the manufacturer's **verified** recipe; shelf life is copied from that validated recipe, never typed or defaulted; audited with the written confirmation.
- `new_manufacturer_dashboard`: `preservationReady` no longer calendar-based; new `batchesWithoutShelfLife`. `new_manufacturer_sales_analytics` uses the new status. `new_bp_guard` rewritten (completed records immutable).

**Frontend:** `services/newPreservationRecordService.ts`, `services/newPreservationVerificationRules.ts` (new), `components/manufacturer/newBatchMaturationPanel.tsx`, `components/manufacturer/newBatchRecipeLinkCard.tsx` (new), `app/manufacturer/newPreservationManagement.tsx`, `app/manufacturer/newQualityFinishedStock.tsx`, `services/newManufacturerWorkflowRules.ts`, `services/newManufacturerWorkflowService.ts`, `services/newPurchaseOrderLifecycleService.ts`.

## 3. Data correction (live, the only batch)
Preservation row for PB-261221-1017: status → COMPLETED; `actual_duration_days` = 15 and `actual_temperature_c` = 33, copied from the manufacturer's own observation ("15 days", 33 °C); `verified_at` = the original COMPLETED audit timestamp (2026-12-21 15:36:29 UTC); verifier unchanged. An audit row `MIGRATED` documents it. **No shelf life, recipe or maturation value was invented.**

## 4. Test results
- New `supabase/tests/new_mfg9_preservation_e2e_tests.sql` (TEST 1–8 + calendar-free checks): first run 58/59; the one failure exposed a real constraint bug (NULL passes a CHECK) — fixed by migration `new_mfg9b`, then re-verified directly (a COMPLETED row without duration/temperature is now rejected). The updated T8 case was re-verified in isolation, not as part of a second full run.
- Existing 22-stage suite (`new_mfg8_no_approval_e2e_tests.sql`), updated to the manual flow: **89/89**.
- `new_mfg7_e2e_tests.sql` and `new_stage1_tests.sql` were updated for the removed objects but **not re-executed** (stage1 is marked superseded).
- Unit tests: 494/495 pass (the one failure is `newTasteMatcher.test.ts`, which uses `bun:test` and passes under bun, as before). `tsc`: only the pre-existing `@types/node` errors.
- All DB suites are single transactions that roll back; live data afterwards: 1 batch, 1 preservation row, 0 finished stock, 0 fixtures.

## 5. Actual status of batch PB-261221-1017
Preservation **COMPLETED** — 15 days at 33 °C, verified by the manufacturer 2026-12-21 15:36:29 UTC. Batch status QC_PENDING (consistent). Shelf life **not set** and no recipe: *Approve & Release is still correctly blocked* with "No validated shelf life: this batch has no verified recipe…". To release it: admin enters real lab shelf life for the Amla template and verifies it (Recipe Review & Validation) → assign the product → manufacturer selects the verified recipe → "Link verified recipe" on the batch → QC → Approve & Release. TEST 7 (successful release) is demonstrated in the rolled-back E2E, not on the live batch, because no validated shelf life exists for Amla.

## 6. Limitations
- Raw-material consumption is not back-filled for this legacy batch (no ledger CONSUMED rows exist for it).
- UI changes were type-checked and unit-tested; they have not been exercised on a real device/browser session with live data.
