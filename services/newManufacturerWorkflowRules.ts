export type WorkflowStepStatus =
  | 'Not Started'
  | 'Ready to Start'
  | 'In Progress'
  | 'Waiting for Approval'
  | 'Completed'
  | 'Action Required'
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
  metricSummary: string;
  dependencyMet: boolean;
  blockerReason: string | null;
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
    openPurchaseOrdersCount: number;
    readyToReceiveCount: number;
    verifiedRecipesCount: number;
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

export interface WorkflowDerivationInput {
  openRequirementsCount: number;
  acceptedRequirementsCount: number;
  totalPurchaseOrdersCount: number;
  awaitingReceivingCount: number;
  receivedOrdersCount: number;
  rawAvailableKg: number;
  rawReservedKg: number;
  rawTotalAcceptedKg: number;
  rawLotsCount: number;
  lowStockIngredientCount: number;
  verifiedBatchesCount: number;
  activeProductionBatchesCount: number;
  completedProductionBatchesCount: number;
  preservingBatchesCount: number;
  readyForQaCount: number;
  releasedBatchesCount: number;
  finishedSaleableJars: number;
  finishedSaleableKg: number;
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
    id: 'supplier-request',
    title: 'Supplier Request',
    shortTitle: 'Supplier Request',
    description: 'Order raw ingredients and spices from verified suppliers.',
    route: '/manufacturer/newSupplierHub',
    illustrationKey: 'supplier',
  },
  {
    stepNumber: 2,
    id: 'material-receiving',
    title: 'Material Receiving',
    shortTitle: 'Material Receiving',
    description: 'Check incoming deliveries and record accepted quantities.',
    route: '/manufacturer/newMaterialReceiving',
    illustrationKey: 'receiving',
  },
  {
    stepNumber: 3,
    id: 'raw-material-stock',
    title: 'Raw Material Stock',
    shortTitle: 'Raw Stock',
    description: 'View usable raw ingredients and track expiry dates.',
    route: '/manufacturer/newRawMaterialInventory',
    illustrationKey: 'raw_stock',
  },
  {
    stepNumber: 4,
    id: 'select-pickle-recipe',
    title: 'Select Pickle Recipe',
    shortTitle: 'Select Recipe',
    description: 'Choose your pickle recipe and check preparation steps.',
    route: '/manufacturer/newRecipeManagement',
    illustrationKey: 'recipe',
  },
  {
    stepNumber: 5,
    id: 'production-verification',
    title: 'Production & Verification',
    shortTitle: 'Production',
    description: 'Start a batch, verify ingredients, and record output.',
    route: '/manufacturer/newProductionManagement',
    illustrationKey: 'production',
  },
  {
    stepNumber: 6,
    id: 'preservation-maturation',
    title: 'Preservation & Maturation',
    shortTitle: 'Preservation',
    description: 'Rest sealed batches until maturation is complete.',
    route: '/manufacturer/newPreservationManagement',
    illustrationKey: 'preservation',
  },
  {
    stepNumber: 7,
    id: 'quality-finished-stock',
    title: 'Quality Check & Finished Stock',
    shortTitle: 'Quality & Stock',
    description: 'Approve finished jars so they go live in the customer shop.',
    route: '/manufacturer/newQualityFinishedStock',
    illustrationKey: 'quality',
  },
];

/**
 * Exact 7-step completion percentage rounded to 2 decimal places:
 * 0/7 = 0%, 1/7 = 14.29%, 2/7 = 28.57%, 3/7 = 42.86%,
 * 4/7 = 57.14%, 5/7 = 71.43%, 6/7 = 85.71%, 7/7 = 100%.
 */
export function computeOverallWorkflowPercent(completedCount: number): number {
  const clamped = Math.max(0, Math.min(TOTAL_WORKFLOW_STEPS, Math.floor(completedCount)));
  return Math.round((clamped / TOTAL_WORKFLOW_STEPS) * 10000) / 100;
}

/**
 * Pure, deterministic derivation of the 7-Step Manufacturer Workflow status,
 * exact /7 progress percentage, dependency locks, and next recommended action.
 *
 * Customer Explore stock sync stays active automatically via Supabase triggers
 * when finished jars are approved in Step 7 (no separate Step 8 stage).
 */
export function computeManufacturerWorkflowState(
  input: WorkflowDerivationInput,
  source: 'supabase' | 'fallback' = 'supabase'
): ManufacturerWorkflowOverview {
  const pendingReqTotal = input.openRequirementsCount;
  const totalPoAndAccepted = input.totalPurchaseOrdersCount + input.acceptedRequirementsCount;

  // Step 1: Supplier Request
  let s1Status: WorkflowStepStatus = 'Ready to Start';
  let s1Progress = 0;
  let s1Metric = 'No supplier requests yet';
  if (input.totalPurchaseOrdersCount > 0 || input.acceptedRequirementsCount > 0) {
    s1Status = pendingReqTotal > 0 ? 'In Progress' : 'Completed';
    s1Progress = pendingReqTotal > 0 ? 85 : 100;
    s1Metric = `${input.totalPurchaseOrdersCount} order(s) · ${pendingReqTotal} pending`;
  } else if (pendingReqTotal > 0) {
    s1Status = 'Waiting for Approval';
    s1Progress = 60;
    s1Metric = `${pendingReqTotal} waiting for supplier confirmation`;
  }

  // Step 2: Material Receiving
  const s2DependencyMet = totalPoAndAccepted > 0 || input.receivedOrdersCount > 0;
  let s2Status: WorkflowStepStatus = 'Not Started';
  let s2Progress = 0;
  let s2Metric = 'Waiting for your first supplier order';
  let s2Blocker: string | null = null;

  if (!s2DependencyMet) {
    s2Status = 'Blocked';
    s2Progress = 0;
    s2Blocker = 'Order ingredients from a supplier in Step 1 first.';
    s2Metric = 'Needs Step 1 order first';
  } else if (input.awaitingReceivingCount > 0) {
    s2Status = 'Action Required';
    s2Progress = input.receivedOrdersCount > 0 ? 65 : 45;
    s2Metric = `${input.awaitingReceivingCount} delivery ready to check in`;
  } else if (input.receivedOrdersCount > 0) {
    s2Status = 'Completed';
    s2Progress = 100;
    s2Metric = `${input.receivedOrdersCount} delivery received`;
  } else {
    s2Status = 'In Progress';
    s2Progress = 30;
    s2Metric = 'Order placed · waiting for delivery';
  }

  // Step 3: Raw Material Stock
  const s3DependencyMet = input.rawTotalAcceptedKg > 0 || input.rawLotsCount > 0 || input.receivedOrdersCount > 0;
  let s3Status: WorkflowStepStatus = 'Not Started';
  let s3Progress = 0;
  let s3Metric = '0 kg in stock';
  let s3Blocker: string | null = null;

  if (!s3DependencyMet) {
    s3Status = 'Blocked';
    s3Progress = 0;
    s3Blocker = 'Receive your first delivery in Step 2 to add raw stock.';
    s3Metric = 'Receive delivery in Step 2 first';
  } else if (input.rawAvailableKg > 0) {
    s3Status = input.lowStockIngredientCount > 0 ? 'Action Required' : 'Completed';
    s3Progress = input.lowStockIngredientCount > 0 ? 85 : 100;
    s3Metric = `${input.rawAvailableKg.toFixed(1)} kg ready · ${input.rawLotsCount} lot(s)`;
  } else {
    s3Status = 'Blocked';
    s3Progress = 25;
    s3Blocker = 'No usable raw stock left (0 kg). Order and receive stock in Steps 1–2.';
    s3Metric = '0 kg available · Restock needed';
  }

  // Step 4: Select Pickle Recipe
  const hasAnyProductionOrVerification =
    input.verifiedBatchesCount > 0 ||
    input.activeProductionBatchesCount > 0 ||
    input.completedProductionBatchesCount > 0 ||
    input.preservingBatchesCount > 0 ||
    input.readyForQaCount > 0 ||
    input.releasedBatchesCount > 0;
  const s4DependencyMet = input.rawAvailableKg > 0 || hasAnyProductionOrVerification;
  let s4Status: WorkflowStepStatus = 'Not Started';
  let s4Progress = 0;
  let s4Metric = '56 pickle recipes available';
  const s4Blocker: string | null = null;

  if (input.verifiedBatchesCount > 0 || hasAnyProductionOrVerification) {
    s4Status = 'Completed';
    s4Progress = 100;
    s4Metric =
      input.verifiedBatchesCount > 0
        ? `${input.verifiedBatchesCount} recipe(s) checked`
        : 'Recipe selected · batch started';
  } else if (input.rawAvailableKg > 0) {
    s4Status = 'Ready to Start';
    s4Progress = 50;
    s4Metric = 'Stock ready · choose a pickle recipe';
  } else {
    s4Status = 'Not Started';
    s4Progress = 20;
    s4Metric = '56 recipes · add raw stock first';
  }

  // Step 5: Production & Verification
  const totalCompletedOrDownstreamProduction =
    input.completedProductionBatchesCount +
    input.preservingBatchesCount +
    input.readyForQaCount +
    input.releasedBatchesCount;
  const totalBatchesCreated = input.activeProductionBatchesCount + totalCompletedOrDownstreamProduction;
  const s5DependencyMet =
    (input.rawAvailableKg > 0 && input.verifiedBatchesCount > 0) || totalBatchesCreated > 0;
  let s5Status: WorkflowStepStatus = 'Not Started';
  let s5Progress = 0;
  let s5Metric = 'No batches started yet';
  let s5Blocker: string | null = null;

  if (input.activeProductionBatchesCount > 0) {
    s5Status = 'In Progress';
    s5Progress = 65;
    s5Metric = `${input.activeProductionBatchesCount} batch(es) in production`;
  } else if (totalCompletedOrDownstreamProduction > 0) {
    s5Status = 'Completed';
    s5Progress = 100;
    s5Metric = `${totalCompletedOrDownstreamProduction} batch(es) produced`;
  } else if (input.rawAvailableKg <= 0) {
    s5Status = 'Blocked';
    s5Progress = 0;
    s5Blocker = 'Add raw stock (Step 3) and select a recipe (Step 4) before starting a batch.';
    s5Metric = 'Needs raw stock & recipe first';
  } else if (input.verifiedBatchesCount === 0) {
    s5Status = 'Action Required';
    s5Progress = 35;
    s5Blocker = 'Choose a pickle recipe in Step 4 before starting your batch.';
    s5Metric = 'Select recipe in Step 4 first';
  } else {
    s5Status = 'Ready to Start';
    s5Progress = 20;
    s5Metric = 'Ready to start a new batch';
  }

  // Step 6: Preservation & Maturation (LOCKED until Step 5 production is completed)
  const s6DependencyMet = totalCompletedOrDownstreamProduction > 0;
  let s6Status: WorkflowStepStatus = 'Not Started';
  let s6Progress = 0;
  let s6Metric = 'No batches maturing yet';
  let s6Blocker: string | null = null;

  if (!s6DependencyMet) {
    s6Status = 'Blocked';
    s6Progress = 0;
    s6Blocker = 'Finish a production batch in Step 5 before starting preservation.';
    s6Metric = 'Locked until Step 5 is done';
  } else if (input.preservingBatchesCount > 0) {
    s6Status = 'In Progress';
    s6Progress = 60;
    s6Metric = `${input.preservingBatchesCount} batch(es) maturing`;
  } else if (input.readyForQaCount > 0 || input.releasedBatchesCount > 0) {
    s6Status = 'Completed';
    s6Progress = 100;
    s6Metric = `${input.readyForQaCount + input.releasedBatchesCount} batch(es) matured`;
  } else {
    s6Status = 'Ready to Start';
    s6Progress = 30;
    s6Metric = `${input.completedProductionBatchesCount} ready to seal & mature`;
  }

  // Step 7: Quality Check & Finished Stock (LOCKED until required production & preservation stages are completed)
  const s7DependencyMet =
    input.readyForQaCount > 0 ||
    input.releasedBatchesCount > 0 ||
    (input.completedProductionBatchesCount > 0 && input.preservingBatchesCount === 0);
  const shopSyncNote =
    input.availableCatalogProductsCount > 0
      ? ` · ${input.availableCatalogProductsCount}/${input.totalCatalogProductsCount || 56} live in shop`
      : '';
  let s7Status: WorkflowStepStatus = 'Not Started';
  let s7Progress = 0;
  let s7Metric = 'No jars approved yet';
  let s7Blocker: string | null = null;

  if (!s7DependencyMet) {
    s7Status = 'Blocked';
    s7Progress = 0;
    s7Blocker =
      input.preservingBatchesCount > 0
        ? 'Finish preservation and maturation in Step 6 before running Quality Check.'
        : 'Complete Production (Step 5) and Preservation (Step 6) before Quality Check.';
    s7Metric =
      input.preservingBatchesCount > 0
        ? 'Locked until Step 6 finishes'
        : 'Locked until Steps 5 & 6 finish';
  } else if (input.readyForQaCount > 0) {
    s7Status = 'Waiting for Approval';
    s7Progress = 55;
    s7Metric = `${input.readyForQaCount} batch(es) waiting for quality check`;
  } else if (input.releasedBatchesCount > 0) {
    s7Status = 'Completed';
    s7Progress = 100;
    s7Metric = `${input.finishedSaleableJars} jars (${input.finishedSaleableKg.toFixed(1)} kg) approved${shopSyncNote}`;
  } else {
    s7Status = 'Ready to Start';
    s7Progress = 25;
    s7Metric = `Ready for quality check${shopSyncNote}`;
  }

  const stateByNumber: Record<
    WorkflowStepNumber,
    Omit<
      WorkflowStepState,
      | 'stepNumber'
      | 'id'
      | 'title'
      | 'shortTitle'
      | 'description'
      | 'route'
      | 'illustrationKey'
    >
  > = {
    1: {
      status: s1Status,
      progressPct: s1Progress,
      metricSummary: s1Metric,
      dependencyMet: true,
      blockerReason: null,
      actionLabel: s1Status === 'Completed' ? 'Order More' : 'Open Suppliers',
    },
    2: {
      status: s2Status,
      progressPct: s2Progress,
      metricSummary: s2Metric,
      dependencyMet: s2DependencyMet,
      blockerReason: s2Blocker,
      actionLabel: s2DependencyMet ? 'Check Deliveries' : 'View Step 2',
    },
    3: {
      status: s3Status,
      progressPct: s3Progress,
      metricSummary: s3Metric,
      dependencyMet: s3DependencyMet,
      blockerReason: s3Blocker,
      actionLabel: 'View Raw Stock',
    },
    4: {
      status: s4Status,
      progressPct: s4Progress,
      metricSummary: s4Metric,
      dependencyMet: s4DependencyMet,
      blockerReason: s4Blocker,
      actionLabel: s4Status === 'Ready to Start' ? 'Choose Recipe' : 'Browse Recipes',
    },
    5: {
      status: s5Status,
      progressPct: s5Progress,
      metricSummary: s5Metric,
      dependencyMet: s5DependencyMet,
      blockerReason: s5Blocker,
      actionLabel: s5Status === 'In Progress' ? 'Finish Batch' : 'Start Batch',
    },
    6: {
      status: s6Status,
      progressPct: s6Progress,
      metricSummary: s6Metric,
      dependencyMet: s6DependencyMet,
      blockerReason: s6Blocker,
      actionLabel: 'Open Preservation',
    },
    7: {
      status: s7Status,
      progressPct: s7Progress,
      metricSummary: s7Metric,
      dependencyMet: s7DependencyMet,
      blockerReason: s7Blocker,
      actionLabel: input.readyForQaCount > 0 ? 'Inspect Batch' : 'View Finished Stock',
    },
  };

  const steps: WorkflowStepState[] = WORKFLOW_STEP_DEFINITIONS.map((def) => ({
    ...def,
    ...stateByNumber[def.stepNumber],
  }));

  const completedCount = steps.filter((s) => s.status === 'Completed').length;
  const blockedCount = steps.filter((s) => s.status === 'Blocked').length;
  const actionRequiredCount = steps.filter(
    (s) => s.status === 'Action Required' || s.status === 'Waiting for Approval'
  ).length;
  const overallProgressPct = computeOverallWorkflowPercent(completedCount);

  // Pick the highest-priority next step for the "What should I do next?" card
  const activeStep =
    steps.find((s) => s.status === 'Action Required' || s.status === 'Waiting for Approval') ||
    steps.find((s) => s.status === 'In Progress') ||
    steps.find((s) => s.status === 'Ready to Start' && s.dependencyMet) ||
    steps.find((s) => s.status === 'Not Started' && s.dependencyMet) ||
    steps.find((s) => s.status !== 'Completed') ||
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
      pendingMaterialRequestsCount: input.openRequirementsCount,
      openPurchaseOrdersCount: input.totalPurchaseOrdersCount,
      readyToReceiveCount: input.awaitingReceivingCount,
      verifiedRecipesCount: input.verifiedBatchesCount,
      activeProductionBatchesCount: input.activeProductionBatchesCount,
      completedProductionBatchesCount: input.completedProductionBatchesCount,
      preservingBatchesCount: input.preservingBatchesCount,
      awaitingQaBatchesCount: input.readyForQaCount,
      finishedSaleableJars: input.finishedSaleableJars,
      finishedSaleableKg: input.finishedSaleableKg,
      availableCatalogProductsCount: input.availableCatalogProductsCount,
      totalCatalogProductsCount: input.totalCatalogProductsCount,
      productionProgressPct,
    },
    source,
  };
}
