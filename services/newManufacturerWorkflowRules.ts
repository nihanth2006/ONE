/**
 * Manufacturer 7-step workflow — pure derivation of step status from real Supabase counters.
 *
 * A step is "Completed" only when the backend record that proves it exists
 * (a dispatched order, a saved receiving record, ledger-backed stock, a verified recipe with enough
 * ingredients, a production batch, a finished preservation, an approved finished-stock record).
 * Opening a screen or pressing a button never completes a step.
 *
 * Status meaning (plain language):
 *  - Not Started      nothing has happened in this step yet and nothing is waiting on it
 *  - Pending          waiting for someone else (supplier) or ready to be started by you
 *  - In Progress      work is under way
 *  - Action Required  you must do something now
 *  - Completed        the backend record for this step exists and nothing is outstanding
 *  - Blocked          an earlier step is incomplete; the reason is shown
 */
export type WorkflowStepStatus =
  | 'Not Started'
  | 'Pending'
  | 'In Progress'
  | 'Action Required'
  | 'Completed'
  | 'Blocked';

export type WorkflowStepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const TOTAL_WORKFLOW_STEPS = 7 as const;

export interface WorkflowStepState {
  stepNumber: WorkflowStepNumber;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  route: string;
  illustrationKey:
    | 'supplier'
    | 'receiving'
    | 'raw_stock'
    | 'recipe'
    | 'production'
    | 'preservation'
    | 'quality';
  status: WorkflowStepStatus;
  progressPct: number;
  /** One short factual line built only from real counters. */
  metricSummary: string;
  /** True when every earlier step this one depends on is satisfied. */
  dependencyMet: boolean;
  /** Plain-language reason, set whenever status is Blocked. */
  blockerReason: string | null;
  /** Plain-language sentence telling the manufacturer what to do here. */
  nextActionText: string;
  actionLabel: string;
}

export interface ManufacturerWorkflowOverview {
  steps: WorkflowStepState[];
  currentStepNumber: WorkflowStepNumber;
  currentStep: WorkflowStepState;
  completedCount: number;
  blockedCount: number;
  actionRequiredCount: number;
  totalSteps: number;
  overallProgressPct: number;
  metrics: {
    rawAvailableKg: number;
    rawReservedKg: number;
    rawLotsCount: number;
    pendingMaterialRequestsCount: number;
    pendingPaymentsCount: number;
    paidAwaitingDispatchCount: number;
    openPurchaseOrdersCount: number;
    readyToReceiveCount: number;
    verifiedRecipesCount: number;
    recipesMissingIngredientsCount: number;
    activeProductionBatchesCount: number;
    completedProductionBatchesCount: number;
    preservingBatchesCount: number;
    awaitingQaBatchesCount: number;
    finishedSaleableJars: number;
    finishedSaleableKg: number;
    availableCatalogProductsCount: number;
    totalCatalogProductsCount: number;
    productionProgressPct: number;
  };
  source: 'supabase' | 'fallback';
}

/** Every field is a count/sum read from Supabase. Nothing here is a default sample value. */
export interface WorkflowDerivationInput {
  // Step 1 — procurement
  pendingRequestsCount: number; // requests waiting for supplier / in discussion
  pendingPaymentsCount: number; // payment requests the manufacturer has not paid yet
  paidAwaitingDispatchCount: number; // paid/credit orders the supplier is still preparing
  totalPurchaseOrdersCount: number; // non-cancelled orders
  dispatchedOrDeliveredOrdersCount: number; // orders the supplier has dispatched (or later)
  // Step 2 — receiving
  awaitingReceivingCount: number;
  receiptsRecordedCount: number;
  // Step 3 — raw stock (ledger-backed lots)
  rawMaterialsInStockCount: number;
  rawLotsCount: number;
  lowStockMaterialsCount: number;
  rawAvailableKg: number;
  rawReservedKg: number;
  // Step 4 — recipes
  approvedRecipesCount: number;
  recipesMissingIngredientsCount: number;
  // Step 5–7 — batches (counts by status)
  totalBatchesCount: number;
  batchesWithoutRecipeCount: number;
  inProductionCount: number; // IN_PRODUCTION
  preservingCount: number; // MATURING
  preservationReadyCount: number; // MATURING batches awaiting the manufacturer's manual verification (no calendar involved)
  batchesWithoutShelfLifeCount: number; // QC_PENDING / NEEDS_REVIEW batches that have no validated shelf life (cannot be released)
  qcPendingCount: number; // QC_PENDING + NEEDS_REVIEW
  qcApprovedCount: number;
  qcRejectedCount: number;
  finishedStockRecordsCount: number;
  finishedSaleableJars: number;
  finishedSaleableKg: number;
  // Customer shop (info only)
  availableCatalogProductsCount: number;
  totalCatalogProductsCount: number;
  actualProductionOutputKg: number;
  plannedProductionKg: number;
}

export const WORKFLOW_STEP_DEFINITIONS: ReadonlyArray<{
  stepNumber: WorkflowStepNumber;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  route: string;
  illustrationKey: WorkflowStepState['illustrationKey'];
}> = [
  {
    stepNumber: 1,
    id: 'supplier-hub-procurement',
    title: 'Supplier Hub & Procurement',
    shortTitle: 'Procurement',
    description: 'Request materials, agree the price in chat, pay, and track supplier dispatch.',
    route: '/manufacturer/newSupplierHub',
    illustrationKey: 'supplier',
  },
  {
    stepNumber: 2,
    id: 'material-receiving',
    title: 'Material Receiving',
    shortTitle: 'Receiving',
    description: 'Confirm what actually arrived. Only the received quantity goes into stock.',
    route: '/manufacturer/newMaterialReceiving',
    illustrationKey: 'receiving',
  },
  {
    stepNumber: 3,
    id: 'raw-material-stock',
    title: 'Raw Material Stock',
    shortTitle: 'Raw Stock',
    description: 'See available raw materials, what was received and used, and the stock ledger.',
    route: '/manufacturer/newRawMaterialInventory',
    illustrationKey: 'raw_stock',
  },
  {
    stepNumber: 4,
    id: 'recipe-ingredient-validation',
    title: 'Recipe & Ingredient Validation',
    shortTitle: 'Recipe Check',
    description: 'Pick a pickle, use its verified recipe, and check you have enough ingredients.',
    route: '/manufacturer/newRecipeManagement',
    illustrationKey: 'recipe',
  },
  {
    stepNumber: 5,
    id: 'production-verification',
    title: 'Production & Verification',
    shortTitle: 'Production',
    description: 'Verify the recipe and stock, start the batch, and use up the raw materials.',
    route: '/manufacturer/newProductionManagement',
    illustrationKey: 'production',
  },
  {
    stepNumber: 6,
    id: 'preservation-maturation',
    title: 'Preservation & Maturation',
    shortTitle: 'Preservation',
    description: 'Record the actual duration and temperature of each preserved batch and confirm completion.',
    route: '/manufacturer/newPreservationManagement',
    illustrationKey: 'preservation',
  },
  {
    stepNumber: 7,
    id: 'quality-control-finished-goods',
    title: 'Quality Control & Finished Goods',
    shortTitle: 'Quality & Stock',
    description: 'Record quality and quantities, approve the batch, and release finished stock.',
    route: '/manufacturer/newQualityFinishedStock',
    illustrationKey: 'quality',
  },
];

/** Exact completion percentage rounded to 2 decimals: 1/7 = 14.29 … 7/7 = 100. */
export function computeOverallWorkflowPercent(completedCount: number): number {
  const clamped = Math.max(0, Math.min(TOTAL_WORKFLOW_STEPS, Math.floor(completedCount)));
  return Math.round((clamped / TOTAL_WORKFLOW_STEPS) * 10000) / 100;
}

type StepResult = Pick<
  WorkflowStepState,
  'status' | 'progressPct' | 'metricSummary' | 'dependencyMet' | 'blockerReason' | 'nextActionText' | 'actionLabel'
>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function deriveStep1(i: WorkflowDerivationInput): StepResult {
  const base = { dependencyMet: true, blockerReason: null };
  if (i.pendingPaymentsCount > 0) {
    return {
      ...base,
      status: 'Action Required',
      progressPct: 55,
      metricSummary: `${plural(i.pendingPaymentsCount, 'payment request')} waiting for you to pay`,
      nextActionText: 'Open Business Chat and press Pay Now on the supplier\'s payment request.',
      actionLabel: 'Pay Supplier',
    };
  }
  if (i.dispatchedOrDeliveredOrdersCount > 0) {
    const open =
      i.paidAwaitingDispatchCount > 0
        ? ` · ${plural(i.paidAwaitingDispatchCount, 'order')} being prepared`
        : '';
    return {
      ...base,
      status: 'Completed',
      progressPct: 100,
      metricSummary: `${plural(i.dispatchedOrDeliveredOrdersCount, 'order')} dispatched by supplier${open}`,
      nextActionText: 'Order more materials whenever stock runs low.',
      actionLabel: 'Order More',
    };
  }
  if (i.totalPurchaseOrdersCount > 0) {
    return {
      ...base,
      status: 'In Progress',
      progressPct: i.paidAwaitingDispatchCount > 0 ? 75 : 50,
      metricSummary:
        i.paidAwaitingDispatchCount > 0
          ? `${plural(i.paidAwaitingDispatchCount, 'paid order')} — supplier is preparing`
          : `${plural(i.totalPurchaseOrdersCount, 'order')} awaiting payment`,
      nextActionText:
        i.paidAwaitingDispatchCount > 0
          ? 'Wait for the supplier to dispatch. You will be notified.'
          : 'Agree the price in chat; the supplier will send a payment request.',
      actionLabel: 'Open Orders',
    };
  }
  if (i.pendingRequestsCount > 0) {
    return {
      ...base,
      status: 'Pending',
      progressPct: 25,
      metricSummary: `${plural(i.pendingRequestsCount, 'request')} waiting for supplier`,
      nextActionText: 'Open Business Chat with the supplier to agree quantity and price.',
      actionLabel: 'Open Chat',
    };
  }
  return {
    ...base,
    status: 'Not Started',
    progressPct: 0,
    metricSummary: 'No supplier requests yet',
    nextActionText: 'Choose a raw material in Supplier Hub and send a request.',
    actionLabel: 'Open Suppliers',
  };
}

function deriveStep2(i: WorkflowDerivationInput): StepResult {
  if (i.awaitingReceivingCount > 0) {
    return {
      status: 'Action Required',
      progressPct: i.receiptsRecordedCount > 0 ? 65 : 45,
      metricSummary: `${plural(i.awaitingReceivingCount, 'delivery', 'deliveries')} ready to check in`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Enter the quantity that actually arrived and press Confirm Received.',
      actionLabel: 'Check Deliveries',
    };
  }
  if (i.receiptsRecordedCount > 0) {
    return {
      status: 'Completed',
      progressPct: 100,
      metricSummary: `${plural(i.receiptsRecordedCount, 'delivery', 'deliveries')} received and recorded`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Nothing waiting. New deliveries appear here once the supplier dispatches.',
      actionLabel: 'View Receipts',
    };
  }
  if (i.totalPurchaseOrdersCount > 0) {
    return {
      status: 'Pending',
      progressPct: 20,
      metricSummary: 'Waiting for the supplier to dispatch',
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'The supplier has not dispatched yet. Nothing to receive.',
      actionLabel: 'View Step 2',
    };
  }
  return {
    status: 'Blocked',
    progressPct: 0,
    metricSummary: 'Needs a supplier order first',
    dependencyMet: false,
    blockerReason: 'Place and pay for a supplier order in Step 1; deliveries appear here after dispatch.',
    nextActionText: 'Complete Step 1 first.',
    actionLabel: 'View Step 2',
  };
}

function deriveStep3(i: WorkflowDerivationInput): StepResult {
  if (i.rawLotsCount === 0) {
    return {
      status: 'Blocked',
      progressPct: 0,
      metricSummary: 'No stock recorded yet',
      dependencyMet: false,
      blockerReason: 'Stock is added only when you confirm a delivery in Step 2 (or record counted opening stock).',
      nextActionText: 'Confirm a delivery in Step 2 first.',
      actionLabel: 'View Raw Stock',
    };
  }
  if (i.rawMaterialsInStockCount === 0) {
    return {
      status: 'Action Required',
      progressPct: 25,
      metricSummary: 'All recorded stock has been used',
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Order and receive more raw material (Steps 1–2).',
      actionLabel: 'View Raw Stock',
    };
  }
  if (i.lowStockMaterialsCount > 0) {
    return {
      status: 'Action Required',
      progressPct: 80,
      metricSummary: `${plural(i.rawMaterialsInStockCount, 'material')} in stock · ${i.lowStockMaterialsCount} low`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Some materials are below their minimum. Order more in Step 1.',
      actionLabel: 'View Raw Stock',
    };
  }
  return {
    status: 'Completed',
    progressPct: 100,
    metricSummary: `${plural(i.rawMaterialsInStockCount, 'material')} in stock · ${plural(i.rawLotsCount, 'lot')}`,
    dependencyMet: true,
    blockerReason: null,
    nextActionText: 'Stock is healthy. Review the ledger any time.',
    actionLabel: 'View Raw Stock',
  };
}

function deriveStep4(i: WorkflowDerivationInput): StepResult {
  if (i.approvedRecipesCount === 0) {
    // A recipe can be submitted at any time, but it only becomes urgent once there is stock to produce from.
    const urgent = i.rawMaterialsInStockCount > 0;
    return {
      status: urgent ? 'Action Required' : 'Not Started',
      progressPct: 0,
      metricSummary: 'No verified recipe available yet',
      dependencyMet: true,
      blockerReason: null,
      nextActionText:
        'Production needs a lab-verified recipe (validated shelf life and maturation). Open the recipe library, choose a verified recipe assigned to you and select it.',
      actionLabel: 'Open Recipes',
    };
  }
  if (i.rawMaterialsInStockCount === 0) {
    return {
      status: 'Blocked',
      progressPct: 20,
      metricSummary: `${plural(i.approvedRecipesCount, 'verified recipe')} · no raw stock`,
      dependencyMet: false,
      blockerReason: 'There is no raw material in stock to check against. Receive stock in Steps 2–3 first.',
      nextActionText: 'Receive raw materials first.',
      actionLabel: 'Open Recipes',
    };
  }
  if (i.recipesMissingIngredientsCount > 0) {
    return {
      status: 'Action Required',
      progressPct: 60,
      metricSummary: `${i.recipesMissingIngredientsCount} of ${i.approvedRecipesCount} verified recipes lack an ingredient`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Open a recipe to see which ingredient is short, then order it in Step 1.',
      actionLabel: 'Check Ingredients',
    };
  }
  return {
    status: 'Completed',
    progressPct: 100,
    metricSummary: `${plural(i.approvedRecipesCount, 'verified recipe')} with ingredients available`,
    dependencyMet: true,
    blockerReason: null,
    nextActionText: 'Pick a pickle and start production in Step 5.',
    actionLabel: 'Browse Recipes',
  };
}

function deriveStep5(i: WorkflowDerivationInput, s4: StepResult): StepResult {
  const flag =
    i.batchesWithoutRecipeCount > 0
      ? ` · ${i.batchesWithoutRecipeCount} started without a verified recipe`
      : '';
  if (i.inProductionCount > 0) {
    return {
      status: 'In Progress',
      progressPct: 65,
      metricSummary: `${plural(i.inProductionCount, 'batch', 'batches')} in production${flag}`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Finish the batch to move it into preservation.',
      actionLabel: 'Open Production',
    };
  }
  if (i.batchesWithoutRecipeCount > 0) {
    return {
      status: 'Action Required',
      progressPct: 80,
      metricSummary: `${plural(i.totalBatchesCount, 'batch', 'batches')} produced${flag}`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'A batch was started without a verified recipe, so it has no validated shelf life. Link your verified recipe to that batch before releasing it.',
      actionLabel: 'Open Quality Control',
    };
  }
  if (i.totalBatchesCount > 0) {
    return {
      status: 'Completed',
      progressPct: 100,
      metricSummary: `${plural(i.totalBatchesCount, 'batch', 'batches')} produced${flag}`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Start another batch whenever you are ready.',
      actionLabel: 'Start Batch',
    };
  }
  if (s4.status !== 'Completed') {
    return {
      status: 'Blocked',
      progressPct: 0,
      metricSummary: 'Needs a verified recipe and enough ingredients',
      dependencyMet: false,
      blockerReason:
        i.approvedRecipesCount === 0
          ? 'There is no verified recipe yet. Submit a recipe for approval in Step 4.'
          : s4.blockerReason ?? 'Step 4 must show enough ingredients for a verified recipe before a batch can start.',
      nextActionText: 'Complete Step 4 first.',
      actionLabel: 'Open Production',
    };
  }
  return {
    status: 'Pending',
    progressPct: 15,
    metricSummary: 'Ready to start your first batch',
    dependencyMet: true,
    blockerReason: null,
    nextActionText: 'Select a pickle, enter the quantity and press Verify & Start Production.',
    actionLabel: 'Start Batch',
  };
}

function deriveStep6(i: WorkflowDerivationInput): StepResult {
  if (i.totalBatchesCount === 0) {
    return {
      status: 'Blocked',
      progressPct: 0,
      metricSummary: 'No batch to preserve yet',
      dependencyMet: false,
      blockerReason: 'Start a production batch in Step 5 first.',
      nextActionText: 'Complete Step 5 first.',
      actionLabel: 'Open Preservation',
    };
  }
  if (i.preservingCount > 0) {
    return {
      status: 'Action Required',
      progressPct: 55,
      metricSummary: `${plural(i.preservingCount, 'batch', 'batches')} awaiting preservation verification`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Enter the actual preservation duration (days) and temperature, then confirm completion. No calendar wait applies.',
      actionLabel: 'Verify Preservation',
    };
  }
  if (i.qcPendingCount + i.qcApprovedCount + i.qcRejectedCount > 0) {
    return {
      status: 'Completed',
      progressPct: 100,
      metricSummary: `${plural(i.qcPendingCount + i.qcApprovedCount + i.qcRejectedCount, 'batch', 'batches')} with verified preservation`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Nothing waiting in preservation.',
      actionLabel: 'View Preservation',
    };
  }
  return {
    status: 'Pending',
    progressPct: 20,
    metricSummary: 'Batch is still in production',
    dependencyMet: true,
    blockerReason: null,
    nextActionText: 'Finish production; preservation starts after that.',
    actionLabel: 'Open Preservation',
  };
}

function deriveStep7(i: WorkflowDerivationInput): StepResult {
  const shop =
    i.availableCatalogProductsCount > 0
      ? ` · ${i.availableCatalogProductsCount}/${i.totalCatalogProductsCount} pickles live in shop`
      : '';
  if (i.qcPendingCount > 0) {
    return {
      status: 'Action Required',
      progressPct: 55,
      metricSummary: `${plural(i.qcPendingCount, 'batch', 'batches')} waiting for quality check${i.batchesWithoutShelfLifeCount > 0 ? ` · ${i.batchesWithoutShelfLifeCount} cannot be released: no validated shelf life` : ''}`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: i.batchesWithoutShelfLifeCount > 0
        ? 'Record the inspection. A batch without a validated shelf life cannot be released until its verified recipe is linked.'
        : 'Record quantities and quality, then approve to release finished stock.',
      actionLabel: 'Inspect Batch',
    };
  }
  if (i.qcApprovedCount > 0 && i.finishedStockRecordsCount > 0) {
    return {
      status: 'Completed',
      progressPct: 100,
      metricSummary: `${i.finishedSaleableJars} jars (${i.finishedSaleableKg.toFixed(1)} kg) in finished stock${shop}`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Finished stock is released. Check availability any time.',
      actionLabel: 'View Finished Stock',
    };
  }
  if (i.qcRejectedCount > 0) {
    return {
      status: 'Pending',
      progressPct: 20,
      metricSummary: `${plural(i.qcRejectedCount, 'batch', 'batches')} rejected · no stock released`,
      dependencyMet: true,
      blockerReason: null,
      nextActionText: 'Rejected batches never enter finished stock.',
      actionLabel: 'View Finished Stock',
    };
  }
  return {
    status: 'Blocked',
    progressPct: 0,
    metricSummary: i.preservingCount > 0 ? 'Locked until preservation finishes' : 'Locked until a batch is preserved',
    dependencyMet: false,
    blockerReason:
      i.preservingCount > 0
        ? 'Verify preservation (actual duration and temperature) in Step 6 before quality control.'
        : 'Produce a batch (Step 5) and complete its preservation (Step 6) before quality control.',
    nextActionText: 'Complete Step 6 first.',
    actionLabel: 'View Finished Stock',
  };
}

/** Pure, deterministic derivation of the 7-step status board. */
export function computeManufacturerWorkflowState(
  input: WorkflowDerivationInput,
  source: 'supabase' | 'fallback' = 'supabase'
): ManufacturerWorkflowOverview {
  const s1 = deriveStep1(input);
  const s2 = deriveStep2(input);
  const s3 = deriveStep3(input);
  const s4 = deriveStep4(input);
  const s5 = deriveStep5(input, s4);
  const s6 = deriveStep6(input);
  const s7 = deriveStep7(input);
  const byNumber: Record<WorkflowStepNumber, StepResult> = { 1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7 };

  const steps: WorkflowStepState[] = WORKFLOW_STEP_DEFINITIONS.map((def) => ({
    ...def,
    ...byNumber[def.stepNumber],
  }));

  const completedCount = steps.filter((s) => s.status === 'Completed').length;
  const blockedCount = steps.filter((s) => s.status === 'Blocked').length;
  const actionRequiredCount = steps.filter((s) => s.status === 'Action Required').length;
  const overallProgressPct = computeOverallWorkflowPercent(completedCount);

  // "Do this next": things waiting on you first, then work under way, then anything ready to start.
  const activeStep =
    steps.find((s) => s.status === 'Action Required') ||
    steps.find((s) => s.status === 'In Progress') ||
    steps.find((s) => s.status === 'Pending' && s.dependencyMet) ||
    steps.find((s) => s.status === 'Not Started') ||
    steps.find((s) => s.status === 'Blocked') ||
    steps[steps.length - 1];

  const productionProgressPct =
    input.plannedProductionKg > 0
      ? Math.min(100, Math.round((input.actualProductionOutputKg / input.plannedProductionKg) * 100))
      : overallProgressPct;

  return {
    steps,
    currentStepNumber: activeStep.stepNumber,
    currentStep: activeStep,
    completedCount,
    blockedCount,
    actionRequiredCount,
    totalSteps: TOTAL_WORKFLOW_STEPS,
    overallProgressPct,
    metrics: {
      rawAvailableKg: input.rawAvailableKg,
      rawReservedKg: input.rawReservedKg,
      rawLotsCount: input.rawLotsCount,
      pendingMaterialRequestsCount: input.pendingRequestsCount,
      pendingPaymentsCount: input.pendingPaymentsCount,
      paidAwaitingDispatchCount: input.paidAwaitingDispatchCount,
      openPurchaseOrdersCount: input.totalPurchaseOrdersCount,
      readyToReceiveCount: input.awaitingReceivingCount,
      verifiedRecipesCount: input.approvedRecipesCount,
      recipesMissingIngredientsCount: input.recipesMissingIngredientsCount,
      activeProductionBatchesCount: input.inProductionCount,
      completedProductionBatchesCount: Math.max(0, input.totalBatchesCount - input.inProductionCount),
      preservingBatchesCount: input.preservingCount,
      awaitingQaBatchesCount: input.qcPendingCount,
      finishedSaleableJars: input.finishedSaleableJars,
      finishedSaleableKg: input.finishedSaleableKg,
      availableCatalogProductsCount: input.availableCatalogProductsCount,
      totalCatalogProductsCount: input.totalCatalogProductsCount,
      productionProgressPct,
    },
    source,
  };
}
