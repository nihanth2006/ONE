// MA INTI PACHALLU - receipt service. Supabase only: reads and saves the receipt through database functions that
// check the order belongs to the signed-in customer and that the Razorpay payment was captured.
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { parseReceipt, type ReceiptData } from './newReceiptRules';

async function callReceiptRpc(fn: 'new_receipt_get' | 'new_receipt_save', orderId: string): Promise<ReceiptData> {
  if (!supabase || !isSupabaseConfigured()) {
    throw new Error('The receipt service is not available right now.');
  }
  const id = (orderId || '').trim();
  if (!id) throw new Error('The order for this receipt is missing.');
  const { data, error } = await supabase.rpc(fn, { p_order_id: id });
  if (error) {
    throw new Error(error.message || 'The receipt could not be loaded.');
  }
  return parseReceipt(data);
}

/** The saved receipt when the customer already saved it, otherwise the receipt built from the paid order. */
export function fetchReceipt(orderId: string): Promise<ReceiptData> {
  return callReceiptRpc('new_receipt_get', orderId);
}

/** Saves the receipt against the existing paid order. Safe to call twice: no duplicate is created. */
export function saveReceipt(orderId: string): Promise<ReceiptData> {
  return callReceiptRpc('new_receipt_save', orderId);
}

/** Order ids whose receipt the customer has saved (row level security limits this to the caller's own orders). */
export async function fetchSavedReceiptOrderIds(): Promise<Set<string>> {
  if (!supabase || !isSupabaseConfigured()) return new Set();
  const { data, error } = await supabase.from('new_order_receipts').select('order_id').limit(500);
  if (error || !Array.isArray(data)) return new Set();
  return new Set(data.map((row: { order_id: string }) => String(row.order_id)));
}
