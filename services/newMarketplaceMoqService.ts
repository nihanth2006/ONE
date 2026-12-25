// Minimum order quantity (MOQ) for supplier marketplace listings. All marketplace quantities are kilograms.
// The database enforces the MOQ on every material request; these helpers only let the UI show and edit it.
import { supabase } from '@/lib/supabase';

export { parseMoqInput, checkMoq } from './newMarketplaceMoqRules';

export async function setListingMoq(listingId: string, moqKg: number | null): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Backend is not configured.' };
  const { error } = await supabase.rpc('new_supplier_set_min_order', { p_listing_id: listingId, p_min_order_quantity_kg: moqKg });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function fetchListingMoq(listingId: string): Promise<number | null> {
  if (!supabase) return null;
  const { data } = await supabase.from('new_supplier_ingredients').select('min_order_quantity_kg').eq('id', listingId).maybeSingle();
  const v = (data as any)?.min_order_quantity_kg;
  return v == null ? null : Number(v);
}
