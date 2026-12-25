// Loads the manufacturer's QC-approved batches with their packaging record and publication state (RLS keeps this owner-only).
import { supabase } from '@/lib/supabase';

export interface PackagingBatch {
  id: string; batchCode: string; productId: string; productName: string; producedKg: number; wastageKg: number; finishedCapKg: number;
  status: string; shelfLifeDays: number | null; recipeId: string | null; plannedKg?: number | null;
  packing: { finishedKg: number; packedKg: number; remainingKg: number; jars: Record<string, number>; packedAt: string } | null;
  publication: { publishedAt: string; sizes: { sizeLabel: string; grams: number; jars: number }[] } | null;
}

export async function loadPackagingBatches(): Promise<PackagingBatch[]> {
  if (!supabase) return [];
  const { data: batches, error } = await supabase.from('new_production_batches')
    .select('id, batch_code, product_id, product_name, planned_output_kg, produced_kg, wastage_kg, status, shelf_life_days, recipe_id, created_at')
    .eq('status', 'QC_APPROVED').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const ids = (batches ?? []).map((b: any) => b.id);
  if (ids.length === 0) return [];
  const [pk, pub] = await Promise.all([
    supabase.from('new_batch_packing').select('batch_id, finished_kg, packed_kg, remaining_kg, jars, packed_at').in('batch_id', ids),
    supabase.from('new_batch_publications').select('batch_id, size_label, grams, jars, published_at').in('batch_id', ids),
  ]);
  const pkMap = new Map<string, any>((pk.data ?? []).map((r: any) => [String(r.batch_id), r]));
  const pubMap = new Map<string, any[]>();
  for (const r of pub.data ?? []) { const k = String((r as any).batch_id); pubMap.set(k, [...(pubMap.get(k) ?? []), r]); }
  return (batches ?? []).map((b: any) => {
    const p = pkMap.get(b.id); const pubs = pubMap.get(b.id);
    const produced = Number(b.produced_kg ?? 0), waste = Number(b.wastage_kg ?? 0);
    return {
      id: b.id, batchCode: b.batch_code, productId: b.product_id, productName: b.product_name, producedKg: produced, wastageKg: waste,
      finishedCapKg: Math.max(produced - waste, 0), status: b.status, shelfLifeDays: b.shelf_life_days ?? null, recipeId: b.recipe_id ?? null, plannedKg: b.planned_output_kg != null ? Number(b.planned_output_kg) : null,
      packing: p ? { finishedKg: Number(p.finished_kg), packedKg: Number(p.packed_kg), remainingKg: Number(p.remaining_kg), jars: p.jars ?? {}, packedAt: p.packed_at } : null,
      publication: pubs ? { publishedAt: pubs[0].published_at, sizes: pubs.map((x: any) => ({ sizeLabel: x.size_label, grams: x.grams, jars: x.jars })) } : null,
    } as PackagingBatch;
  });
}
