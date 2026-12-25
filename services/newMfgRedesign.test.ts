// Pure logic for the manufacturer redesign: packet conversion, pricing formula, four-stage workflow.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PACKET_GRAMS, checkMix, convertStock, kgToGrams, lineAmount, packetsFromKg, packetLabel } from './newPacketConversion';
import { MARGIN_PRESETS, marginOf, pricesForSizes, sellingPrice, totalCost } from './newPricingMath';
import { STAGES, buildStages, firstStageWithWork } from './newMfgStages';
import { buildSections } from './newManufacturerSectionsRules';
import { computePackingPlan } from './newJarPackagingRules';

describe('packet conversion', () => {
  it('converts 10 kg exactly as specified', () => {
    const rows = Object.fromEntries(convertStock(10).map((r) => [r.grams, r.packets]));
    assert.deepEqual(rows, { 10: 1000, 20: 500, 50: 200, 100: 100, 250: 40, 500: 20, 1000: 10 });
  });
  it('floors partial packets and reports the leftover grams', () => {
    const r = convertStock(1.1).find((x) => x.grams === 500)!;
    assert.equal(r.packets, 2); assert.equal(r.leftoverGrams, 100);
  });
  it('handles decimal kg without floating drift', () => {
    assert.equal(kgToGrams(0.1 + 0.2), 300);
    assert.equal(packetsFromKg(2.5, 250), 10);
  });
  it('invalid input yields zero packets, never negative or NaN', () => {
    assert.equal(packetsFromKg(-3, 250), 0); assert.equal(packetsFromKg(NaN, 250), 0); assert.equal(packetsFromKg(5, 0), 0);
  });
  it('mixed sizes: 50 x 250 g + 20 x 500 g uses 22.5 kg and leaves 22.5 kg of 45 kg', () => {
    const r = checkMix([{ grams: 250, packets: 50 }, { grams: 500, packets: 20 }], 45);
    assert.equal(r.ok, true); assert.equal(r.usedKg, 22.5); assert.equal(r.remainingKg, 22.5);
  });
  it('never allows an allocation beyond saleable stock', () => {
    const r = checkMix([{ grams: 1000, packets: 11 }], 10);
    assert.equal(r.ok, false); assert.match(r.error!, /only 10 kg/);
  });
  it('rejects unsupported sizes and fractional packets', () => {
    assert.equal(checkMix([{ grams: 300, packets: 1 }], 10).ok, false);
    assert.equal(checkMix([{ grams: 250, packets: 1.5 }], 10).ok, false);
  });
  it('line amount is exact kg x price', () => {
    assert.equal(lineAmount(6, 250, 450), 675); assert.equal(lineAmount(1, 1000, 450), 450);
  });
  it('labels sizes', () => { assert.equal(packetLabel(1000), '1 kg'); assert.equal(packetLabel(250), '250 g'); assert.equal(PACKET_GRAMS.length, 7); });
});

describe('packaging calculator (existing engine) matches the specified examples', () => {
  it('45 kg splits into 180 x 250 g, 90 x 500 g or 45 x 1 kg with nothing left over', () => {
    for (const [key, jars] of [['250', '180'], ['500', '90'], ['1000', '45']] as const) {
      const plan = computePackingPlan('45', { [key]: jars } as any, 45000);
      assert.equal(plan.ok, true, `${key} g plan should be accepted: ${plan.errors.join(' ')}`);
      assert.equal(plan.remainingGrams, 0);
    }
  });
  it('mixed sizes leave the remainder: 50 x 250 g + 20 x 500 g from 45 kg leaves 22.5 kg', () => {
    const plan = computePackingPlan('45', { '250': '50', '500': '20' } as any, 45000);
    assert.equal(plan.ok, true); assert.equal(plan.packedGrams, 22500); assert.equal(plan.remainingGrams, 22500);
  });
  it('refuses to exceed the approved quantity', () => {
    const plan = computePackingPlan('45', { '1000': '46' } as any, 45000);
    assert.equal(plan.ok, false); assert.match(plan.errors.join(' '), /exceeds/);
  });
});

describe('pricing formula', () => {
  it('Selling Price = Total Cost / (1 - margin)', () => {
    assert.equal(sellingPrice(60, 40), 100); assert.equal(sellingPrice(75, 25), 100);
  });
  it('total cost sums every cost line and ignores bad values', () => {
    assert.equal(totalCost({ ingredients: 100, oil: 20, packaging: 10, labour: 15, gas: 5, overheads: 10, additional: -5 }), 160);
    assert.equal(totalCost({ ingredients: NaN, oil: 0, packaging: 0, labour: 0, gas: 0, overheads: 0, additional: 0 }), 0);
  });
  it('refuses impossible margins or costs', () => {
    assert.equal(sellingPrice(0, 30), null); assert.equal(sellingPrice(50, 0), null); assert.equal(sellingPrice(50, 99), null);
  });
  it('per-size prices come from cost per kg and are whole rupees at or above the target', () => {
    const rows = pricesForSizes(400, 30);
    assert.deepEqual(rows.map((r) => r.label), ['250 g', '500 g', '1 kg']);
    for (const r of rows) { assert.equal(Number.isInteger(r.price), true); assert.ok(marginOf(r.cost, r.price!)! >= 29.99); }
    assert.equal(rows[2].price, Math.ceil(400 / 0.7));
  });
  it('offers 25/30/40 presets', () => { assert.deepEqual([...MARGIN_PRESETS], [25, 30, 40]); });
});

describe('four-stage workflow', () => {
  it('has exactly four stages in order', () => {
    assert.deepEqual(STAGES.map((s) => s.title), ['Procurement', 'Production', 'Quality Control & Packaging', 'Finished Goods & Customer Stock']);
  });
  it('no step routes to raw stock, ledgers, chat or More tools (no duplicates with other tabs)', () => {
    for (const st of STAGES) for (const step of st.steps) {
      assert.doesNotMatch(step.route, /newRawMaterialInventory|newInventory|newBusinessChat|cost-simulator|demand-forecasting/);
    }
  });
  it('merges live counts and never fabricates a count for steps without one', () => {
    const sections = buildSections({ pendingRequests: 2, qcPending: 3, awaitingReceiving: 1, batches: { MATURING: 4 } }, { recipeTemplatesCount: 56 });
    const stages = buildStages(sections);
    assert.equal(stages[0].steps.find((s) => s.key === 'requests')!.count, null);
    assert.equal(stages[0].steps.find((s) => s.key === 'receipt')!.count, 1);
    assert.equal(stages[2].steps.find((s) => s.key === 'qc')!.count, 3);
    assert.equal(stages[1].steps.find((s) => s.key === 'recipes')!.count, 56);
    assert.equal(firstStageWithWork(stages)!.id, 'procurement');
  });
  it('reports no work when every count is zero', () => {
    assert.equal(firstStageWithWork(buildStages(buildSections({}, {}))), null);
  });
});
