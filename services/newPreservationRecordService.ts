// Preservation / maturation record access. All writes go through database RPCs (the tables are read-only for clients).
import { supabase } from '@/lib/supabase';
import { validateVerification } from '@/services/newPreservationVerificationRules';
export { validateVerification };

export interface NewPreservationRecord {
  batchId: string;
  recipeId: string | null;
  recipeSnapshotId: string | null;
  preservationStartDate: string;
  expectedCompletionDate?: string | null;
  requirements: { processNotes?: string; shelfLifeDays?: number; maturationDays?: number };
  status: 'PRESERVING' | 'COMPLETED';
  completedOn: string | null;
  completionNotes: string | null;
  /** What the manufacturer actually recorded when verifying completion (separate from the recipe's recommended maturation). */
  actualDurationDays: number | null;
  actualTemperatureC: number | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
}
/** The batch fields the maturation panel needs to explain what is (not) specified. Shelf life is the VALIDATED value copied from the recipe, never entered here. */
export interface NewPreservationBatchInfo {
  status: string;
  productionDate: string;
  recipeId: string | null;
  maturationDays: number;
  shelfLifeDays: number | null;
}
export interface NewPreservationObservation {
  id: string;
  observedOn: string;
  observation: string;
  temperatureC: number | null;
  humidityPct: number | null;
  phValue: number | null;
  containerOk: boolean | null;
}

/** Parses an optional numeric form field. Blank stays null (never 0); invalid input is reported, not guessed. */
export function parseOptionalNumber(raw: string): { ok: true; value: number | null } | { ok: false } {
  const t = raw.trim();
  if (t === '') return { ok: true, value: null };
  const n = Number(t);
  return Number.isFinite(n) ? { ok: true, value: n } : { ok: false };
}

export async function loadPreservation(batchId: string): Promise<{ record: NewPreservationRecord | null; batch: NewPreservationBatchInfo | null; observations: NewPreservationObservation[]; error?: string }> {
  if (!supabase) return { record: null, batch: null, observations: [], error: 'Supabase is not configured.' };
  const [rec, bat, obs] = await Promise.all([
    supabase.from('new_batch_preservation').select('*').eq('batch_id', batchId).maybeSingle(),
    supabase.from('new_production_batches').select('status, production_date, recipe_id, maturation_days, shelf_life_days').eq('id', batchId).maybeSingle(),
    supabase.from('new_batch_preservation_observations').select('*').eq('batch_id', batchId).order('observed_on', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  if (rec.error || bat.error || obs.error) return { record: null, batch: null, observations: [], error: (rec.error ?? bat.error ?? obs.error)!.message };
  const r: any = rec.data; const bb: any = bat.data;
  return {
    batch: bb ? { status: bb.status, productionDate: bb.production_date, recipeId: bb.recipe_id ?? null, maturationDays: bb.maturation_days ?? 0, shelfLifeDays: bb.shelf_life_days ?? null } : null,
    record: r ? {
      batchId: r.batch_id, recipeId: r.recipe_id ?? null, recipeSnapshotId: r.recipe_snapshot_id ?? null, preservationStartDate: r.preservation_start_date, expectedCompletionDate: r.expected_completion_date ?? null,
      requirements: r.requirements ?? {}, status: r.status, completedOn: r.completed_on, completionNotes: r.completion_notes,
      actualDurationDays: r.actual_duration_days ?? null, actualTemperatureC: r.actual_temperature_c != null ? Number(r.actual_temperature_c) : null,
      verifiedAt: r.verified_at ?? null, verifiedBy: r.completed_by ?? null,
    } : null,
    observations: (obs.data ?? []).map((o: any) => ({
      id: o.id, observedOn: o.observed_on, observation: o.observation, temperatureC: o.temperature_c, humidityPct: o.humidity_pct, phValue: o.ph_value, containerOk: o.container_ok,
    })),
  };
}

export async function addObservation(input: { batchId: string; text: string; observedOn?: string; temperatureC: number | null; humidityPct: number | null; ph: number | null; containerOk: boolean | null }): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('new_preservation_add_observation', {
    p_batch_id: input.batchId, p_observation: input.text, p_observed_on: input.observedOn ?? new Date().toISOString().slice(0, 10),
    p_temperature_c: input.temperatureC, p_humidity_pct: input.humidityPct, p_ph: input.ph, p_container_ok: input.containerOk,
  });
  return error ? { error: error.message } : {};
}

/** The only way preservation is completed: the manufacturer enters the actual duration + temperature and confirms. No calendar logic anywhere. */
export async function verifyPreservationComplete(input: { batchId: string; durationDays: number; temperatureC: number; startDate: string; notes: string }): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('new_preservation_verify_complete', {
    p_batch_id: input.batchId, p_duration_days: input.durationDays, p_temperature_c: input.temperatureC, p_start_date: input.startDate, p_notes: input.notes,
  });
  return error ? { error: error.message } : {};
}

/** Links a batch that was started without a recipe to the manufacturer's VERIFIED recipe; the shelf life is copied by the server from that recipe. */
export async function linkVerifiedRecipe(batchId: string, confirmation: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('new_batch_link_verified_recipe', { p_batch_id: batchId, p_confirmation: confirmation });
  return error ? { error: error.message } : {};
}
