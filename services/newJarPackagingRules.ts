// Pure jar-packaging arithmetic for the UI. The database (new_pack_compute_kg / new_batch_packing_save) is the authority;
// these helpers use INTEGER GRAMS only, so the preview can never differ from the server by a floating-point artefact.

export const JAR_SIZES = [
  { key: '100', grams: 100, label: '100 g' },
  { key: '250', grams: 250, label: '250 g' },
  { key: '500', grams: 500, label: '500 g' },
  { key: '1000', grams: 1000, label: '1 kg' },
] as const;
export type JarSizeKey = (typeof JAR_SIZES)[number]['key'];

export type JarCountResult = { ok: true; value: number } | { ok: false; error: string };

/** A blank field means 0 jars. Only whole non-negative numbers are accepted (no silent rounding). */
export function parseJarCount(raw: string | undefined, label: string): JarCountResult {
  const t = (raw ?? '').trim();
  if (t === '') return { ok: true, value: 0 };
  if (!/^\d+$/.test(t)) return { ok: false, error: `${label}: jar count must be a whole number.` };
  const n = Number(t);
  if (!Number.isSafeInteger(n) || n > 1_000_000) return { ok: false, error: `${label}: jar count is too large.` };
  return { ok: true, value: n };
}

/** "9", "9.5", "9.125" -> grams as an integer. More than 3 decimals is rejected, never rounded. */
export function parseKgToGrams(raw: string | undefined): { ok: true; grams: number } | { ok: false; error: string } {
  const t = (raw ?? '').trim();
  if (t === '') return { ok: false, error: 'Enter the finished quantity in kg.' };
  const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(t);
  if (!m) return { ok: false, error: /^\d+\.\d{4,}$/.test(t) ? 'Finished quantity can have at most 3 decimal places.' : 'Finished quantity must be a positive number of kg.' };
  const grams = Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0') || '0');
  if (grams <= 0) return { ok: false, error: 'Finished quantity must be greater than zero.' };
  return { ok: true, grams };
}

export function formatGramsAsKg(grams: number): string {
  const sign = grams < 0 ? '-' : '';
  const a = Math.abs(Math.trunc(grams));
  return `${sign}${Math.floor(a / 1000)}.${String(a % 1000).padStart(3, '0')}`;
}

export interface PackingPlan {
  ok: boolean;
  errors: string[];
  finishedGrams: number | null;
  packedGrams: number;
  remainingGrams: number | null;
  jars: Record<string, number>; // only sizes with at least one jar
  totalJars: number;
}

/**
 * Validates one packing plan. All sizes entered here are COMBINED (packed together); to compare alternatives such as
 * "20 x 500 g OR 10 x 1 kg", evaluate them as separate plans.
 */
export function computePackingPlan(finishedKgRaw: string, counts: Partial<Record<JarSizeKey, string>>, capGrams?: number | null): PackingPlan {
  const errors: string[] = [];
  const f = parseKgToGrams(finishedKgRaw);
  const finishedGrams = f.ok ? f.grams : null;
  if (!f.ok) errors.push(f.error);
  if (f.ok && capGrams != null && f.grams > capGrams) errors.push(`Finished quantity (${formatGramsAsKg(f.grams)} kg) cannot exceed produced minus wastage (${formatGramsAsKg(capGrams)} kg).`);
  let packed = 0;
  let totalJars = 0;
  const jars: Record<string, number> = {};
  for (const s of JAR_SIZES) {
    const r = parseJarCount(counts[s.key], s.label);
    if (!r.ok) { errors.push(r.error); continue; }
    if (r.value > 0) { jars[s.key] = r.value; packed += r.value * s.grams; totalJars += r.value; }
  }
  if (totalJars === 0 && errors.length === 0) errors.push('Enter at least one jar.');
  const remaining = finishedGrams == null ? null : finishedGrams - packed;
  if (remaining != null && remaining < 0) errors.push(`Packed jars total ${formatGramsAsKg(packed)} kg, which exceeds the finished quantity by ${formatGramsAsKg(-remaining)} kg.`);
  return { ok: errors.length === 0, errors, finishedGrams, packedGrams: packed, remainingGrams: remaining, jars, totalJars };
}
