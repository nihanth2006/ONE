import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSevenStepPercentage,
  evaluateBatchReadiness,
  resolveProductAssignmentStatus,
  translateProductionStartError,
  validateProductionQuantity,
} from './newProductionStartRules';

describe('New Batch Production Start Rules (Authorization, Validation, Errors)', () => {
  it('classifies assigned, unassigned, and unknown product ownership accurately', () => {
    const assigned = new Set(['prod-mango', 'prod-lemon']);
    assert.equal(resolveProductAssignmentStatus('prod-mango', assigned), 'assigned');
    assert.equal(resolveProductAssignmentStatus('prod-gongura', assigned), 'unassigned');
    assert.equal(resolveProductAssignmentStatus('prod-mango', null), 'unknown');
    assert.equal(resolveProductAssignmentStatus('', assigned), 'unknown');
  });

  it('validates KG production quantity strictly', () => {
    assert.equal(validateProductionQuantity('').valid, false);
    assert.equal(validateProductionQuantity('   ').valid, false);
    assert.equal(validateProductionQuantity('0').valid, false);
    assert.equal(validateProductionQuantity('-5').valid, false);
    assert.equal(validateProductionQuantity('abc').valid, false);
    assert.equal(validateProductionQuantity('12.3456').valid, false);

    const okInt = validateProductionQuantity('25');
    assert.equal(okInt.valid, true);
    assert.equal(okInt.value, 25);

    const okDec = validateProductionQuantity('12.5');
    assert.equal(okDec.valid, true);
    assert.equal(okDec.value, 12.5);
  });

  it('allows any selected pickle without admin assignment and blocks only missing pickle or invalid quantity', () => {
    const withoutAssignment = evaluateBatchReadiness({
      hasProduct: true,
      productName: 'Andhra Avakaya',
      assignmentStatus: 'unassigned',
      quantityInput: '45',
      hasPrepSteps: true,
      ingredientCount: 4,
      readyIngredientCount: 4,
      shortageIngredientCount: 0,
    });
    assert.equal(withoutAssignment.canStart, true);
    assert.equal(withoutAssignment.blockingReasons.length, 0);
    assert.equal(
      withoutAssignment.prerequisites.some((p) => /assignment required/i.test(p.detail)),
      false
    );

    const noProduct = evaluateBatchReadiness({
      hasProduct: false,
      productName: '',
      quantityInput: '20',
      hasPrepSteps: false,
      ingredientCount: 0,
      readyIngredientCount: 0,
      shortageIngredientCount: 0,
    });
    assert.equal(noProduct.canStart, false);
    assert.match(noProduct.blockingReasons[0], /Select a pickle/i);

    const badQty = evaluateBatchReadiness({
      hasProduct: true,
      productName: 'Mango Pickle',
      quantityInput: '',
      hasPrepSteps: true,
      ingredientCount: 4,
      readyIngredientCount: 4,
      shortageIngredientCount: 0,
    });
    assert.equal(badQty.canStart, false);
    assert.equal(badQty.quantity.valid, false);
  });

  it('translates 42501 legacy assignment and auth errors into clear, actionable messages', () => {
    const assignmentErr = translateProductionStartError({
      code: '42501',
      message: 'This product is not assigned to your manufacturing unit.',
    });
    assert.equal(assignmentErr.category, 'assignment');
    assert.doesNotMatch(assignmentErr.userMessage, /not assigned|administrator/i);
    assert.match(assignmentErr.technicalDetail, /42501/);

    const authErr = translateProductionStartError({
      code: '42501',
      message: 'Only approved manufacturers can produce.',
    });
    assert.equal(authErr.category, 'auth');
    assert.match(authErr.userMessage, /not approved/i);

    const stockErr = translateProductionStartError({
      code: 'P0001',
      message: 'Insufficient Chilli Powder: need 2, usable 0.5.',
    });
    // recorded stock never produces a "not enough raw material" message any more
    assert.notEqual(stockErr.category, 'stock');
    assert.doesNotMatch(stockErr.userMessage, /Not enough raw material|insufficient|short/i);

    const networkErr = translateProductionStartError({
      code: '',
      message: 'Failed to fetch',
    });
    assert.equal(networkErr.category, 'network');
    assert.match(networkErr.userMessage, /internet connection/i);

    const presNullErr = translateProductionStartError({
      code: '23502',
      message: 'null value in column "recipe_id" of relation "new_batch_preservation" violates not-null constraint',
    });
    assert.equal(presNullErr.category, 'validation');
    assert.match(presNullErr.userMessage, /complete it and try again/i);
    assert.match(presNullErr.technicalDetail, /23502/);
  });

  it('blocks start until the server check passes and surfaces its errors', () => {
    const base = {
      hasProduct: true, productName: 'Avakaya', quantityInput: '100', hasPrepSteps: true,
      ingredientCount: 2, readyIngredientCount: 2, shortageIngredientCount: 0,
    };
    const pending = evaluateBatchReadiness({ ...base, serverCheck: { checked: false, ok: false, errors: [] } });
    assert.equal(pending.canStart, false);
    const noRecipe = evaluateBatchReadiness({
      ...base,
      serverCheck: { checked: true, ok: false, errors: ['No recipe exists for this pickle yet. Choose a recipe from the library or create your own recipe first.'] },
    });
    assert.equal(noRecipe.canStart, false);
    assert.match(noRecipe.blockingReasons[0], /no recipe exists/i);
    assert.doesNotMatch(noRecipe.blockingReasons[0], /verified|assigned|administrator/i);
    const ok = evaluateBatchReadiness({ ...base, serverCheck: { checked: true, ok: true, errors: [] } });
    assert.equal(ok.canStart, true);
    assert.equal(translateProductionStartError({ code: 'P0001', message: 'No recipe exists for this pickle yet.' }).category, 'recipe');
    assert.equal(translateProductionStartError({ code: 'P0001', message: 'An identical batch was just started.' }).category, 'duplicate');
  });

  it('computes exact 7-step completion percentages for all 8 states (0..7)', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 6, 7].map((n) => computeSevenStepPercentage(n)),
      [0, 14.29, 28.57, 42.86, 57.14, 71.43, 85.71, 100]
    );
  });
});
