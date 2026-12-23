// The four-stage manufacturer workflow. Each stage groups the existing step screens; counts come from Supabase (never invented).
// Raw stock, finished stock and ledgers live in the Inventory tab, chat in Business Chat, and tools in More, so nothing is duplicated here.

import type { SectionState } from '@/services/newManufacturerSectionsRules';

export type StageId = 'procurement' | 'production' | 'qc_packaging' | 'finished_goods';

export interface StageStep { key: string; title: string; hint: string; route: string; icon: string; sectionId?: SectionState['id'] }
export interface StageDefinition { id: StageId; number: number; title: string; blurb: string; icon: string; steps: StageStep[] }

export const STAGES: ReadonlyArray<StageDefinition> = [
  { id: 'procurement', number: 1, title: 'Procurement', icon: 'cart-outline',
    blurb: 'Find suppliers, request ingredients, agree a quotation, pay, track delivery and receive stock.',
    steps: [
      { key: 'hub', title: 'Supplier Hub', hint: 'Browse and request ingredients', route: '/manufacturer/newSupplierHub', icon: 'storefront-outline', sectionId: 'procurement' },
      { key: 'requests', title: 'My Procurement Requests', hint: 'Track each request by procurement ID', route: '/manufacturer/newMyIngredientRequests', icon: 'clipboard-outline' },
      { key: 'pos', title: 'Quotations, Orders & Payments', hint: 'Accepted quotations and Razorpay payment status', route: '/manufacturer/newPurchaseOrders', icon: 'document-text-outline' },
      { key: 'open', title: 'Open Requests', hint: 'Publish a requirement and compare supplier quotes', route: '/manufacturer/newOpenRequests', icon: 'megaphone-outline' },
      { key: 'mrp', title: 'Material Requirements (MRP)', hint: 'What a production plan needs vs usable stock', route: '/manufacturer/newMrpPlanner', icon: 'calculator-outline' },
      { key: 'delivery', title: 'Delivery Tracking', hint: 'Dispatch, transit and delivery', route: '/manufacturer/newDeliveries', icon: 'bus-outline', sectionId: 'deliveries' },
      { key: 'receipt', title: 'Goods Receipt', hint: 'Accepted, rejected and damaged quantities', route: '/manufacturer/newMaterialReceiving', icon: 'download-outline', sectionId: 'receiving' },
    ] },
  { id: 'production', number: 2, title: 'Production', icon: 'flame-outline',
    blurb: 'Pick a recipe version, start a batch from stock (oldest lots first), then verify preservation and maturation.',
    steps: [
      { key: 'recipes', title: 'Recipe Library', hint: 'All 56 pickles with versions', route: '/manufacturer/newRecipeTemplates', icon: 'book-outline', sectionId: 'recipe_library' },
      { key: 'recipemgmt', title: 'My Recipe Versions', hint: 'Edit versions, ingredients and steps', route: '/manufacturer/newRecipeManagement', icon: 'create-outline' },
      { key: 'verify', title: 'Batch Recipe Verification', hint: 'Mandatory check before a batch starts', route: '/manufacturer/newBatchRecipeVerification', icon: 'shield-checkmark-outline' },
      { key: 'batch', title: 'Production Batches', hint: 'Create a batch and consume lots', route: '/manufacturer/newProductionManagement', icon: 'flame-outline', sectionId: 'production' },
      { key: 'preserve', title: 'Preservation & Maturation', hint: 'You verify each stage manually', route: '/manufacturer/newPreservationManagement', icon: 'sunny-outline', sectionId: 'preservation' },
      { key: 'verified', title: 'Verified Batches', hint: 'Saved recipe-verified batch snapshots and cost logs', route: '/manufacturer/newVerifiedBatches', icon: 'checkmark-done-circle-outline' },
    ] },
  { id: 'qc_packaging', number: 3, title: 'Quality Control & Packaging', icon: 'shield-checkmark-outline',
    blurb: 'Inspect each matured batch, then pack only the approved quantity into jars.',
    steps: [
      { key: 'qc', title: 'Quality Control', hint: 'Approve or reject quantity', route: '/manufacturer/newQualityFinishedStock', icon: 'shield-checkmark-outline', sectionId: 'quality' },
      { key: 'pack', title: 'Packaging Calculator', hint: 'Exact jar split, never above approved kg', route: '/manufacturer/newJarPackaging', icon: 'cube-outline', sectionId: 'packaging' },
    ] },
  { id: 'finished_goods', number: 4, title: 'Finished Goods & Customer Stock', icon: 'ribbon-outline',
    blurb: 'Push packed jars to customer stock. Available, reserved, outlet and sold stay separate.',
    steps: [
      { key: 'push', title: 'Push to Customer Stock', hint: 'Confirm to publish packed batches', route: '/manufacturer/newMakeAvailable', icon: 'ribbon-outline', sectionId: 'finished_goods' },
      { key: 'visibility', title: 'Stock Visibility', hint: 'What customers can see and buy', route: '/manufacturer/newCustomerExploreStock', icon: 'eye-outline' },
    ] },
];

export interface StageStepState extends StageStep { count: number | null; countLabel: string; needsAction: boolean }
export interface StageState extends Omit<StageDefinition, 'steps'> { steps: StageStepState[]; pending: number; needsAction: boolean }

/** Merge live section counts into the stage steps. A step with no matching section has no count (null), never a fake zero. */
export function buildStages(sections: ReadonlyArray<SectionState>): StageState[] {
  const byId = new Map(sections.map((s) => [s.id, s] as const));
  return STAGES.map((st) => {
    const steps: StageStepState[] = st.steps.map((step) => {
      const sec = step.sectionId ? byId.get(step.sectionId) : undefined;
      return { ...step, count: sec ? sec.count : null, countLabel: sec ? sec.countLabel : '', needsAction: sec ? sec.needsAction : false };
    });
    const pending = steps.reduce((s, x) => s + (x.needsAction && x.count ? x.count : 0), 0);
    return { ...st, steps, pending, needsAction: steps.some((x) => x.needsAction) };
  });
}

/** The earliest stage that has work waiting, or null. */
export const firstStageWithWork = (stages: ReadonlyArray<StageState>): StageState | null => stages.find((s) => s.needsAction) ?? null;
