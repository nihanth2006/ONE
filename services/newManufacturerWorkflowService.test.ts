import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeManufacturerWorkflowState,
  computeOverallWorkflowPercent,
  TOTAL_WORKFLOW_STEPS,
  WorkflowDerivationInput,
} from './newManufacturerWorkflowRules';

function baseInput(overrides: Partial<WorkflowDerivationInput> = {}): WorkflowDerivationInput {
  return {
    openRequirementsCount: 0,
    acceptedRequirementsCount: 0,
    totalPurchaseOrdersCount: 0,
    awaitingReceivingCount: 0,
    receivedOrdersCount: 0,
    rawAvailableKg: 0,
    rawReservedKg: 0,
    rawTotalAcceptedKg: 0,
    rawLotsCount: 0,
    lowStockIngredientCount: 0,
    verifiedBatchesCount: 0,
    activeProductionBatchesCount: 0,
    completedProductionBatchesCount: 0,
    preservingBatchesCount: 0,
    readyForQaCount: 0,
    releasedBatchesCount: 0,
    finishedSaleableJars: 0,
    finishedSaleableKg: 0,
    availableCatalogProductsCount: 0,
    totalCatalogProductsCount: 56,
    actualProductionOutputKg: 0,
    plannedProductionKg: 0,
    ...overrides,
  };
}

describe('Manufacturer 7-Step Workflow Progression, Percentages & Dependency Locks', () => {
  it('exposes exactly 7 workflow steps with no obsolete Step 8 stage', () => {
    const state = computeManufacturerWorkflowState(baseInput());
    assert.equal(TOTAL_WORKFLOW_STEPS, 7);
    assert.equal(state.steps.length, 7);
    assert.equal(state.totalSteps, 7);
    assert.deepEqual(
      state.steps.map((s) => s.stepNumber),
      [1, 2, 3, 4, 5, 6, 7]
    );
    assert.equal(state.steps.some((s) => s.id === 'customer-explore-stock'), false);
    assert.equal(state.currentStepNumber, 1);
    assert.equal(state.steps[0].status, 'Ready to Start');
    assert.equal(state.steps[1].status, 'Blocked');
    assert.equal(state.steps[2].status, 'Blocked');
    assert.equal(state.steps[4].status, 'Blocked');
    assert.equal(state.steps[5].status, 'Blocked');
    assert.equal(state.steps[6].status, 'Blocked');
    assert.equal(state.overallProgressPct, 0);
  });

  it('computes exact 7-step progress percentages (0/7 to 7/7)', () => {
    assert.equal(computeOverallWorkflowPercent(0), 0);
    assert.equal(computeOverallWorkflowPercent(1), 14.29);
    assert.equal(computeOverallWorkflowPercent(2), 28.57);
    assert.equal(computeOverallWorkflowPercent(3), 42.86);
    assert.equal(computeOverallWorkflowPercent(4), 57.14);
    assert.equal(computeOverallWorkflowPercent(5), 71.43);
    assert.equal(computeOverallWorkflowPercent(6), 85.71);
    assert.equal(computeOverallWorkflowPercent(7), 100);
  });

  it('enforces Step 5 dependency until raw stock and recipe selection are ready', () => {
    const stockOnly = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 50,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 0,
      })
    );
    assert.equal(stockOnly.completedCount, 3);
    assert.equal(stockOnly.overallProgressPct, 42.86);
    assert.equal(stockOnly.steps[2].status, 'Completed');
    assert.equal(stockOnly.steps[3].status, 'Ready to Start');
    assert.equal(stockOnly.steps[4].status, 'Action Required');
    assert.equal(stockOnly.steps[4].dependencyMet, false);
    assert.equal(stockOnly.currentStepNumber, 5);

    const verifiedAndReady = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 50,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 1,
      })
    );
    assert.equal(verifiedAndReady.completedCount, 4);
    assert.equal(verifiedAndReady.overallProgressPct, 57.14);
    assert.equal(verifiedAndReady.steps[3].status, 'Completed');
    assert.equal(verifiedAndReady.steps[4].dependencyMet, true);
    assert.equal(verifiedAndReady.steps[4].status, 'Ready to Start');
  });

  it('locks Step 6 until Step 5 production completes, and locks Step 7 during preservation', () => {
    const inProduction = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 40,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 1,
        activeProductionBatchesCount: 1,
      })
    );
    assert.equal(inProduction.steps[4].status, 'In Progress');
    assert.equal(inProduction.steps[5].status, 'Blocked');
    assert.equal(inProduction.steps[5].dependencyMet, false);
    assert.equal(inProduction.steps[6].status, 'Blocked');
    assert.equal(inProduction.steps[6].dependencyMet, false);

    const maturing = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 40,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 1,
        preservingBatchesCount: 1,
      })
    );
    assert.equal(maturing.steps[4].status, 'Completed');
    assert.equal(maturing.steps[5].status, 'In Progress');
    assert.equal(maturing.steps[5].dependencyMet, true);
    assert.equal(maturing.steps[6].status, 'Blocked');
    assert.equal(maturing.steps[6].dependencyMet, false);
    assert.match(maturing.steps[6].blockerReason ?? '', /Step 6/);
    assert.equal(maturing.completedCount, 5);
    assert.equal(maturing.overallProgressPct, 71.43);
  });

  it('marks 7/7 = 100% completed when QC approves stock and retains Customer Shop sync metrics', () => {
    const completed = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 2,
        receivedOrdersCount: 2,
        rawAvailableKg: 45,
        rawTotalAcceptedKg: 95,
        rawLotsCount: 4,
        verifiedBatchesCount: 2,
        releasedBatchesCount: 1,
        finishedSaleableJars: 80,
        finishedSaleableKg: 40,
        availableCatalogProductsCount: 54,
        totalCatalogProductsCount: 56,
        actualProductionOutputKg: 50,
        plannedProductionKg: 50,
      })
    );
    assert.equal(completed.completedCount, 7);
    assert.equal(completed.overallProgressPct, 100);
    assert.equal(completed.steps[6].status, 'Completed');
    assert.match(completed.steps[6].metricSummary, /54\/56 live in shop/);
    assert.equal(completed.metrics.availableCatalogProductsCount, 54);
    assert.equal(completed.metrics.totalCatalogProductsCount, 56);
  });

  it('reports 6/7 = 85.71% when batches await final Quality Check approval', () => {
    const awaitingQc = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 35,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 1,
        readyForQaCount: 1,
      })
    );
    assert.equal(awaitingQc.completedCount, 6);
    assert.equal(awaitingQc.overallProgressPct, 85.71);
    assert.equal(awaitingQc.steps[6].status, 'Waiting for Approval');
    assert.equal(awaitingQc.currentStepNumber, 7);
  });
});
