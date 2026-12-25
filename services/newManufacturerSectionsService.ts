import { supabase } from '@/lib/supabase';
import { newMfgBackend } from './newMfgBackendService';
import { buildSections, type SectionState } from './newManufacturerSectionsRules';

export interface ManufacturerSectionsOverview {
  sections: SectionState[];
  dash: Record<string, any> | null;
  source: 'supabase' | 'unavailable';
}

/** Counts come from the signed-in manufacturer's own rows (RLS-scoped). If the backend call fails the screen says live data is unavailable. */
export async function fetchManufacturerSections(): Promise<ManufacturerSectionsOverview> {
  try {
    const dash = await newMfgBackend.dashboard();
    let recipeTemplatesCount = 0, packagingPendingCount = 0, readyToPublishCount = 0;
    if (supabase) {
      const [tpl, approved, packing, pubs] = await Promise.all([
        supabase.from('new_recipe_templates').select('id', { count: 'exact', head: true }).neq('status', 'RETIRED'),
        supabase.from('new_production_batches').select('id').eq('status', 'QC_APPROVED'),
        supabase.from('new_batch_packing').select('batch_id'),
        supabase.from('new_batch_publications').select('batch_id'),
      ]);
      recipeTemplatesCount = tpl.count ?? 0;
      const packed = new Set((packing.data ?? []).map((r: any) => String(r.batch_id)));
      const published = new Set((pubs.data ?? []).map((r: any) => String(r.batch_id)));
      for (const b of approved.data ?? []) {
        const id = String((b as any).id);
        if (published.has(id)) continue;
        if (packed.has(id)) readyToPublishCount += 1; else packagingPendingCount += 1;
      }
    }
    return { sections: buildSections(dash, { recipeTemplatesCount, packagingPendingCount, readyToPublishCount }), dash, source: 'supabase' };
  } catch {
    return { sections: buildSections(null), dash: null, source: 'unavailable' };
  }
}
