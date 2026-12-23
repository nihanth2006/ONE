// The 12-section manufacturer workflow (replaces the old seven-step workflow).
// Pure: every figure is a count read from Supabase. Nothing here is a default sample value, and there is no invented progress percentage.

export type SectionId =
  | 'procurement' | 'chat_payments' | 'deliveries' | 'receiving' | 'raw_inventory' | 'recipe_library'
  | 'production' | 'preservation' | 'quality' | 'packaging' | 'history_reports' | 'finished_goods';

export interface SectionDefinition {
  id: SectionId;
  number: number;
  title: string;
  short: string;
  description: string;
  route: string;
  icon: string; // Ionicons name
}

export const SECTION_DEFINITIONS: ReadonlyArray<SectionDefinition> = [
  { id: 'procurement', number: 1, title: 'Procurement & Supplier Requests', short: 'Procurement', description: 'Browse supplier ingredients and send material requests.', route: '/manufacturer/newSupplierHub', icon: 'storefront-outline' },
  { id: 'chat_payments', number: 2, title: 'Business Chat & Payments', short: 'Chat & Payments', description: 'Talk to suppliers, agree prices and pay through Razorpay.', route: '/manufacturer/(tabs)/newBusinessChat', icon: 'chatbubbles-outline' },
  { id: 'deliveries', number: 3, title: 'Live Deliveries', short: 'Deliveries', description: 'Follow each shipment as the supplier updates it.', route: '/manufacturer/newDeliveries', icon: 'bus-outline' },
  { id: 'receiving', number: 4, title: 'Material Receiving', short: 'Receiving', description: 'Record actual, accepted and rejected quantities. Only accepted stock is added.', route: '/manufacturer/newMaterialReceiving', icon: 'download-outline' },
  { id: 'raw_inventory', number: 5, title: 'Raw Material Inventory', short: 'Raw Inventory', description: 'Lots, stock levels and expiry of received ingredients.', route: '/manufacturer/newRawMaterialInventory', icon: 'layers-outline' },
  { id: 'recipe_library', number: 6, title: 'Recipe Library', short: 'Recipes', description: 'Every pickle recipe with ingredients and stock availability.', route: '/manufacturer/newRecipeTemplates', icon: 'book-outline' },
  { id: 'production', number: 7, title: 'Production Management', short: 'Production', description: 'Select a pickle, enter the KG and start. Batch ID, recipe and steps are filled in for you.', route: '/manufacturer/newProductionManagement', icon: 'flame-outline' },
  { id: 'preservation', number: 8, title: 'Preservation & Maturation', short: 'Preservation', description: 'Record the preservation dates and confirm when maturation is complete.', route: '/manufacturer/newPreservationManagement', icon: 'sunny-outline' },
  { id: 'quality', number: 9, title: 'Quality & Quantity Recording', short: 'Quality', description: 'Enter how much finished pickle each matured batch actually produced.', route: '/manufacturer/newQualityFinishedStock', icon: 'shield-checkmark-outline' },
  { id: 'packaging', number: 10, title: 'Packaging Calculator', short: 'Packaging', description: 'Pack the finished quantity into 250 g, 500 g and 1 kg jars.', route: '/manufacturer/newJarPackaging', icon: 'cube-outline' },
  { id: 'history_reports', number: 11, title: 'Manufacturer History & Reports', short: 'Reports', description: 'Production, preservation, packaging and stock reports.', route: '/manufacturer/newManufacturerReports', icon: 'bar-chart-outline' },
  { id: 'finished_goods', number: 12, title: 'Finished Goods Availability', short: 'Finished Goods', description: 'Push packed jars to customer stock.', route: '/manufacturer/newMakeAvailable', icon: 'ribbon-outline' },
] as const;

export interface SectionExtras {
  recipeTemplatesCount?: number;   // all recipes in the library
  packagingPendingCount?: number;  // QC-approved batches without a saved packing record
  readyToPublishCount?: number;    // QC-approved batches with packing that are not yet available to customers
}

export interface SectionState extends SectionDefinition {
  count: number;          // the headline figure for this section
  countLabel: string;     // what the figure means
  needsAction: boolean;   // something is waiting for the manufacturer here
}

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function buildSections(dash: Record<string, any> | null | undefined, extras: SectionExtras = {}): SectionState[] {
  const d = dash ?? {};
  const po: Record<string, number> = d.purchaseOrders ?? {};
  const batches: Record<string, number> = d.batches ?? {};
  const spec: Record<SectionId, { count: number; label: string; action: boolean }> = {
    procurement: { count: num(d.pendingRequests), label: 'requests waiting for a supplier', action: num(d.pendingRequests) > 0 },
    chat_payments: { count: num(d.pendingPayments), label: 'payments to make', action: num(d.pendingPayments) > 0 || num(d.unreadChats) > 0 },
    deliveries: { count: num(po.DISPATCHED), label: 'shipments on the way', action: false },
    receiving: { count: num(d.awaitingReceiving), label: 'deliveries to receive', action: num(d.awaitingReceiving) > 0 },
    raw_inventory: { count: num(d.rawMaterialsInStock), label: 'materials in stock', action: num(d.lowStockMaterials) > 0 || num(d.expiringRawLots) > 0 },
    recipe_library: { count: num(extras.recipeTemplatesCount), label: 'recipes in the library', action: false },
    production: { count: num(batches.IN_PRODUCTION), label: 'batches in production', action: false },
    preservation: { count: num(batches.MATURING), label: 'batches awaiting preservation verification', action: num(batches.MATURING) > 0 },
    quality: { count: num(d.qcPending), label: 'batches awaiting finished quantity', action: num(d.qcPending) > 0 },
    packaging: { count: num(extras.packagingPendingCount), label: 'batches ready to pack', action: num(extras.packagingPendingCount) > 0 },
    history_reports: { count: num(d.totalBatches), label: 'batches on record', action: false },
    finished_goods: { count: num(extras.readyToPublishCount), label: 'packed batches ready to push', action: num(extras.readyToPublishCount) > 0 },
  };
  return SECTION_DEFINITIONS.map((s) => ({ ...s, count: spec[s.id].count, countLabel: spec[s.id].label, needsAction: spec[s.id].action }));
}

/** Where the manufacturer should go next: the earliest section that has something waiting. null when nothing is waiting. */
export function nextActionSection(sections: SectionState[]): SectionState | null {
  return [...sections].reverse().find((s) => s.needsAction && ['finished_goods', 'packaging', 'quality', 'preservation', 'receiving'].includes(s.id))
    ?? sections.find((s) => s.needsAction) ?? null;
}
