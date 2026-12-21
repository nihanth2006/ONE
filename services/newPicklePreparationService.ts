// Supabase-only service for loading the authoritative 4-step Pickle Preparation Library.
// Reads strictly from public.new_manufacturer_pickle_preparation_steps using the exact product_id.
// Never uses hardcoded fallback steps, fuzzy name matching, or service-role credentials.
import { supabase } from '@/lib/supabase';
import {
  formatPreparationStepNumber,
  normalizePreparationSteps,
  type PicklePreparationStep,
} from './newPicklePreparationRules';

export {
  formatPreparationStepNumber,
  normalizePreparationSteps,
  type PicklePreparationStep,
};

export interface PreparationStepsResult {
  productId: string;
  productName: string;
  steps: PicklePreparationStep[];
  available: boolean;
  error: string | null;
}

/**
 * Fetches exactly 4 preparation steps for the selected pickle from Supabase.
 * Uses the authenticated client (RLS allows approved manufacturers and admins to read).
 */
export async function fetchPicklePreparationSteps(
  productId: string,
  fallbackProductName = ''
): Promise<PreparationStepsResult> {
  if (!productId) {
    return { productId: '', productName: fallbackProductName, steps: [], available: false, error: null };
  }
  if (!supabase) {
    return {
      productId,
      productName: fallbackProductName,
      steps: [],
      available: false,
      error: 'Supabase is not configured.',
    };
  }

  const { data, error } = await supabase
    .from('new_manufacturer_pickle_preparation_steps')
    .select('id, product_id, product_name, step_number, step_description')
    .eq('product_id', productId)
    .order('step_number', { ascending: true });

  if (error) {
    return {
      productId,
      productName: fallbackProductName,
      steps: [],
      available: false,
      error: error.message,
    };
  }

  const steps = normalizePreparationSteps(productId, data ?? []);
  return {
    productId,
    productName: steps[0]?.productName || fallbackProductName,
    steps,
    available: steps.length === 4,
    error: null,
  };
}
