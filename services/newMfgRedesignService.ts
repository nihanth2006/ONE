// Typed Supabase client for the manufacturer redesign (migrations new_mfg11_01..05).
// Everything runs as the signed-in user: RLS and the SECURITY DEFINER RPCs decide what is allowed. No mock data.
import { supabase } from '@/lib/supabase';
import { pickChatAttachment } from '@/services/newChatFilePicker';

export class MfgRpcError extends Error { constructor(message: string, public code?: string) { super(message); } }

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new MfgRpcError('Backend is not configured.', 'NOT_CONFIGURED');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new MfgRpcError(error.message, error.code);
  return data as T;
}
const client = () => { if (!supabase) throw new MfgRpcError('Backend is not configured.', 'NOT_CONFIGURED'); return supabase; };
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// ---------- Home ----------
export interface MfgHomeOverview {
  orders: { total: number; pending: number; accepted: number; preparing: number; dispatched: number; delivered: number };
  monthly: { orders: number; revenue: number; jars: number };
  rawStock: Record<string, number>;
  finishedStock: { jars: number; kg: number };
  activeBatches: number;
  lowStock: { raw: number; rawExpiring: number; finishedExpiring: number };
  procurement: { pendingRequests: number; awaitingPayment: number; awaitingReceipt: number };
  shopRequests: { pending: number; inProgress: number };
  unreadChats: number;
}
export const fetchHomeOverview = (): Promise<MfgHomeOverview> => rpc<MfgHomeOverview>('new_mfg_home_overview');

// ---------- Ledgers & finished stock ----------
export type LedgerKind = 'raw' | 'production' | 'finished' | 'sales' | 'outlet' | 'adjustments';
export const LEDGERS: ReadonlyArray<{ kind: LedgerKind; title: string; hint: string; icon: string }> = [
  { kind: 'raw', title: 'Raw Material', hint: 'Receipts, reservations, consumption', icon: 'layers-outline' },
  { kind: 'production', title: 'Production & Batch', hint: 'Batches and the lots they consumed', icon: 'flame-outline' },
  { kind: 'finished', title: 'Finished Goods', hint: 'Published stock and stock movements', icon: 'ribbon-outline' },
  { kind: 'sales', title: 'Customer Sales', hint: 'Order lines with batch traceability', icon: 'receipt-outline' },
  { kind: 'outlet', title: 'Outlet Sales', hint: 'Shop-owner requests and outlet orders', icon: 'storefront-outline' },
  { kind: 'adjustments', title: 'Stock Adjustment', hint: 'Adjusted, wasted, expired, recalled', icon: 'swap-vertical-outline' },
];
export interface LedgerRow { at: string; ref: string | null; title: string; subtitle: string | null; qty: number | null; unit: string | null; balance: number | null; amount: number | null; status: string | null }
export const fetchLedger = async (kind: LedgerKind, limit = 300): Promise<LedgerRow[]> => {
  const rows = await rpc<any[]>('new_mfg_ledger', { p_kind: kind, p_limit: limit });
  return (rows ?? []).map((r) => ({ at: r.at, ref: r.ref ?? null, title: r.title ?? '', subtitle: r.subtitle ?? null, qty: r.qty == null ? null : num(r.qty), unit: r.unit ?? null, balance: r.balance == null ? null : num(r.balance), amount: r.amount == null ? null : num(r.amount), status: r.status ?? null }));
};

export interface FinishedStockRow {
  finishedStockId: string; batchId: string; batchCode: string; productId: string; productName: string; category: string; sizeLabel: string; grams: number;
  manufacturedOn: string | null; expiryDate: string | null; recipeRevision: number | null; qualityStatus: string; packagedJars: number; availableJars: number;
  reservedJars: number; soldJars: number; outletJars: number; damagedJars: number; isPublished: boolean; customerPrice: number | null;
}
export const fetchFinishedStock = async (): Promise<FinishedStockRow[]> => {
  const rows = await rpc<any[]>('new_mfg_finished_stock');
  return (rows ?? []).map((r) => ({
    finishedStockId: r.finished_stock_id, batchId: r.batch_id, batchCode: r.batch_code, productId: r.product_id, productName: r.product_name, category: r.category ?? '',
    sizeLabel: r.size_label, grams: num(r.grams), manufacturedOn: r.manufactured_on, expiryDate: r.expiry_date, recipeRevision: r.recipe_revision == null ? null : num(r.recipe_revision),
    qualityStatus: r.quality_status, packagedJars: num(r.packaged_jars), availableJars: num(r.available_jars), reservedJars: num(r.reserved_jars), soldJars: num(r.sold_jars),
    outletJars: num(r.outlet_jars), damagedJars: num(r.damaged_jars), isPublished: !!r.is_published, customerPrice: r.customer_price == null ? null : num(r.customer_price),
  }));
};

// ---------- Customer home (listing) management & pricing ----------
export interface SizePriceRow { grams: number; label: string; price: number }
export interface ListingProduct {
  id: string; name: string; category: string; image: string | null; description: string | null; price: number; sizes: SizePriceRow[];
  isActive: boolean; isAvailable: boolean; isFeatured: boolean; featuredOrder: number | null; promoText: string | null; displayOrder: number; availableJars: number;
}
export const fetchListingProducts = async (): Promise<ListingProduct[]> => {
  const { data, error } = await client().from('customer_products')
    .select('id,name,category,image,description,price,sizes,is_active,is_available,is_featured,featured_order,promo_text,display_order,available_jars')
    .order('display_order', { ascending: true }).order('name', { ascending: true }).limit(200);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({
    id: r.id, name: r.name, category: r.category ?? '', image: r.image ?? null, description: r.description ?? null, price: num(r.price),
    sizes: Array.isArray(r.sizes) ? r.sizes.map((s: any) => ({ grams: num(s.grams), label: String(s.label), price: num(s.price) })) : [],
    isActive: !!r.is_active, isAvailable: !!r.is_available, isFeatured: !!r.is_featured, featuredOrder: r.featured_order ?? null, promoText: r.promo_text ?? null,
    displayOrder: num(r.display_order), availableJars: num(r.available_jars),
  }));
};
export interface ListingPatch { isActive?: boolean; isFeatured?: boolean; featuredOrder?: number; displayOrder?: number; description?: string; promoText?: string; clearPromo?: boolean; image?: string }
export const setProductListing = (productId: string, p: ListingPatch) => rpc<any>('new_mfg_set_product_listing', {
  p_product_id: productId, p_is_active: p.isActive ?? null, p_is_featured: p.isFeatured ?? null, p_featured_order: p.featuredOrder ?? null, p_display_order: p.displayOrder ?? null,
  p_description: p.description ?? null, p_promo_text: p.promoText ?? null, p_image: p.image ?? null, p_clear_promo: p.clearPromo ?? false,
});

/** Upload a product image into this manufacturer's own folder of the public product-images bucket and return its public URL. */
export async function uploadProductImage(): Promise<{ url?: string; cancelled?: boolean; error?: string }> {
  const sb = client();
  const picked = await pickChatAttachment('image');
  if (!picked.ok || !picked.file) return { cancelled: picked.cancelled, error: picked.error };
  const { data: u } = await sb.auth.getUser();
  const uid = u.user?.id;
  if (!uid) return { error: 'Please sign in.' };
  const safe = picked.file.fileName.replace(/[^A-Za-z0-9._-]/g, '_').slice(-60);
  const path = `manufacturer/${uid}/${Date.now()}-${safe}`;
  const { error } = await sb.storage.from('product-images').upload(path, picked.file.bytes, { contentType: picked.file.mimeType, upsert: false });
  if (error) return { error: error.message };
  return { url: sb.storage.from('product-images').getPublicUrl(path).data.publicUrl };
}

export const publishPrice = (productId: string, prices: Array<{ label: string; price: number }>, reason: string, batchId?: string | null) =>
  rpc<any>('new_mfg_publish_price', { p_product_id: productId, p_prices: prices, p_reason: reason, p_batch_id: batchId ?? null });
export interface PriceHistoryRow { id: string; productId: string; sizeLabel: string; previousPrice: number | null; newPrice: number; effectiveAt: string; reason: string; batchCode: string | null }
export const fetchPriceHistory = async (productId?: string): Promise<PriceHistoryRow[]> => {
  let q = client().from('new_product_price_history').select('id,product_id,size_label,previous_price,new_price,effective_at,reason,batch_code').order('effective_at', { ascending: false }).limit(200);
  if (productId) q = q.eq('product_id', productId);
  const { data, error } = await q;
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, productId: r.product_id, sizeLabel: r.size_label, previousPrice: r.previous_price == null ? null : num(r.previous_price), newPrice: num(r.new_price), effectiveAt: r.effective_at, reason: r.reason, batchCode: r.batch_code }));
};

// ---------- Outlet stock & shop requests (manufacturer side) ----------
export interface OutletListing { id: string; listingNo: string; productId: string; productName: string; batchCode: string; expiryDate: string; sizeGrams: number; jarsTaken: number; initialKg: number; remainingKg: number; pricePerKg: number; status: string; returnedJars: number; allowedPacketGrams: number[]; createdAt: string }
export const fetchOutletListings = async (): Promise<OutletListing[]> => {
  const { data, error } = await client().from('new_outlet_stock_listings').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, listingNo: r.listing_no, productId: r.product_id, productName: r.product_name, batchCode: r.batch_code, expiryDate: r.expiry_date, sizeGrams: num(r.size_grams), jarsTaken: num(r.jars_taken), initialKg: num(r.initial_kg), remainingKg: num(r.remaining_kg), pricePerKg: num(r.price_per_kg), status: r.status, returnedJars: num(r.returned_jars), allowedPacketGrams: Array.isArray(r.allowed_packet_grams) ? r.allowed_packet_grams.map(Number) : [], createdAt: r.created_at }));
};
export const listOutletStock = (finishedStockId: string, jars: number, pricePerKg: number, notes = '', packetOptions: number[] | null = null) =>
  rpc<any>('new_mfg_outlet_list_stock', { p_finished_stock_id: finishedStockId, p_jars: jars, p_price_per_kg: pricePerKg, p_notes: notes, p_packet_options: packetOptions && packetOptions.length ? packetOptions : null });
export const closeOutletListing = (listingId: string) => rpc<any>('new_mfg_outlet_close_listing', { p_listing_id: listingId });

export interface ShopRequestItem { id: string; listingId: string; productName: string; batchCode: string; packetGrams: number; packetsRequested: number; packetsApproved: number; suggestedPackets: number | null; packetsDispatched: number | null; packetsReceived: number | null; pricePerKg: number; lineAmount: number; itemStatus: string; receiptNote: string | null }
export interface ShopRequest {
  id: string; requestNo: string; status: string; shopOwnerId: string; shopName: string; shopNumber: string; shopPhone: string; deliveryAddress: string; notes: string | null; decisionReason: string | null; statusNote: string | null;
  totalAmount: number; courierPartner: string | null; trackingReference: string | null; hasDiscrepancy: boolean; receiptNote: string | null; manufacturerName: string | null;
  createdAt: string; acceptedAt: string | null; dispatchedAt: string | null; receivedAt: string | null; deliveredAt: string | null; items: ShopRequestItem[]
}
const mapRequest = (r: any): ShopRequest => ({
  id: r.id, requestNo: r.request_no, status: r.status, shopOwnerId: r.shop_owner_id, shopName: r.shop_name, shopNumber: r.shop_number, shopPhone: r.shop_phone, deliveryAddress: r.delivery_address, notes: r.notes ?? null,
  decisionReason: r.decision_reason ?? null, statusNote: r.status_note ?? null, totalAmount: num(r.total_amount), courierPartner: r.courier_partner ?? null, trackingReference: r.tracking_reference ?? null,
  hasDiscrepancy: Boolean(r.has_discrepancy), receiptNote: r.receipt_note ?? null, manufacturerName: r.manufacturer_name ?? null, createdAt: r.created_at, acceptedAt: r.accepted_at ?? null,
  dispatchedAt: r.dispatched_at ?? null, receivedAt: r.received_at ?? null, deliveredAt: r.delivered_at ?? null,
  items: (r.new_shop_request_items ?? []).map((i: any) => ({ id: i.id, listingId: i.listing_id, productName: i.product_name, batchCode: i.batch_code, packetGrams: num(i.packet_grams), packetsRequested: num(i.packets_requested), packetsApproved: num(i.packets_approved), suggestedPackets: i.suggested_packets == null ? null : num(i.suggested_packets), packetsDispatched: i.packets_dispatched == null ? null : num(i.packets_dispatched), packetsReceived: i.packets_received == null ? null : num(i.packets_received), pricePerKg: num(i.price_per_kg), lineAmount: num(i.line_amount), itemStatus: i.item_status, receiptNote: i.receipt_note ?? null })),
});
/** RLS limits this to requests addressed to the signed-in manufacturer (or the signed-in shop owner's own requests). */
export const fetchShopRequests = async (): Promise<ShopRequest[]> => {
  const { data, error } = await client().from('new_shop_requests').select('*, new_shop_request_items(*)').order('created_at', { ascending: false }).limit(200);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map(mapRequest);
};
export const fetchShopRequest = async (id: string): Promise<ShopRequest | null> => {
  const { data, error } = await client().from('new_shop_requests').select('*, new_shop_request_items(*)').eq('id', id).maybeSingle();
  if (error) throw new MfgRpcError(error.message, error.code);
  return data ? mapRequest(data) : null;
};
export type ShopReviewDecision = 'ACCEPT' | 'REVISE' | 'APPROVE' | 'REJECT' | 'CANCEL';
/** Manufacturer decision. `adjustments` maps request-item id -> packets (approved quantity for APPROVE, suggested quantity for REVISE). */
export const reviewShopRequest = (id: string, decision: ShopReviewDecision, reason?: string, adjustments?: Record<string, number>) =>
  rpc<any>('new_mfg_shop_request_review', { p_request_id: id, p_decision: decision, p_reason: reason ?? null, p_adjustments: adjustments ?? null });
/** Manufacturer fulfilment step. Delivery is confirmed by the shop owner, never by the manufacturer. `dispatched` maps item id -> packets actually sent (partial fulfilment). */
export const advanceShopRequest = (id: string, to: 'PREPARING' | 'DISPATCHED', payload: { courierPartner?: string; trackingReference?: string; dispatched?: Record<string, number> } = {}) =>
  rpc<any>('new_mfg_shop_request_advance', { p_request_id: id, p_to: to, p_payload: payload });

export interface ShopRequestEvent { id: string; fromStatus: string | null; toStatus: string; actorRole: string; note: string | null; createdAt: string }
export const fetchShopRequestEvents = async (requestId: string): Promise<ShopRequestEvent[]> => {
  const { data, error } = await client().from('new_shop_request_events').select('*').eq('request_id', requestId).order('created_at', { ascending: true });
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((e: any) => ({ id: e.id, fromStatus: e.from_status ?? null, toStatus: e.to_status, actorRole: e.actor_role ?? '', note: e.note ?? null, createdAt: e.created_at }));
};

// ---------- Shop owner side ----------
export interface ShopProfile { id: string; shopOwnerCode: string; shopName: string; shopNumber: string; ownerName: string; phone: string; address: string; city: string; state: string | null; pincode: string | null; gstNumber: string | null; shopType: string | null; locationText: string | null; contactEmail: string | null; alternateContact: string | null; status: string }
export const fetchMyShopProfile = async (): Promise<ShopProfile | null> => {
  const { data, error } = await client().from('new_shop_owner_profiles').select('*').maybeSingle();
  if (error) throw new MfgRpcError(error.message, error.code);
  if (!data) return null;
  return { id: data.id, shopOwnerCode: data.shop_owner_code, shopName: data.shop_name, shopNumber: data.shop_number, ownerName: data.owner_name, phone: data.phone, address: data.address, city: data.city, state: data.state, pincode: data.pincode, gstNumber: data.gst_number, shopType: data.shop_type ?? null, locationText: data.location_text ?? null, contactEmail: data.contact_email ?? null, alternateContact: data.alternate_contact ?? null, status: data.status };
};
export interface ShopProfileInput { shopName: string; shopNumber: string; ownerName: string; phone: string; address: string; city: string; pincode: string; shopType: string; state?: string; location?: string; latitude?: number | null; longitude?: number | null; email?: string; alternateContact?: string; gst?: string }
export const saveShopProfile = (p: ShopProfileInput) => rpc<any>('new_shop_save_profile', {
  p_shop_name: p.shopName, p_shop_number: p.shopNumber, p_owner_name: p.ownerName, p_phone: p.phone, p_address: p.address, p_city: p.city, p_pincode: p.pincode, p_shop_type: p.shopType,
  p_state: p.state || null, p_location: p.location || null, p_latitude: p.latitude ?? null, p_longitude: p.longitude ?? null, p_email: p.email || null, p_alternate_contact: p.alternateContact || null, p_gst: p.gst || null,
});
export interface BrowseListing {
  listingId: string; listingNo: string; manufacturerUserId: string; manufacturerName: string; manufacturerCity: string; manufacturerState: string | null; productId: string; productName: string; category: string | null; image: string | null; description: string | null;
  batchCode: string; manufacturedOn: string | null; expiryDate: string; remainingKg: number; pricePerKg: number; allowedPacketGrams: number[]; listedAt: string | null
}
export const browseShopListings = async (): Promise<BrowseListing[]> => {
  const rows = await rpc<any[]>('new_shop_browse_listings');
  return (rows ?? []).map((r) => ({
    listingId: r.listing_id, listingNo: r.listing_no, manufacturerUserId: r.manufacturer_user_id, manufacturerName: r.manufacturer_name, manufacturerCity: r.manufacturer_city, manufacturerState: r.manufacturer_state ?? null,
    productId: r.product_id, productName: r.product_name, category: r.category ?? null, image: r.image ?? null, description: r.description ?? null, batchCode: r.batch_code, manufacturedOn: r.manufactured_on ?? null,
    expiryDate: r.expiry_date, remainingKg: num(r.remaining_kg), pricePerKg: num(r.price_per_kg), allowedPacketGrams: Array.isArray(r.allowed_packet_grams) ? r.allowed_packet_grams.map(Number) : [], listedAt: r.listed_at ?? null,
  }));
};
export const submitShopRequest = (items: Array<{ listingId: string; packetGrams: number; packets: number }>, deliveryAddress?: string, notes = '', idempotencyKey?: string) =>
  rpc<any>('new_shop_submit_request', { p_items: items, p_delivery_address: deliveryAddress ?? null, p_notes: notes, p_idempotency_key: idempotencyKey ?? null });
export const cancelShopRequest = (id: string, reason?: string) => rpc<any>('new_shop_cancel_request', { p_request_id: id, p_reason: reason ?? null });
export const respondShopRevision = (id: string, accept: boolean, note?: string) => rpc<any>('new_shop_respond_revision', { p_request_id: id, p_accept: accept, p_note: note ?? null });
export const confirmShopReceipt = (id: string, items: Array<{ itemId: string; packetsReceived: number; note?: string }>, note?: string) => rpc<any>('new_shop_confirm_receipt', { p_request_id: id, p_items: items, p_note: note ?? null });

export interface ShopStockLine { id: string; requestId: string; manufacturerName: string; productId: string; productName: string; batchCode: string; expiryDate: string | null; packetGrams: number; pricePerKg: number; receivedPackets: number; soldPackets: number; writtenOffPackets: number; availablePackets: number; receivedAt: string }
export const fetchShopInventory = async (): Promise<ShopStockLine[]> => {
  const { data, error } = await client().from('new_shop_inventory').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, requestId: r.request_id, manufacturerName: r.manufacturer_name, productId: r.product_id, productName: r.product_name, batchCode: r.batch_code, expiryDate: r.expiry_date ?? null, packetGrams: num(r.packet_grams), pricePerKg: num(r.price_per_kg), receivedPackets: num(r.received_packets), soldPackets: num(r.sold_packets), writtenOffPackets: num(r.written_off_packets), availablePackets: num(r.available_packets), receivedAt: r.created_at }));
};
export interface ShopStockLedgerRow { id: string; inventoryId: string; entryType: string; packets: number; kg: number; note: string | null; createdAt: string }
export const fetchShopStockLedger = async (inventoryId?: string): Promise<ShopStockLedgerRow[]> => {
  let q = client().from('new_shop_inventory_ledger').select('*').order('created_at', { ascending: false }).limit(500);
  if (inventoryId) q = q.eq('inventory_id', inventoryId);
  const { data, error } = await q;
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, inventoryId: r.inventory_id, entryType: r.entry_type, packets: num(r.packets), kg: num(r.kg), note: r.note ?? null, createdAt: r.created_at }));
};
export const recordShopStockMovement = (inventoryId: string, type: 'SOLD' | 'WRITTEN_OFF', packets: number, note?: string) =>
  rpc<any>('new_shop_record_stock_movement', { p_inventory_id: inventoryId, p_type: type, p_packets: packets, p_note: note ?? null });

export interface ShopHomeOverview {
  shop: { shopName: string; shopNumber: string; shopOwnerCode: string; ownerName: string; city: string } | null;
  market: { listings: number; kg: number; manufacturers: number };
  requests: { total: number; pending: number; approved: number; inTransit: number; fulfilled: number; closed: number };
  stock: { lines: number; packets: number; kg: number; receivedKg: number; soldKg: number };
  recent: Array<{ at: string; status: string; requestNo: string; note: string | null }>;
}
export const fetchShopHomeOverview = async (): Promise<ShopHomeOverview> => {
  const r = await rpc<any>('new_shop_home_overview');
  const o = r ?? {};
  return {
    shop: o.shop ? { shopName: o.shop.shopName ?? o.shop.shop_name ?? '', shopNumber: o.shop.shopNumber ?? o.shop.shop_number ?? '', shopOwnerCode: o.shop.shopOwnerCode ?? o.shop.shop_owner_code ?? '', ownerName: o.shop.ownerName ?? o.shop.owner_name ?? '', city: o.shop.city ?? '' } : null,
    market: { listings: num(o.market?.listings), kg: num(o.market?.kg), manufacturers: num(o.market?.manufacturers) },
    requests: { total: num(o.requests?.total), pending: num(o.requests?.pending), approved: num(o.requests?.approved), inTransit: num(o.requests?.inTransit), fulfilled: num(o.requests?.fulfilled), closed: num(o.requests?.closed) },
    stock: { lines: num(o.stock?.lines), packets: num(o.stock?.packets), kg: num(o.stock?.kg), receivedKg: num(o.stock?.receivedKg), soldKg: num(o.stock?.soldKg) },
    recent: Array.isArray(o.recent) ? o.recent.map((e: any) => ({ at: e.at ?? e.created_at, status: e.status ?? e.to_status, requestNo: e.requestNo ?? e.request_no ?? '', note: e.note ?? null })) : [],
  };
};

// ---------- Combo offers (Customer Home) ----------
export interface ComboOffer { id: string; title: string; description: string; sizeLabel: string; originalPrice: number; offerPrice: number; isActive: boolean; items: Array<{ productId: string; quantity: number }> }
export const fetchMyCombos = async (): Promise<ComboOffer[]> => {
  const sb = client();
  const { data: auth } = await sb.auth.getUser();
  const { data, error } = await sb.from('new_combo_offers').select('id,title,description,size_label,original_price,offer_price,is_active,manufacturer_user_id,new_combo_offer_items(product_id,quantity)').eq('manufacturer_user_id', auth.user?.id ?? '').order('created_at', { ascending: false });
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, title: r.title, description: r.description ?? '', sizeLabel: r.size_label, originalPrice: num(r.original_price), offerPrice: num(r.offer_price), isActive: !!r.is_active, items: (r.new_combo_offer_items ?? []).map((i: any) => ({ productId: i.product_id, quantity: num(i.quantity) })) }));
};
export const saveCombo = (c: { id?: string | null; title: string; description: string; sizeLabel: string; offerPrice: number; items: Array<{ productId: string; quantity: number }>; isActive: boolean }) =>
  rpc<any>('new_mfg_combo_save', { p_combo_id: c.id ?? null, p_title: c.title, p_description: c.description, p_size_label: c.sizeLabel, p_offer_price: c.offerPrice, p_items: c.items, p_is_active: c.isActive });
export const setComboActive = (id: string, active: boolean) => rpc<void>('new_mfg_combo_set_active', { p_combo_id: id, p_active: active });

// ---------- Procurement records & supplier payments (read-only views) ----------
export interface ProcurementRecord {
  id: string; poNumber: string; supplierName: string; material: string; quantity: number; unit: string; pricePerUnit: number; materialTotal: number; deliveryCharge: number; otherCharge: number;
  totalAmount: number; status: string; paymentStatus: string; quotationId: string | null; quotationVersion: number | null; receivedQty: number; acceptedQty: number; rejectedQty: number; createdAt: string; expectedDelivery: string | null;
  paymentVerified: boolean;
}
export const fetchProcurementRecords = async (): Promise<ProcurementRecord[]> => {
  const sb = client();
  const [po, pay] = await Promise.all([
    sb.from('new_purchase_orders').select('*').order('created_at', { ascending: false }).limit(300),
    sb.from('new_supplier_payment_requests').select('purchase_order_id,status,razorpay_signature_verified').eq('status', 'PAID'),
  ]);
  if (po.error) throw new MfgRpcError(po.error.message, po.error.code);
  const verified = new Set((pay.data ?? []).filter((p: any) => p.razorpay_signature_verified).map((p: any) => p.purchase_order_id));
  return (po.data ?? []).map((r: any) => ({
    id: r.id, poNumber: r.po_number, supplierName: r.supplier_name ?? '—', material: r.material_name, quantity: num(r.quantity), unit: r.unit, pricePerUnit: num(r.price_per_unit),
    materialTotal: num(r.material_total ?? num(r.quantity) * num(r.price_per_unit)), deliveryCharge: num(r.delivery_charge), otherCharge: num(r.other_charge), totalAmount: num(r.total_amount),
    status: r.status, paymentStatus: r.payment_status, quotationId: r.quotation_id ?? null, quotationVersion: r.quotation_version ?? null, receivedQty: num(r.received_quantity),
    acceptedQty: num(r.accepted_quantity), rejectedQty: num(r.rejected_quantity), createdAt: r.created_at, expectedDelivery: r.expected_delivery_date ?? null, paymentVerified: verified.has(r.id),
  }));
};

export interface SupplierPayment { id: string; supplierName: string; productName: string; amountInr: number; status: string; verified: boolean; method: string | null; mode: string | null; paidAt: string | null; createdAt: string; failureReason: string | null; quotationId: string | null; quotationVersion: number | null; purchaseOrderId: string | null }
export const fetchSupplierPayments = async (): Promise<SupplierPayment[]> => {
  const { data, error } = await client().from('new_supplier_payment_requests').select('id,supplier_name,product_name,agreed_amount_inr,status,razorpay_signature_verified,payment_method,razorpay_mode,paid_at,created_at,failure_reason,quotation_id,quotation_version,purchase_order_id').order('created_at', { ascending: false }).limit(300);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({ id: r.id, supplierName: r.supplier_name ?? '—', productName: r.product_name ?? '—', amountInr: num(r.agreed_amount_inr), status: r.status, verified: !!r.razorpay_signature_verified, method: r.payment_method ?? null, mode: r.razorpay_mode ?? null, paidAt: r.paid_at ?? null, createdAt: r.created_at, failureReason: r.failure_reason ?? null, quotationId: r.quotation_id ?? null, quotationVersion: r.quotation_version ?? null, purchaseOrderId: r.purchase_order_id ?? null }));
};

/** Only a payment that the server has verified (signature + status PAID) is shown as successful. */
export const paymentLabel = (p: Pick<SupplierPayment, 'status' | 'verified'>): string => (p.status === 'PAID' ? (p.verified ? 'Successful · verified' : 'Awaiting verification') : p.status === 'AUTHORIZED' ? 'Authorised · pending' : p.status);


// ---------- Quotation versions & revisions ----------
export interface QuotationVersion {
  id: string; quotationId: string; versionNo: number; event: 'QUOTED' | 'REVISION_REQUESTED' | 'ACCEPTED' | 'REJECTED';
  quotedPricePerUnit: number | null; quantity: number | null; materialTotal: number | null;
  deliveryCharge: number; otherCharge: number; finalPayable: number | null; validUntil: string | null; note: string | null; createdAt: string;
}

/** Append-only version history of one quotation (read-only; parties and admins only via RLS). */
export async function fetchQuotationVersions(quotationId: string): Promise<QuotationVersion[]> {
  const { data, error } = await client().from('new_quotation_versions').select('*').eq('quotation_id', quotationId).order('created_at', { ascending: true });
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((r: any) => ({
    id: r.id, quotationId: r.quotation_id, versionNo: Number(r.version_no), event: r.event,
    quotedPricePerUnit: r.quoted_price_per_unit != null ? Number(r.quoted_price_per_unit) : null,
    quantity: r.quantity != null ? Number(r.quantity) : null, materialTotal: r.material_total != null ? Number(r.material_total) : null,
    deliveryCharge: Number(r.delivery_charge ?? 0), otherCharge: Number(r.other_charge ?? 0),
    finalPayable: r.final_payable != null ? Number(r.final_payable) : null, validUntil: r.valid_until ?? null, note: r.note ?? null, createdAt: r.created_at,
  }));
}

/** Manufacturer asks the supplier to revise a quotation; the note is mandatory. */
export async function requestQuotationRevision(quotationId: string, note: string): Promise<void> {
  await rpc('new_quotation_request_revision', { p_quotation_id: quotationId, p_note: note });
}

// ---------- Shop owner notifications (rows are written by the database; RLS shows only the signed-in user's own) ----------
export interface ShopNotification { id: string; title: string; body: string; route: string | null; unread: boolean; createdAt: string; type: string | null }
export const fetchShopNotifications = async (): Promise<ShopNotification[]> => {
  const { data, error } = await client().from('notifications').select('id,title,body,target_route,unread,created_at,notification_type').eq('role', 'shop_owner').order('created_at', { ascending: false }).limit(100);
  if (error) throw new MfgRpcError(error.message, error.code);
  return (data ?? []).map((n: any) => ({ id: n.id, title: n.title, body: n.body ?? '', route: n.target_route ?? null, unread: Boolean(n.unread), createdAt: n.created_at, type: n.notification_type ?? null }));
};
export const markShopNotificationRead = async (id?: string): Promise<void> => {
  let q = client().from('notifications').update({ unread: false }).eq('role', 'shop_owner');
  q = id ? q.eq('id', id) : q.eq('unread', true);
  const { error } = await q;
  if (error) throw new MfgRpcError(error.message, error.code);
};
