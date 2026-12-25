import type { CartItem } from '@/types';

/**
 * Cart lines keep the price they were added at, so a price the manufacturer publishes later never reached a cart that already existed.
 * The authoritative price of a package is its entry in customer_products.sizes[] (also what the server charges at checkout),
 * so every non-combo cart line is re-priced from the live size list. Combo lines (ids that are not products) are left alone.
 * Orders already placed are unaffected: order_items stores its own unit_price snapshot.
 */
export interface LivePricedProduct { id: string; sizes?: { label: string; price: number }[] | null }
export interface CartPriceChange { productId: string; sizeLabel: string; name: string; from: number; to: number }

export function repriceCart(cart: CartItem[], live: LivePricedProduct[]): { cart: CartItem[]; changes: CartPriceChange[] } {
  const byId = new Map(live.map((p) => [p.id, p]));
  const changes: CartPriceChange[] = [];
  const next = cart.map((line) => {
    const sz = byId.get(line.productId)?.sizes?.find((s) => s.label === line.sizeLabel);
    const price = sz ? Math.round(Number(sz.price)) : NaN;
    if (!Number.isFinite(price) || price <= 0 || price === line.unitPrice) return line;
    changes.push({ productId: line.productId, sizeLabel: line.sizeLabel, name: line.name, from: line.unitPrice, to: price });
    return { ...line, unitPrice: price };
  });
  return { cart: changes.length > 0 ? next : cart, changes };
}

export function priceChangeMessage(changes: CartPriceChange[]): string {
  const first = changes[0];
  const more = changes.length > 1 ? ` and ${changes.length - 1} more` : '';
  return `Price updated to the current price: ${first.name} (${first.sizeLabel}) ₹${first.from} → ₹${first.to}${more}.`;
}
