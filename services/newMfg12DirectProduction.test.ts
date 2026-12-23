import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { translateProductionStartError, evaluateBatchReadiness } from './newProductionStartRules';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const SQL = read('supabase/new_mfg12_01_direct_production.sql');
const fn = (name: string) => {
  const i = SQL.indexOf(`function public.${name}`);
  assert.ok(i >= 0, `${name} missing`);
  const j = SQL.indexOf('\n$$;', i);
  return SQL.slice(i, j);
};

test('production check and start no longer require an Admin assignment or an approved recipe', () => {
  for (const name of ['new_production_check', 'new_start_production']) {
    const body = fn(name);
    assert.doesNotMatch(body, /not assigned to your manufacturing/i, name);
    assert.doesNotMatch(body, /There is no verified recipe/i, name);
    assert.doesNotMatch(body, /status = 'APPROVED'\s*;?\s*\n?\s*if not found/i, name);
  }
  // the assignment lookup survives only as an informational flag
  assert.match(fn('new_production_check'), /v_assigned/);
  assert.doesNotMatch(fn('new_production_check'), /if not v_assigned/);
});

test('essential production validations are retained', () => {
  const chk = fn('new_production_check');
  assert.match(chk, /is_approved_manufacturer|approved/i);
  assert.match(chk, /l\.status = 'ACTIVE'/);
  assert.match(chk, /expiry_date >= current_date/);
  assert.match(chk, /maturation days/i);
  assert.match(chk, /The recipe has no ingredients/);
  const start = fn('new_start_production');
  assert.match(start, /order by received_at, expiry_date nulls last/); // FIFO
  assert.match(start, /new_batch_lot_consumption/);
  assert.match(start, /new_raw_ledger_post/);
  assert.match(start, /new_recipe_snapshots/); // batch traceability
  assert.match(start, /Insufficient %/);
});

test('shelf life is never defaulted: it is entered with a basis and still gates QC/publishing', () => {
  assert.doesNotMatch(SQL, /shelf_life_days\s*:?=\s*\d+/);
  assert.match(fn('new_batch_set_shelf_life'), /State how the shelf life was determined/);
  assert.match(SQL, /No shelf life is recorded for this batch/);
});

test('migration does not delete or disable anything', () => {
  assert.doesNotMatch(SQL, /\bdrop table\b|\btruncate\b|\bdelete from public\.(new_recipes|new_product_manufacturer_map|new_production_batches)\b/i);
  assert.doesNotMatch(SQL, /disable row level security/i);
});

test('manufacturer messages never send the user to an administrator for assignment or recipe approval', () => {
  const a = translateProductionStartError({ code: '42501', message: 'This product is not assigned to your manufacturing unit.' });
  assert.doesNotMatch(a.userMessage, /not assigned|administrator/i);
  const base = { hasProduct: true, productName: 'Avakaya', quantityInput: '10', hasPrepSteps: true, ingredientCount: 1, readyIngredientCount: 1, shortageIngredientCount: 0 };
  const ok = evaluateBatchReadiness({ ...base, serverCheck: { checked: true, ok: true, errors: [] } });
  assert.equal(ok.canStart, true);
  assert.ok(ok.prerequisites.every((p) => !/verified recipe|assignment/i.test(p.label)));
});

test('screens: recipe can be created and used without approval; batch screen passes the chosen recipe', () => {
  const form = read('app/manufacturer/newRecipeForm.tsx');
  assert.doesNotMatch(form, /Submit for admin approval|Under admin review|Pending approval/);
  assert.match(form, /Save recipe and use it/);
  const batch = read('app/manufacturer/newStartProduction.tsx');
  assert.match(batch, /batchDraftOpen\(productId\)/);
  assert.match(batch, /productionCheck\(draft\.productId, quantity\.value, draft\.recipeId\)/);
  assert.doesNotMatch(batch, /Verified recipe|verified recipe|No recipe exists for this pickle yet/);
  const svc = read('services/newMfgBackendService.ts');
  assert.match(svc, /p_recipe_id: recipeId/);
  assert.match(svc, /new_batch_set_shelf_life/);
});
