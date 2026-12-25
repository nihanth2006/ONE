import test from 'node:test';
import assert from 'node:assert/strict';
import {
  jarsIfAllPacked, parseKgInput, unconfirmedIngredients, evaluateStart, summariseQuantity,
  validateFinishedQuantity, validatePackMix, parseBestBeforeDays, BATCH_STATUS_LABEL,
} from './newSimpleProductionRules';

const line = (k: string, st: 'AVAILABLE' | 'INSUFFICIENT') => ({ materialKey: k, materialName: k.toUpperCase(), unit: 'kg', required: 10, available: st === 'AVAILABLE' ? 10 : 0, shortfall: st === 'AVAILABLE' ? 0 : 10, status: st });

test('43 kg gives 172 / 86 / 43 jars when packed in one size', () => {
  assert.deepEqual(jarsIfAllPacked(43), { '250': 172, '500': 86, '1000': 43 });
  assert.deepEqual(jarsIfAllPacked(38), { '250': 152, '500': 76, '1000': 38 });
  assert.deepEqual(jarsIfAllPacked(0.4), { '250': 1, '500': 0, '1000': 0 });
});

test('planned quantity input: only a positive KG number', () => {
  assert.equal(parseKgInput('').valid, false);
  assert.equal(parseKgInput('').error, null);
  assert.deepEqual(parseKgInput('40'), { valid: true, value: 40, error: null });
  assert.equal(parseKgInput('0').valid, false);
  assert.equal(parseKgInput('-3').valid, false);
  assert.equal(parseKgInput('4.1234').error, 'Use at most 3 decimal places.');
  assert.equal(parseKgInput('abc').valid, false);
});

test('start is allowed once quantity is valid and EVERY ingredient is ticked; recorded stock plays no part; no recipe/assignment/verification blocker exists', () => {
  const lines = [line('tomato', 'INSUFFICIENT'), line('salt', 'AVAILABLE')];
  assert.deepEqual(unconfirmedIngredients(lines, {}).map((l) => l.materialKey), ['tomato', 'salt']);
  const base = { hasDraft: true, quantityValid: true, hasRecipe: true, checked: true, serverOk: true, lines };
  const blocked = evaluateStart({ ...base, confirmed: { salt: true } });
  assert.equal(blocked.canStart, false);
  assert.match(blocked.reasons[0], /Please confirm the ingredient: TOMATO/);
  assert.equal(evaluateStart({ ...base, confirmed: { tomato: true, salt: true } }).canStart, true);
  // a fully stocked ingredient still has to be ticked: the tick, not the stock, is the authority
  assert.equal(evaluateStart({ ...base, lines: [line('salt', 'AVAILABLE')], confirmed: {} }).canStart, false);
  for (const r of [blocked.reasons.join(' ')]) assert.doesNotMatch(r, /assign|verified recipe|approval|No recipe exists|stock|short|insufficient/i);
});

test('start is blocked without a draft, quantity or a completed check', () => {
  const b = { hasRecipe: true, serverOk: true, lines: [], confirmed: {} };
  assert.equal(evaluateStart({ ...b, hasDraft: false, quantityValid: true, checked: true }).canStart, false);
  assert.equal(evaluateStart({ ...b, hasDraft: true, quantityValid: false, checked: false }).canStart, false);
  assert.equal(evaluateStart({ ...b, hasDraft: true, quantityValid: true, checked: false }).canStart, false);
});

test('planned 45 kg vs finished 43 kg shows a 2 kg difference; 40 vs 38 shows 2', () => {
  assert.deepEqual(summariseQuantity(45, 43), { plannedKg: 45, finishedKg: 43, wastageKg: 0, differenceKg: 2 });
  assert.equal(summariseQuantity(40, 38, 1).differenceKg, 2);
  assert.equal(summariseQuantity(40, 40).differenceKg, 0);
  assert.equal(Object.is(summariseQuantity(40, 40).differenceKg, -0), false);
});

test('finished quantity entry: needs only a KG number; wastage optional; no ratings, pH or shelf life involved', () => {
  assert.equal(validateFinishedQuantity(45, '43', '').ok, true);
  assert.equal(validateFinishedQuantity(45, '43', '2').wastageKg, 2);
  assert.equal(validateFinishedQuantity(45, '', '').ok, false);
  assert.equal(validateFinishedQuantity(45, '43', 'x').ok, false);
  assert.equal(validateFinishedQuantity(45, '60', '').ok, false);
  const src = JSON.stringify(validateFinishedQuantity(45, '43', ''));
  assert.doesNotMatch(src, /shelf|taste|ph|rating/i);
});

test('packaging mix: 40 x 250 g + 30 x 500 g + 18 x 1 kg = 43 kg is valid; over-allocation is blocked; blank sizes are zero', () => {
  const ok = validatePackMix(43, { '250': '40', '500': '30', '1000': '18' });
  assert.equal(ok.ok, true);
  assert.equal(ok.packedGrams, 43000);
  assert.equal(ok.remainingGrams, 0);
  assert.equal(ok.totalJars, 88);
  const over = validatePackMix(43, { '250': '40', '500': '30', '1000': '19' });
  assert.equal(over.ok, false);
  assert.match(over.errors[0], /more than the 43 kg/);
  const part = validatePackMix(43, { '1000': '40' });
  assert.equal(part.ok, true);
  assert.equal(part.remainingGrams, 3000);
  assert.equal(validatePackMix(43, {}).ok, false);
  assert.equal(validatePackMix(43, { '250': '1.5' }).ok, false);
});

test('best-before is requested only as a whole number of days and is never defaulted', () => {
  assert.equal(parseBestBeforeDays('').valid, false);
  assert.equal(parseBestBeforeDays('').error, null);
  assert.equal(parseBestBeforeDays('365').value, 365);
  assert.equal(parseBestBeforeDays('0').valid, false);
  assert.equal(parseBestBeforeDays('2000').valid, false);
});

test('status labels never claim an approval stage', () => {
  assert.equal(BATCH_STATUS_LABEL.DRAFT, 'Draft');
  assert.equal(BATCH_STATUS_LABEL.QC_APPROVED, 'Quantity confirmed');
  for (const v of Object.values(BATCH_STATUS_LABEL)) assert.doesNotMatch(v, /approved|verification/i);
});
