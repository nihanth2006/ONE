/**
 * Per-size stock rules shared by Explore, the product page and the cart check.
 * customer_products.size_stock only lists sizes that have an inventory row, e.g. {"1 kg": 44}.
 * Once a product tracks stock per size, a size that is NOT in that map has no jars at all (0), it is not "unknown".
 * A product with an empty/missing map is untracked: no size-level restriction is applied (the product-level availability flag still applies).
 */
export type SizeStockMap = Record<string, number> | null | undefined;

export function hasSizeLevelStock(map: SizeStockMap): map is Record<string, number> {
  return !!map && Object.keys(map).length > 0;
}

/** Jars available for a size: the recorded number, 0 when the product tracks sizes but not this one, undefined when untracked. */
export function sizeStockFor(map: SizeStockMap, label: string): number | undefined {
  if (!hasSizeLevelStock(map)) return undefined;
  const n = map[label];
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

export function isSizeSoldOut(map: SizeStockMap, label: string): boolean {
  const n = sizeStockFor(map, label);
  return n !== undefined && n <= 0;
}

export interface SizeOption { label: string; price: number; grams?: number }

/**
 * The size to sell by default: the product's own default size when it has stock (or stock is untracked), otherwise the smallest
 * size that has jars. `price` is what the Explore card shows (products.price for the default size); `cartPrice` is the size's own
 * listed price (sizes[]), which is what the product page, the cart and the server use. null when no size has stock.
 */
export function pickPurchasableSize(
  product: { weightLabel: string; price: number; sizes: SizeOption[]; sizeStockMap?: SizeStockMap },
): { label: string; price: number; cartPrice: number; isDefault: boolean } | null {
  const map = product.sizeStockMap;
  const listed = (label: string, fallback: number) => product.sizes.find((s) => s.label === label)?.price ?? fallback;
  if (!isSizeSoldOut(map, product.weightLabel)) return { label: product.weightLabel, price: product.price, cartPrice: listed(product.weightLabel, product.price), isDefault: true };
  const inStock = [...product.sizes]
    .filter((s) => !isSizeSoldOut(map, s.label))
    .sort((a, b) => (a.grams ?? 0) - (b.grams ?? 0));
  return inStock.length > 0 ? { label: inStock[0].label, price: inStock[0].price, cartPrice: inStock[0].price, isDefault: false } : null;
}

/** First size with stock for the product page's initial selection (falls back to the first listed size). */
export function firstInStockSizeLabel(product: { weightLabel: string; sizes: SizeOption[]; sizeStockMap?: SizeStockMap }): string {
  const listed = product.sizes.find((s) => !isSizeSoldOut(product.sizeStockMap, s.label));
  return listed?.label ?? product.sizes[0]?.label ?? product.weightLabel;
}
