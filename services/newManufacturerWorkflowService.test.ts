import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeManufacturerWorkflowState,
  computeOverallWorkflowPercent,
  TOTAL_WORKFLOW_STEPS,
  WORKFLOW_STEP_DEFINITIONS,
  WorkflowDerivationInput,
} from './newManufacturerWorkflowRules';

function baseInput(overrides: Partial<WorkflowDerivationInput> = {}): WorkflowDerivationInput {
  return {
    pendingRequestsCount: 0,
    pendingPaymentsCount: 0,
    paidAwaitingDispatchCount: 0,
    totalPurchaseOrdersCount: 0,
    dispatchedOrDeliveredOrdersCount: 0,
    awaitingReceivingCount: 0,
    receiptsRecordedCount: 0,
    rawMaterialsInStockCount: 0,
    rawLotsCount: 0,
    lowStockMaterialsCount: 0,
    rawAvailableKg: 0,
    rawReservedKg: 0,
    approvedRecipesCount: 0,
    recipesMissingIngredientsCount: 0,
    totalBatchesCount: 0,
    batchesWithoutRecipeCount: 0,
    inProductionCount: 0,
    preservingCount: 0,
    preservationReadyCount: 0,
    batchesWithoutShelfLifeCount: 0,
    qcPendingCount: 0,
    qcApprovedCount: 0,
    qcRejectedCount: 0,
    finishedStockRecordsCount: 0,
    finishedSaleableJars: 0,
    finishedSaleableKg: 0,
    availableCatalogProductsCount: 0,
    totalCatalogProductsCount: 56,
    actualProductionOutputKg: 0,
    plannedProductionKg: 0,
    ...overrides,
  };
}

const status = (o: ReturnType<typeof computeManufacturerWorkflowState>, n: number) =>
  o.steps.find((s) => s.stepNumber === n)!.status;

describe('Manufacturer 7-step workflow: structure', () => {
  it('has exactly 7 steps with the new titles and no eighth step', () => {
    const state = computeManufacturerWorkflowState(baseInput());
    assert.equal(TOTAL_WORKFLOW_STEPS, 7);
    assert.equal(state.steps.length, 7);
    assert.deepEqual(
      WORKFLOW_STEP_DEFINITIONS.map((d) => d.title),
      [
        'Supplier Hub & Procurement',
        'Material Receiving',
        'Raw Material Stock',
        'Recipe & Ingredient Validation',
        'Production & Verification',
        'Preservation & Maturation',
        'Quality Control & Finished Goods',
      ]
    );
  });

  it('uses only the six allowed statuses', () => {
    const allowed = new Set(['Not Started', 'Pending', 'In Progress', 'Action Required', 'Completed', 'Blocked']);
    const inputs = [
      baseInput(),
      baseInput({ pendingRequestsCount: 1 }),
      baseInput({ totalPurchaseOrdersCount: 1, pendingPaymentsCount: 1 }),
      baseInput({ totalBatchesCount: 1, qcPendingCount: 1 }),
    ];
    for (const i of inputs) {
      for (const s of computeManufacturerWorkflowState(i).steps) assert.ok(allowed.has(s.status), s.status);
    }
  });

  it('computes exact /7 percentages', () => {
    assert.equal(computeOverallWorkflowPercent(0), 0);
    assert.equal(computeOverallWorkflowPercent(1), 14.29);
    assert.equal(computeOverallWorkflowPercent(3), 42.86);
    assert.equal(computeOverallWorkflowPercent(6), 85.71);
    assert.equal(computeOverallWorkflowPercent(7), 100);
  });
});

describe('Manufacturer 7-step workflow: empty account (no records)', () => {
  const o = computeManufacturerWorkflowState(baseInput());
  it('step 1 is Not Started and is the next action; nothing is Completed', () => {
    assert.equal(status(o, 1), 'Not Started');
    assert.equal(o.completedCount, 0);
    assert.equal(o.overallProgressPct, 0);
    assert.equal(o.currentStepNumber, 1);
  });
  it('downstream steps are blocked with a plain-language reason', () => {
    for (const n of [2, 3, 6, 7]) {
      const s = o.steps.find((x) => x.stepNumber === n)!;
      assert.equal(s.status, 'Blocked', `step ${n}`);
      assert.ok(s.blockerReason && s.blockerReason.length > 10, `step ${n} needs a reason`);
    }
    const s5 = o.steps.find((x) => x.stepNumber === 5)!;
    assert.equal(s5.status, 'Blocked');
    assert.ok(s5.blockerReason);
  });
});

describe('Step completion requires the backend record', () => {
  it('step 1 is not complete until the supplier has dispatched an order', () => {
    const paidNotDispatched = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 1, paidAwaitingDispatchCount: 1 })
    );
    assert.equal(status(paidNotDispatched, 1), 'In Progress');
    const dispatched = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 1, dispatchedOrDeliveredOrdersCount: 1, awaitingReceivingCount: 1 })
    );
    assert.equal(status(dispatched, 1), 'Completed');
  });

  it('step 1 needs action while a payment request is unpaid, even if an earlier order shipped', () => {
    const o = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 2, dispatchedOrDeliveredOrdersCount: 1, pendingPaymentsCount: 1 })
    );
    assert.equal(status(o, 1), 'Action Required');
  });

  it('a request alone is Pending, not Completed', () => {
    const o = computeManufacturerWorkflowState(baseInput({ pendingRequestsCount: 2 }));
    assert.equal(status(o, 1), 'Pending');
  });

  it('step 2: Action Required while a delivery awaits confirmation; Completed only once a receipt exists', () => {
    const waiting = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 1, dispatchedOrDeliveredOrdersCount: 1, awaitingReceivingCount: 1 })
    );
    assert.equal(status(waiting, 2), 'Action Required');
    const notDispatched = computeManufacturerWorkflowState(baseInput({ totalPurchaseOrdersCount: 1 }));
    assert.equal(status(notDispatched, 2), 'Pending');
    const received = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 1, dispatchedOrDeliveredOrdersCount: 1, receiptsRecordedCount: 1 })
    );
    assert.equal(status(received, 2), 'Completed');
  });

  it('step 3: Blocked with no ledger lots; Completed only with usable stock and nothing low', () => {
    assert.equal(status(computeManufacturerWorkflowState(baseInput()), 3), 'Blocked');
    assert.equal(
      status(computeManufacturerWorkflowState(baseInput({ rawLotsCount: 2, rawMaterialsInStockCount: 2 })), 3),
      'Completed'
    );
    assert.equal(
      status(
        computeManufacturerWorkflowState(baseInput({ rawLotsCount: 2, rawMaterialsInStockCount: 2, lowStockMaterialsCount: 1 })),
        3
      ),
      'Action Required'
    );
    assert.equal(
      status(computeManufacturerWorkflowState(baseInput({ rawLotsCount: 2, rawMaterialsInStockCount: 0 })), 3),
      'Action Required'
    );
  });

  it('step 4: not complete without a verified recipe; not complete when an ingredient is short', () => {
    const noRecipe = computeManufacturerWorkflowState(baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1 }));
    assert.equal(status(noRecipe, 4), 'Action Required');
    const noRecipeNoStock = computeManufacturerWorkflowState(baseInput());
    assert.equal(status(noRecipeNoStock, 4), 'Not Started', 'recipes are not urgent before any stock exists');
    const short = computeManufacturerWorkflowState(
      baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1, approvedRecipesCount: 3, recipesMissingIngredientsCount: 1 })
    );
    assert.equal(status(short, 4), 'Action Required');
    const ok = computeManufacturerWorkflowState(
      baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1, approvedRecipesCount: 3 })
    );
    assert.equal(status(ok, 4), 'Completed');
    const noStock = computeManufacturerWorkflowState(baseInput({ approvedRecipesCount: 3 }));
    assert.equal(status(noStock, 4), 'Blocked');
  });

  it('step 5 is blocked until step 4 is completed, then Pending (ready), In Progress, Completed', () => {
    const blocked = computeManufacturerWorkflowState(baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1 }));
    assert.equal(status(blocked, 5), 'Blocked');
    const ready = computeManufacturerWorkflowState(
      baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1, approvedRecipesCount: 1 })
    );
    assert.equal(status(ready, 5), 'Pending');
    const running = computeManufacturerWorkflowState(
      baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1, approvedRecipesCount: 1, totalBatchesCount: 1, inProductionCount: 1 })
    );
    assert.equal(status(running, 5), 'In Progress');
    const done = computeManufacturerWorkflowState(
      baseInput({ rawLotsCount: 1, rawMaterialsInStockCount: 1, approvedRecipesCount: 1, totalBatchesCount: 1, preservingCount: 1 })
    );
    assert.equal(status(done, 5), 'Completed');
  });

  it('a batch with no recipe never shows Production as Completed next to Recipe/QC Action Required (consistent statuses)', () => {
    const o = computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, batchesWithoutRecipeCount: 1, qcPendingCount: 1, batchesWithoutShelfLifeCount: 1 }));
    assert.equal(status(o, 5), 'Action Required');
    assert.match(o.steps.find((s) => s.stepNumber === 5)!.nextActionText, /Link your verified recipe/);
    assert.match(o.steps.find((s) => s.stepNumber === 7)!.metricSummary, /no validated shelf life/);
  });

  it('step 6 asks for manual verification while a batch is preserving, never a date wait', () => {
    const s6 = computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, preservingCount: 1 })).steps.find((s) => s.stepNumber === 6)!;
    assert.equal(s6.status, 'Action Required');
    assert.match(s6.nextActionText, /actual preservation duration/);
    assert.doesNotMatch(JSON.stringify(s6), /minimum preservation period|Wait until/);
  });

  it('step 5 surfaces batches that were started without a verified recipe instead of hiding them', () => {
    const o = computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, batchesWithoutRecipeCount: 1, qcPendingCount: 1 }));
    const s5 = o.steps.find((s) => s.stepNumber === 5)!;
    assert.match(s5.metricSummary, /without a verified recipe/);
  });

  it('step 6 progression: Blocked → Pending → Action Required (manual verification, no calendar) → Completed', () => {
    assert.equal(status(computeManufacturerWorkflowState(baseInput()), 6), 'Blocked');
    assert.equal(status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, inProductionCount: 1 })), 6), 'Pending');
    assert.equal(status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, preservingCount: 1 })), 6), 'Action Required');
    assert.equal(status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, qcPendingCount: 1 })), 6), 'Completed');
  });

  it('step 7: Blocked during preservation; Action Required at QC; Completed only with approved + finished stock record', () => {
    const during = computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, preservingCount: 1 }));
    assert.equal(status(during, 7), 'Blocked');
    assert.match(during.steps[6].blockerReason ?? '', /Step 6/);
    assert.equal(
      status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, qcPendingCount: 1 })), 7),
      'Action Required'
    );
    assert.equal(
      status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, qcApprovedCount: 1 })), 7),
      'Blocked',
      'approved without a finished-stock record must not count as completed'
    );
    assert.equal(
      status(
        computeManufacturerWorkflowState(
          baseInput({ totalBatchesCount: 1, qcApprovedCount: 1, finishedStockRecordsCount: 1, finishedSaleableJars: 40, finishedSaleableKg: 20 })
        ),
        7
      ),
      'Completed'
    );
    assert.equal(
      status(computeManufacturerWorkflowState(baseInput({ totalBatchesCount: 1, qcRejectedCount: 1 })), 7),
      'Pending',
      'a rejected batch never completes the step'
    );
  });
});

describe('Next action selection', () => {
  it('picks the earliest step that needs the manufacturer', () => {
    const o = computeManufacturerWorkflowState(
      baseInput({ totalPurchaseOrdersCount: 1, dispatchedOrDeliveredOrdersCount: 1, awaitingReceivingCount: 1 })
    );
    assert.equal(o.currentStepNumber, 2);
  });

  it('empty account points to step 1', () => {
    assert.equal(computeManufacturerWorkflowState(baseInput()).currentStepNumber, 1);
  });

  it('mirrors the live account: 1 received order, 1 lot, 1 batch awaiting QC, 0 verified recipes', () => {
    const o = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        dispatchedOrDeliveredOrdersCount: 1,
        receiptsRecordedCount: 1,
        rawLotsCount: 1,
        rawMaterialsInStockCount: 1,
        totalBatchesCount: 1,
        batchesWithoutRecipeCount: 1,
        qcPendingCount: 1,
      })
    );
    assert.deepEqual(
      o.steps.map((s) => s.status),
      ['Completed', 'Completed', 'Completed', 'Action Required', 'Action Required', 'Completed', 'Action Required']
    );
    assert.equal(o.completedCount, 4);
    assert.equal(o.currentStepNumber, 4, 'missing verified recipe is the earliest outstanding action');
  });

  it('all done = 7/7 and 100%', () => {
    const o = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        dispatchedOrDeliveredOrdersCount: 1,
        receiptsRecordedCount: 1,
        rawLotsCount: 1,
        rawMaterialsInStockCount: 1,
        approvedRecipesCount: 1,
        totalBatchesCount: 1,
        qcApprovedCount: 1,
        finishedStockRecordsCount: 1,
        finishedSaleableJars: 10,
        finishedSaleableKg: 5,
      })
    );
    assert.equal(o.completedCount, 7);
    assert.equal(o.overallProgressPct, 100);
  });
});
