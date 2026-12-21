import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  formatPreparationStepNumber,
  normalizePreparationSteps,
} from './newPicklePreparationRules';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('Pickle Preparation Library (56 pickles · 224 steps)', () => {
  it('authoritative JSON contains exactly 56 unique products and 224 exact non-empty steps', () => {
    const records: { product_id: string; product_name: string; steps: string[] }[] = JSON.parse(
      read('supabase/recipe_master/newPicklePreparationSteps.json')
    );
    assert.equal(records.length, 56);
    const ids = new Set<string>();
    const names = new Set<string>();
    let totalSteps = 0;
    for (const r of records) {
      assert.equal(typeof r.product_id, 'string');
      assert.equal(r.product_id.startsWith('prod-'), true);
      assert.equal(ids.has(r.product_id), false, `Duplicate product_id: ${r.product_id}`);
      assert.equal(names.has(r.product_name), false, `Duplicate product_name: ${r.product_name}`);
      ids.add(r.product_id);
      names.add(r.product_name);
      assert.equal(Array.isArray(r.steps), true);
      assert.equal(r.steps.length, 4, `${r.product_name} must have exactly 4 steps`);
      for (const s of r.steps) {
        assert.equal(typeof s, 'string');
        assert.equal(s.trim().length > 0, true, `Empty step in ${r.product_name}`);
        totalSteps += 1;
      }
    }
    assert.equal(ids.size, 56);
    assert.equal(names.size, 56);
    assert.equal(totalSteps, 224);
  });

  it('SQL migration includes strict RLS, unique (product_id, step_number), and every exact JSON step', () => {
    const sql = read('supabase/new_manufacturer_pickle_preparation_steps.sql');
    const records: { product_id: string; product_name: string; steps: string[] }[] = JSON.parse(
      read('supabase/recipe_master/newPicklePreparationSteps.json')
    );

    assert.match(sql, /create table if not exists public\.new_manufacturer_pickle_preparation_steps/i);
    assert.match(sql, /references public\.customer_products\(id\)/i);
    assert.match(sql, /unique \(product_id, step_number\)/i);
    assert.match(sql, /enable row level security/i);
    assert.match(sql, /new_mfg_prep_steps_admin_insert/i);
    assert.match(sql, /new_mfg_prep_steps_admin_update/i);
    assert.match(sql, /new_mfg_prep_steps_admin_delete/i);
    assert.match(sql, /revoke all on table public\.new_manufacturer_pickle_preparation_steps from public, anon/i);

    for (const r of records) {
      const escId = r.product_id.replace(/'/g, "''");
      const escName = r.product_name.replace(/'/g, "''");
      r.steps.forEach((step, idx) => {
        const escStep = step.replace(/'/g, "''");
        const expected = `('${escId}', '${escName}', ${idx + 1}, '${escStep}')`;
        assert.equal(sql.includes(expected), true, `Missing exact SQL tuple for ${r.product_name} step ${idx + 1}`);
      });
    }
  });

  it('normalizePreparationSteps strictly isolates product_id, orders 1..4, and rejects incomplete sets', () => {
    const mixedRows = [
      { id: 'x1', product_id: 'prod-lemon', product_name: 'Classic Lemon Pickle', step_number: 1, step_description: 'WRONG PICKLE' },
      { id: 'a4', product_id: 'prod-avakaya', product_name: 'Andhra Avakaya', step_number: 4, step_description: 'Step four.' },
      { id: 'a2', product_id: 'prod-avakaya', product_name: 'Andhra Avakaya', step_number: 2, step_description: 'Step two.' },
      { id: 'a1', product_id: 'prod-avakaya', product_name: 'Andhra Avakaya', step_number: 1, step_description: 'Step one.' },
      { id: 'a3', product_id: 'prod-avakaya', product_name: 'Andhra Avakaya', step_number: 3, step_description: 'Step three.' },
    ];
    const normalized = normalizePreparationSteps('prod-avakaya', mixedRows);
    assert.equal(normalized.length, 4);
    assert.deepEqual(normalized.map((s) => s.stepNumber), [1, 2, 3, 4]);
    assert.equal(normalized.every((s) => s.productId === 'prod-avakaya'), true);
    assert.equal(normalized[0].stepDescription, 'Step one.');
    assert.deepEqual(normalized.map((s) => formatPreparationStepNumber(s.stepNumber)), ['01', '02', '03', '04']);

    // Incomplete set (only 3 steps) must return empty so UI shows unavailable message.
    assert.deepEqual(normalizePreparationSteps('prod-avakaya', mixedRows.slice(1, 4)), []);
    // Different product request must never receive Andhra Avakaya steps.
    assert.deepEqual(normalizePreparationSteps('prod-gongura', mixedRows), []);
  });

  it('every single one of the 56 pickles round-trips cleanly through normalizePreparationSteps', () => {
    const records: { product_id: string; product_name: string; steps: string[] }[] = JSON.parse(
      read('supabase/recipe_master/newPicklePreparationSteps.json')
    );
    const allRows = records.flatMap((r) =>
      r.steps.map((step, i) => ({
        id: `${r.product_id}-${i + 1}`,
        product_id: r.product_id,
        product_name: r.product_name,
        step_number: i + 1,
        step_description: step,
      }))
    );
    assert.equal(allRows.length, 224);

    for (const r of records) {
      const result = normalizePreparationSteps(r.product_id, allRows);
      assert.equal(result.length, 4, `Expected 4 steps for ${r.product_name}`);
      assert.equal(result.every((s) => s.productId === r.product_id), true);
      assert.deepEqual(result.map((s) => s.stepDescription), r.steps);
    }
  });

  it('frontend service has zero hardcoded steps and zero service-role key exposure', () => {
    const src = read('services/newPicklePreparationService.ts');
    assert.equal(src.includes('SERVICE_ROLE'), false);
    assert.equal(src.includes('Wash raw mangoes'), false);
    assert.equal(src.includes('new_manufacturer_pickle_preparation_steps'), true);
    assert.equal(src.includes(".eq('product_id', productId)"), true);
  });

  it('Start New Batch screen keeps the required controls and removes recipe/version selectors and verification barrier UI', () => {
    const src = read('app/manufacturer/newBatchRecipeVerification.tsx');
    assert.equal(src.includes('Browse Templates'), false);
    assert.equal(src.includes('newRecipeTemplates'), false);
    assert.equal(src.includes('Select Pickle Recipe'), false);
    assert.equal(src.includes('Select Recipe Version'), false);
    assert.equal(src.includes('Verification Result'), false);
    assert.equal(src.includes('Step A · Select Your Pickle'), true);
    assert.equal(src.includes('Step B · Preparation Steps & Recipe'), true);
    assert.equal(src.includes('Preparation steps are not available for this pickle yet.'), true);
    assert.equal(src.includes('Ingredient Stock Checklist'), true);
    assert.equal(src.includes('Verify & Start Production'), true);
    assert.equal(src.includes('fetchPicklePreparationSteps'), true);
  });
});
