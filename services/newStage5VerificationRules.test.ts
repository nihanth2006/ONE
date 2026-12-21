import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateStage5Ingredients,
  evaluateStage5Readiness,
  type RawLotForCheck,
  type RecipeIngredientForCheck,
} from './newStage5VerificationRules';

const baseIngredients: RecipeIngredientForCheck[] = [
  { id: 'ing-1', name: 'Raw Mango', quantityPerKg: 0.7, unit: 'kg' },
  { id: 'ing-2', name: 'Red Chilli Powder', quantityPerKg: 100, unit: 'g' },
];

const baseLots: RawLotForCheck[] = [
  {
    id: 'l-exp',
    lotCode: 'LOT-001',
    materialName: 'Raw Mango',
    unit: 'kg',
    onHandQuantity: 20,
    reservedQuantity: 0,
    expiryDate: '2026-01-01',
    status: 'ACTIVE',
  },
  {
    id: 'l-later',
    lotCode: 'LOT-003',
    materialName: 'Raw Mango',
    unit: 'kg',
    onHandQuantity: 10,
    reservedQuantity: 2,
    expiryDate: '2027-06-01',
    status: 'ACTIVE',
  },
  {
    id: 'l-soon',
    lotCode: 'LOT-002',
    materialName: 'Raw Mango',
    unit: 'kg',
    onHandQuantity: 5,
    reservedQuantity: 0,
    expiryDate: '2027-01-15',
    status: 'ACTIVE',
  },
  {
    id: 'l-chilli',
    lotCode: 'LOT-004',
    materialName: 'Red Chilli Powder',
    unit: 'kg',
    onHandQuantity: 1.5,
    reservedQuantity: 0.5,
    expiryDate: '2027-08-01',
    status: 'ACTIVE',
  },
];

describe('evaluateStage5Ingredients', () => {
  it('scales quantities dynamically, excludes expired/reserved stock, converts kg↔g, and sorts FIFO', () => {
    const lines = evaluateStage5Ingredients(baseIngredients, baseLots, 10, '2026-12-20');
    const mango = lines[0];
    assert.equal(mango.requiredQty, 7);
    assert.equal(mango.availableUsableQty, 13);
    assert.equal(mango.blockedOrExpiredQty, 20);
    assert.equal(mango.shortageQty, 0);
    assert.equal(mango.eligibility, 'READY');
    assert.deepEqual(mango.fifoLots.map((l) => l.lotCode), ['LOT-002', 'LOT-003']);
    assert.equal(mango.nearestExpiryDate, '2027-01-15');

    const chilli = lines[1];
    assert.equal(chilli.requiredQty, 1000);
    assert.equal(chilli.availableUsableQty, 1000);
    assert.equal(chilli.eligibility, 'READY');
  });

  it('flags shortfall when usable stock is below scaled requirement', () => {
    const lines = evaluateStage5Ingredients(baseIngredients, baseLots, 20, '2026-12-20');
    assert.equal(lines[0].requiredQty, 14);
    assert.equal(lines[0].shortageQty, 1);
    assert.equal(lines[0].eligibility, 'SHORTFALL');
  });

  it('flags EXPIRED_OR_BLOCKED when only expired or quarantined stock exists', () => {
    const lines = evaluateStage5Ingredients(
      [{ id: 'i1', name: 'Sesame Oil', quantityPerKg: 0.2, unit: 'L' }],
      [
        {
          id: 'l1',
          lotCode: 'LOT-OIL',
          materialName: 'Sesame Oil',
          unit: 'L',
          onHandQuantity: 10,
          reservedQuantity: 0,
          expiryDate: '2026-02-01',
          status: 'ACTIVE',
        },
      ],
      10,
      '2026-12-20'
    );
    assert.equal(lines[0].eligibility, 'EXPIRED_OR_BLOCKED');
    assert.equal(lines[0].availableUsableQty, 0);
    assert.equal(lines[0].blockedOrExpiredQty, 10);
  });

  it('flags NO_STOCK when no lots exist for the ingredient', () => {
    const lines = evaluateStage5Ingredients(
      [{ id: 'i1', name: 'Mustard Seeds', quantityPerKg: 50, unit: 'g' }],
      [],
      5,
      '2026-12-20'
    );
    assert.equal(lines[0].eligibility, 'NO_STOCK');
    assert.equal(lines[0].shortageQty, 250);
  });
});

describe('evaluateStage5Readiness', () => {
  it('blocks unapproved recipes, unchecked ingredients, invalid kg, and shortfalls', () => {
    const lines = evaluateStage5Ingredients(baseIngredients, baseLots, 10, '2026-12-20');
    const draftRes = evaluateStage5Readiness({
      recipeStatus: 'Draft',
      plannedKg: 10,
      lines,
      checkedItems: { 'ing-1': true, 'ing-2': true },
    });
    assert.equal(draftRes.canStart, false);
    assert.equal(draftRes.blockingReasons.some((r) => r.includes('Approved')), true);

    const uncheckedRes = evaluateStage5Readiness({
      recipeStatus: 'Approved',
      plannedKg: 10,
      lines,
      checkedItems: { 'ing-1': true },
    });
    assert.equal(uncheckedRes.canStart, false);

    const readyRes = evaluateStage5Readiness({
      recipeStatus: 'Approved',
      plannedKg: 10,
      lines,
      checkedItems: { 'ing-1': true, 'ing-2': true },
    });
    assert.equal(readyRes.canStart, true);
    assert.deepEqual(readyRes.blockingReasons, []);
  });
});
