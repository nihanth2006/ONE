import { supabase } from '@/lib/supabase';
import { fetchManufacturerAnalyticsDashboard } from './newManufacturerAnalyticsService';
import { newMfgBackend } from './newMfgBackendService';
import {
  computeManufacturerWorkflowState,
  ManufacturerWorkflowOverview,
  WorkflowDerivationInput,
} from './newManufacturerWorkflowRules';

export {
  computeManufacturerWorkflowState,
  WORKFLOW_STEP_DEFINITIONS,
} from './newManufacturerWorkflowRules';
export type {
  ManufacturerWorkflowOverview,
  WorkflowDerivationInput,
  WorkflowStepNumber,
  WorkflowStepState,
  WorkflowStepStatus,
} from './newManufacturerWorkflowRules';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Pure mapping from the `new_manufacturer_dashboard()` payload to workflow input (unit-testable). */
export function mapDashboardToWorkflowInput(
  dash: Record<string, any>,
  extras: {
    rawAvailableKg?: number;
    rawReservedKg?: number;
    availableCatalogProductsCount?: number;
    totalCatalogProductsCount?: number;
    actualProductionOutputKg?: number;
    plannedProductionKg?: number;
    finishedSaleableKg?: number;
  } = {}
): WorkflowDerivationInput {
  const po: Record<string, number> = dash.purchaseOrders ?? {};
  const batches: Record<string, number> = dash.batches ?? {};
  const dispatchedOrDelivered =
    num(po.DISPATCHED) + num(po.PARTIALLY_RECEIVED) + num(po.RECEIVED) + num(po.CLOSED);
  return {
    pendingRequestsCount: num(dash.pendingRequests),
    pendingPaymentsCount: num(dash.pendingPayments),
    paidAwaitingDispatchCount: num(dash.paidAwaitingDispatch),
    totalPurchaseOrdersCount: num(dash.totalPurchaseOrders),
    dispatchedOrDeliveredOrdersCount: dispatchedOrDelivered,
    awaitingReceivingCount: num(dash.awaitingReceiving),
    receiptsRecordedCount: num(dash.receiptsRecorded),
    rawMaterialsInStockCount: num(dash.rawMaterialsInStock),
    rawLotsCount: num(dash.rawLotsRecorded),
    lowStockMaterialsCount: num(dash.lowStockMaterials),
    rawAvailableKg: num(extras.rawAvailableKg),
    rawReservedKg: num(extras.rawReservedKg),
    approvedRecipesCount: num(dash.approvedRecipes),
    recipesMissingIngredientsCount: num(dash.recipesMissingIngredients),
    totalBatchesCount: num(dash.totalBatches),
    batchesWithoutRecipeCount: num(dash.batchesWithoutRecipe),
    inProductionCount: num(batches.IN_PRODUCTION),
    preservingCount: num(batches.MATURING),
    preservationReadyCount: num(dash.preservationReady),
    batchesWithoutShelfLifeCount: num(dash.batchesWithoutShelfLife),
    qcPendingCount: num(dash.qcPending),
    qcApprovedCount: num(batches.QC_APPROVED),
    qcRejectedCount: num(batches.QC_REJECTED),
    finishedStockRecordsCount: num(dash.finishedStockRecords),
    finishedSaleableJars: num(dash.sellableJars),
    finishedSaleableKg: num(extras.finishedSaleableKg),
    availableCatalogProductsCount: num(extras.availableCatalogProductsCount),
    totalCatalogProductsCount: num(extras.totalCatalogProductsCount),
    actualProductionOutputKg: num(extras.actualProductionOutputKg),
    plannedProductionKg: num(extras.plannedProductionKg),
  };
}

const EMPTY_INPUT: WorkflowDerivationInput = mapDashboardToWorkflowInput({});

/**
 * Reads real manufacturer figures from Supabase (`new_manufacturer_dashboard` RPC, which is RLS/ownership
 * scoped to the signed-in manufacturer). If the RPC fails the overview is flagged `source: 'fallback'`
 * and the UI says live status is unavailable — it never presents zeros as real data.
 */
export async function fetchManufacturerWorkflowOverview(): Promise<ManufacturerWorkflowOverview> {
  try {
    const dash: Record<string, any> = await newMfgBackend.dashboard();

    const analyticsRes = await fetchManufacturerAnalyticsDashboard({ preset: 'all' }).catch(() => null);
    const kpis = analyticsRes?.ok && analyticsRes.dashboard ? analyticsRes.dashboard.kpis : null;

    let catalogAvailable = 0;
    let catalogTotal = 0;
    if (supabase) {
      const { data } = await supabase
        .from('customer_products')
        .select('id, is_available, manual_out_of_stock');
      if (Array.isArray(data)) {
        catalogTotal = data.length;
        catalogAvailable = data.filter((p: any) => p.is_available !== false && !p.manual_out_of_stock).length;
      }
    }

    return computeManufacturerWorkflowState(
      mapDashboardToWorkflowInput(dash, {
        rawAvailableKg: kpis?.rawInventory.availableKg,
        rawReservedKg: kpis?.rawInventory.reservedKg,
        finishedSaleableKg: kpis?.finishedGoods.saleableStockKg,
        availableCatalogProductsCount:
          kpis?.finishedGoods != null
            ? Math.max(0, kpis.finishedGoods.totalCatalogProducts - kpis.finishedGoods.outOfStockProductCount)
            : catalogAvailable,
        totalCatalogProductsCount: kpis?.finishedGoods.totalCatalogProducts ?? catalogTotal,
        actualProductionOutputKg: kpis?.production.actualProductionOutputKg,
        plannedProductionKg: kpis?.production.plannedProductionKg,
      }),
      'supabase'
    );
  } catch {
    return computeManufacturerWorkflowState(EMPTY_INPUT, 'fallback');
  }
}
