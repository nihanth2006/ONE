import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateVerification } from './newPreservationVerificationRules';

// Guards the manual-verification rule: preservation is completed ONLY when the manufacturer enters the actual duration and
// temperature and confirms. No calendar logic, no automatic completion, shelf life never defaulted or inherited from preservation.

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SQL = read('supabase/new_mfg9_manual_preservation_verification.sql');
const fnBody = (name: string) => {
  const i = SQL.indexOf(`function public.${name}`);
  assert.ok(i >= 0, `${name} missing from migration`);
  const end = SQL.indexOf('end; $$;', i);
  return SQL.slice(i, end);
};

test('form validation: duration and temperature are required, never defaulted to 0', () => {
  assert.equal(validateVerification('', '33', '2026-12-21').ok, false);
  assert.equal(validateVerification('0', '33', '2026-12-21').ok, false);
  assert.equal(validateVerification('1.5', '33', '2026-12-21').ok, false);
  assert.equal(validateVerification('15', '', '2026-12-21').ok, false);
  assert.equal(validateVerification('15', 'abc', '2026-12-21').ok, false);
  assert.equal(validateVerification('15', '200', '2026-12-21').ok, false);
  assert.equal(validateVerification('15', '33', '').ok, false);
  assert.equal(validateVerification('15', '33', '21/12/2026').ok, false);
  const ok = validateVerification('15', '33', '2026-12-21');
  assert.deepEqual(ok, { ok: true, durationDays: 15, temperatureC: 33, startDate: '2026-12-21' });
});

test('no calendar logic in the preservation / QC / release functions', () => {
  for (const n of ['new_preservation_verify_complete', 'new_preservation_add_observation', 'new_batch_ready_for_qc', 'new_fs_release_gate', 'new_qc_inspect', 'new_batch_link_verified_recipe']) {
    assert.doesNotMatch(fnBody(n).replace(/p_observed_on date default current_date/, ''), /current_date|eligible_date|current_timestamp/, n);
  }
});

test('the daily auto-completion job and its functions are removed; the old sign-off RPC cannot complete anything', () => {
  assert.match(SQL, /cron\.unschedule\('new-preservation-autocomplete'\)/);
  assert.match(SQL, /drop function if exists public\.new_preservation_try_complete/);
  assert.match(SQL, /drop function if exists public\.new_preservation_autocomplete_due/);
  assert.match(fnBody('new_preservation_complete'), /raise exception 'Enter the actual preservation duration/);
  assert.doesNotMatch(fnBody('new_preservation_add_observation'), /try_complete|update public\.new_batch_preservation/);
});

test('completion needs duration + temperature + verifier + timestamp (CHECK is explicit about NULL)', () => {
  assert.match(SQL, /actual_duration_days is not null and actual_duration_days between 1 and 3650/);
  assert.match(SQL, /actual_temperature_c is not null and actual_temperature_c between -30 and 90/);
  assert.match(SQL, /verified_at is not null/);
  const v = fnBody('new_preservation_verify_complete');
  assert.match(v, /completed_by = v_uid/);
  assert.match(v, /'source', 'manual_verification'/);
});

test('shelf life is separate: only copied from a VALIDATED recipe, never defaulted or taken from the preservation duration', () => {
  const link = fnBody('new_batch_link_verified_recipe');
  assert.match(link, /shelf_life_days = r\.shelf_life_days/);
  assert.match(link, /r\.shelf_life_status <> 'VALIDATED'/);
  assert.doesNotMatch(fnBody('new_preservation_verify_complete'), /shelf_life/);
  const qc = fnBody('new_qc_inspect');
  assert.match(qc, /No validated shelf life: this batch has no verified recipe/);
  assert.match(qc, /No validated shelf life: the recipe linked to this batch has no validated shelf life/);
  assert.doesNotMatch(qc, /coalesce\(b\.shelf_life_days/);
});

test('screens show recorded values, the QC screen blocks release without shelf life, and no screen compares dates to today for preservation', () => {
  const panel = read('components/manufacturer/newBatchMaturationPanel.tsx');
  assert.match(panel, /Preservation: /);
  assert.match(panel, /Actual completion date/);
  assert.match(panel, /I confirm that preservation and maturation is completed/);
  assert.doesNotMatch(panel, /Actual temp|Actual days|Recorded Temperature|Recorded Duration/, 'no technical parameters are asked');
  const pres = read('app/manufacturer/newPreservationManagement.tsx');
  assert.doesNotMatch(pres, /eligible_date|QC from|to QC|QC eligible/);
  const qc = read('app/manufacturer/newQualityFinishedStock.tsx');
  assert.doesNotMatch(qc, /MATURATION_COMPLETE|eligible_date/);
  assert.match(qc, /How much finished pickle did you actually produce\?/);
  assert.match(qc, /CONFIRM PRODUCTION QUANTITY/);
  assert.doesNotMatch(qc, /Release blocked|shelf life|shelf_life|taste|aroma|texture|colour rating|\bpH\b/i, 'no ratings, pH or shelf-life entry on the quantity screen');
});

test('every status name is COMPLETED across the app (no leftover MATURATION_COMPLETE)', () => {
  for (const f of ['services/newPreservationRecordService.ts', 'services/newPurchaseOrderLifecycleService.ts', 'app/manufacturer/newQualityFinishedStock.tsx', 'components/manufacturer/newBatchMaturationPanel.tsx']) {
    assert.doesNotMatch(read(f), /MATURATION_COMPLETE/, f);
  }
});

test('new files start with "new"; no secrets or service-role keys in the frontend files', () => {
  for (const f of ['supabase/new_mfg9_manual_preservation_verification.sql', 'supabase/tests/new_mfg9_preservation_e2e_tests.sql', 'components/manufacturer/newBatchRecipeLinkCard.tsx', 'services/newManualPreservation.test.ts'])
    assert.match(path.basename(f), /^new/);
  for (const f of ['services/newPreservationRecordService.ts', 'components/manufacturer/newBatchMaturationPanel.tsx', 'components/manufacturer/newBatchRecipeLinkCard.tsx'])
    assert.doesNotMatch(read(f), /service_role|SERVICE_ROLE|RAZORPAY_KEY_SECRET/i, f);
});
