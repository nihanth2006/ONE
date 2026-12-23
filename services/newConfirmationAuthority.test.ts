// The manufacturer's ingredient tick is the only authority to start production: recorded stock never allows or blocks it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateStart, unconfirmedIngredients, type IngredientCheckLine } from './newSimpleProductionRules';
import { translateProductionStartError } from './newProductionStartRules';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// The same ingredient as the server may report it, under the six recorded-stock situations of the brief.
const base = { hasDraft: true, quantityValid: true, hasRecipe: true, checked: true, serverOk: true };
const mk = (key: string, extra: Partial<IngredientCheckLine> = {}): IngredientCheckLine => ({ materialKey: key, materialName: key.toUpperCase(), unit: 'kg', required: 10.5, ...extra });

test('scenarios 1-4: sufficient, zero, insufficient and expired recorded stock all start once the box is ticked', () => {
  const cases: Record<string, IngredientCheckLine> = {
    sufficient: mk('beetroot', { available: 730, shortfall: 0, status: 'AVAILABLE' }),
    zero: mk('black pepper', { available: 0, shortfall: 10.5, status: 'INSUFFICIENT' }),
    insufficient: mk('mustard seeds', { available: 3, shortfall: 7.5, status: 'INSUFFICIENT' }),
    expired: mk('vinegar', { available: 0, shortfall: 10.5, status: 'INSUFFICIENT' }),
  };
  for (const [name, line] of Object.entries(cases)) {
    const r = evaluateStart({ ...base, lines: [line], confirmed: { [line.materialKey]: true } });
    assert.equal(r.canStart, true, `${name}: ticked => can start`);
    assert.deepEqual(r.reasons, [], name);
  }
});

test('scenario 5: all ingredients confirmed => production can start', () => {
  const lines = [mk('beetroot'), mk('black pepper', { available: 0, status: 'INSUFFICIENT' }), mk('salt'), mk('vinegar')];
  const confirmed = Object.fromEntries(lines.map((l) => [l.materialKey, true]));
  assert.equal(evaluateStart({ ...base, lines, confirmed }).canStart, true);
});

test('scenario 6: an unticked ingredient asks for confirmation and never mentions stock', () => {
  const lines = [mk('beetroot'), mk('black pepper', { available: 0, shortfall: 10.5, status: 'INSUFFICIENT' })];
  const r = evaluateStart({ ...base, lines, confirmed: { beetroot: true } });
  assert.equal(r.canStart, false);
  assert.equal(r.reasons.length, 1);
  assert.equal(r.reasons[0], 'Please confirm the ingredient: BLACK PEPPER.');
  assert.doesNotMatch(r.reasons.join(' '), /stock|short|insufficient|available|enough/i);
  assert.deepEqual(unconfirmedIngredients(lines, { beetroot: true }).map((l) => l.materialKey), ['black pepper']);
});

test('a stock-looking server error is never presented as a raw-material shortage', () => {
  const t = translateProductionStartError({ code: 'P0001', message: 'Insufficient Black Pepper to start production.' });
  assert.doesNotMatch(t.userMessage, /Not enough raw material|insufficient|short/i);
  const c = translateProductionStartError({ code: 'P0001', message: 'Please confirm the ingredient(s): Black Pepper.' });
  assert.equal(c.userMessage, 'Please confirm the ingredient(s): Black Pepper.');
});

test('Start Production screen: checklist shows name, required quantity and a checkbox only', () => {
  const src = read('app/manufacturer/newStartProduction.tsx');
  assert.match(src, /STEP D · INGREDIENT CHECKLIST/);
  assert.match(src, /accessibilityRole="checkbox"/);
  assert.match(src, /Required: \{l\.required\} \{l\.unit\}/);
  for (const banned of [/NO STOCK/, /Short:/, /Not in recorded stock/, /Not enough raw material/, /Insufficient/, /in recorded stock/, /isShort/, /\.shortfall/, /\bl\.available\b/, /status === 'INSUFFICIENT'/]) {
    assert.doesNotMatch(src, banned, String(banned));
  }
  assert.match(src, /VERIFY & START PRODUCTION/);
  assert.match(src, /disabled=\{!readiness\.canStart/);
  // every ticked ingredient (not only the short ones) is sent to the server
  assert.match(src, /check\.lines\.filter\(\(l\) => confirmed\[l\.materialKey\]\)/);
});

test('rules never mention stock in any user-facing start reason', () => {
  const rules = read('services/newProductionStartRules.ts');
  assert.doesNotMatch(rules, /low or expired stock/);
  assert.doesNotMatch(rules, /Not enough raw material stock/);
});

test('database: no stock-sufficiency refusal; only recorded stock is consumed; balances cannot go negative; unrecorded use is kept separately', () => {
  const sql = read('supabase/new_mfg15_01_confirmation_authority.sql');
  assert.doesNotMatch(sql, /raise exception '[^']*[Ii]nsufficient/);
  assert.doesNotMatch(sql, /v_avail/);
  assert.match(sql, /Please confirm the ingredient\(s\)/);
  assert.match(sql, /v_take := least\(v_need, lot\.on_hand_quantity - lot\.reserved_quantity\)/);
  assert.match(sql, /status = 'ACTIVE'/);
  assert.match(sql, /expiry_date is null or expiry_date >= current_date/);
  assert.match(sql, /new_batch_manual_confirmations/);
  assert.match(sql, /new_batch_ingredient_confirmations/);
  assert.match(sql, /unrecorded_qty numeric not null default 0 check \(unrecorded_qty >= 0\)/);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /disable row level security/i);
  assert.doesNotMatch(sql, /insert into public\.new_raw_material_lots/);
  assert.doesNotMatch(sql, /new_raw_ledger_post\([^)]*'RECEIVED'/);
  assert.doesNotMatch(sql, /new_raw_ledger_post\([^)]*'ADJUST/);
});

test('publishing to customer stock is not blocked by a missing recipe record, and the banner shows the planned quantity', () => {
  const sql = read('supabase/new_mfg15_02_publish_without_recipe_blocker.sql');
  assert.match(sql, /The batch has no recipe on record/); // the line it removes
  assert.match(sql, /<> 1 then raise exception/); // guarded: removes exactly one line
  assert.match(read('app/manufacturer/newMakeAvailable.tsx'), /plannedKg=\{b\.plannedKg \?\? null\}/);
  assert.match(read('services/newBatchPackagingService.ts'), /planned_output_kg/);
});

test('legacy batches are linked to their library recipe by a scoped, protected migration; publish never depends on it', () => {
  const sql = read('supabase/new_mfg16_01_link_library_recipe_to_batches.sql');
  assert.match(sql, /batch_code = 'PB-261221-1017'/); // back-fill is scoped to the one batch
  assert.match(sql, /new_batch_recipe_ref_guard/); // link cannot be cleared
  assert.match(sql, /exception when others then null/); // auto-link on push is best effort and can never block publication
  assert.doesNotMatch(sql, /update public\.new_batch_packing|update public\.new_batch_preservation\b|insert into public\.new_finished_batch_stock|customer_products|new_supplier/);
  assert.doesNotMatch(sql, /drop trigger|delete from/i);
});
