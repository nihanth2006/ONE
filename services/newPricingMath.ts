// Recipe batch pricing. Selling Price = Total Cost / (1 - Gross Margin). Pure; no stored defaults.

export const MARGIN_PRESETS = [25, 30, 40] as const;
export const PRICE_SIZES = [{ label: '250 g', grams: 250 }, { label: '500 g', grams: 500 }, { label: '1 kg', grams: 1000 }] as const;

export interface CostLines {
  ingredients: number; oil: number; packaging: number; labour: number; gas: number; overheads: number; additional: number;
}

const n = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };

export const totalCost = (c: CostLines): number =>
  n(c.ingredients) + n(c.oil) + n(c.packaging) + n(c.labour) + n(c.gas) + n(c.overheads) + n(c.additional);

/** Selling price from total cost and a gross-margin percentage (1..95). Returns null when it cannot be computed. */
export function sellingPrice(cost: number, marginPct: number): number | null {
  if (!Number.isFinite(cost) || cost <= 0) return null;
  if (!Number.isFinite(marginPct) || marginPct <= 0 || marginPct >= 95) return null;
  return cost / (1 - marginPct / 100);
}

export interface SizePrice { label: string; grams: number; cost: number; price: number | null }

/** Cost and suggested price for each jar size from the batch's cost per kg. Whole rupees (rounded up so the margin is never undershot). */
export function pricesForSizes(costPerKg: number, marginPct: number): SizePrice[] {
  return PRICE_SIZES.map((s) => {
    const cost = (costPerKg * s.grams) / 1000;
    const p = sellingPrice(cost, marginPct);
    return { label: s.label, grams: s.grams, cost, price: p == null ? null : Math.ceil(p) };
  });
}

/** Realised gross margin % for a price given a cost; null when not computable. */
export function marginOf(cost: number, price: number): number | null {
  if (!(cost > 0) || !(price > 0)) return null;
  return ((price - cost) / price) * 100;
}
