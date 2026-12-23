// Pure rules for the simplified manufacturer production workflow (no React, no Supabase).
// The database functions (new_mfg13_*) are the authority; these helpers only prepare and explain the same checks for the UI.

export const PACK_SIZES = [
  { key: '250', grams: 250, label: '250 g' },
  { key: '500', grams: 500, label: '500 g' },
  { key: '1000', grams: 1000, label: '1 kg' },
] as const;
export type PackSizeKey = (typeof PACK_SIZES)[number]['key'];

/** How many jars of ONE size a finished quantity makes, if it were all packed that way (whole jars only). Example: 43 kg -> 172 / 86 / 43. */
export function jarsIfAllPacked(finishedKg: number): Record<PackSizeKey, number> {
  const grams = Math.round(finishedKg * 1000);
  const out = {} as Record<PackSizeKey, number>;
  for (const s of PACK_SIZES) out[s.key] = Math.max(0, Math.floor(grams / s.grams));
  return out;
}

export interface QuantityParse { valid: boolean; value: number; error: string | null }
/** Positive number of kg with at most 3 decimals. Blank is "not entered yet" (valid=false, no error). */
export function parseKgInput(raw: string, what = 'quantity'): QuantityParse {
  const t = (raw ?? '').trim();
  if (t === '') return { valid: false, value: 0, error: null };
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return { valid: false, value: 0, error: /^\d+\.\d{4,}$/.test(t) ? 'Use at most 3 decimal places.' : `Enter the ${what} as a number of KG.` };
  const n = Number(t);
  if (!(n > 0)) return { valid: false, value: 0, error: `The ${what} must be greater than zero.` };
  return { valid: true, value: n, error: null };
}

/**
 * One recipe ingredient for a planned batch. Only the name and the required quantity matter to the manufacturer's checklist.
 * The server may also return recorded-stock figures; they are informational for procurement planning and are NEVER used to allow or block production.
 */
export interface IngredientCheckLine { materialKey: string; materialName: string; unit: string; required: number; available?: number; shortfall?: number; status?: string }

/** Ingredients the manufacturer has not ticked yet. The tick is the authority: recorded stock is never consulted. */
export function unconfirmedIngredients(lines: ReadonlyArray<IngredientCheckLine>, confirmed: Readonly<Record<string, boolean>>): IngredientCheckLine[] {
  return lines.filter((l) => !confirmed[l.materialKey]);
}

export interface StartReadiness { canStart: boolean; reasons: string[] }
export function evaluateStart(input: { hasDraft: boolean; quantityValid: boolean; hasRecipe: boolean; checked: boolean; serverOk: boolean; lines: ReadonlyArray<IngredientCheckLine>; confirmed: Readonly<Record<string, boolean>> }): StartReadiness {
  const reasons: string[] = [];
  if (!input.hasDraft) reasons.push('Select a pickle first.');
  if (!input.quantityValid) reasons.push('Enter how much pickle you want to produce.');
  if (input.quantityValid && !input.checked) reasons.push('Loading the ingredient checklist…');
  if (input.checked && !input.serverOk) reasons.push('This pickle has no recipe data to produce from.');
  if (input.checked && input.serverOk && input.lines.length === 0) reasons.push('This recipe has no ingredients to confirm.');
  const unconfirmed = unconfirmedIngredients(input.lines, input.confirmed);
  if (unconfirmed.length > 0) reasons.push(`Please confirm ${unconfirmed.length === 1 ? 'the ingredient' : 'the ingredients'}: ${unconfirmed.map((l) => l.materialName).join(', ')}.`);
  return { canStart: reasons.length === 0, reasons };
}

export interface QuantitySummary { plannedKg: number; finishedKg: number; wastageKg: number; differenceKg: number }
/** Planned vs actual. difference = planned − finished (3 decimals); never negative-zero. */
export function summariseQuantity(plannedKg: number, finishedKg: number, wastageKg = 0): QuantitySummary {
  const r = (n: number) => { const x = Math.round(n * 1000) / 1000; return Object.is(x, -0) ? 0 : x; };
  return { plannedKg: r(plannedKg), finishedKg: r(finishedKg), wastageKg: r(wastageKg), differenceKg: r(plannedKg - finishedKg) };
}

export function validateFinishedQuantity(plannedKg: number, finishedRaw: string, wastageRaw: string): { ok: boolean; errors: string[]; finishedKg: number; wastageKg: number } {
  const errors: string[] = [];
  const f = parseKgInput(finishedRaw, 'finished quantity');
  if (!f.valid) errors.push(f.error ?? 'Enter how much finished pickle you actually produced.');
  let wastageKg = 0;
  if ((wastageRaw ?? '').trim() !== '') {
    const w = /^\d+(\.\d{1,3})?$/.test(wastageRaw.trim()) ? Number(wastageRaw.trim()) : NaN;
    if (!Number.isFinite(w) || w < 0) errors.push('Production wastage must be zero or a positive number of KG.'); else wastageKg = w;
  }
  if (f.valid && f.value > plannedKg * 1.25) errors.push(`That is more than 125% of the planned ${plannedKg} KG. Please check the entry.`);
  return { ok: errors.length === 0, errors, finishedKg: f.value, wastageKg };
}

/** Validates a mixed packaging plan in integer grams (e.g. 40 × 250 g + 30 × 500 g + 18 × 1 kg = 43 kg). */
export function validatePackMix(finishedKg: number, counts: Partial<Record<PackSizeKey, string>>): { ok: boolean; errors: string[]; jars: Record<string, number>; packedGrams: number; remainingGrams: number; totalJars: number } {
  const errors: string[] = []; const jars: Record<string, number> = {}; let packed = 0; let total = 0;
  for (const s of PACK_SIZES) {
    const t = (counts[s.key] ?? '').trim();
    if (t === '') continue;
    if (!/^\d+$/.test(t)) { errors.push(`${s.label}: enter a whole number of jars.`); continue; }
    const n = Number(t);
    if (n > 0) { jars[s.key] = n; packed += n * s.grams; total += n; }
  }
  const finishedGrams = Math.round(finishedKg * 1000);
  if (total === 0 && errors.length === 0) errors.push('Enter at least one jar.');
  if (packed > finishedGrams) errors.push(`The jars add up to ${(packed / 1000).toFixed(3)} kg, which is more than the ${finishedKg} kg produced.`);
  return { ok: errors.length === 0, errors, jars, packedGrams: packed, remainingGrams: finishedGrams - packed, totalJars: total };
}

export function parseBestBeforeDays(raw: string): { valid: boolean; value: number; error: string | null } {
  const t = (raw ?? '').trim();
  if (t === '') return { valid: false, value: 0, error: null };
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > 1095) return { valid: false, value: 0, error: 'Enter the best-before period as a whole number of days between 1 and 1095.' };
  return { valid: true, value: Number(t), error: null };
}

export const BATCH_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft', IN_PRODUCTION: 'In production', MATURING: 'Preservation in progress', QC_PENDING: 'Preservation completed',
  NEEDS_REVIEW: 'Preservation completed', QC_APPROVED: 'Quantity confirmed', QC_REJECTED: 'Rejected', STARTED: 'In production', CANCELLED: 'Cancelled',
};
