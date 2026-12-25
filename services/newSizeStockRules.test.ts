import test from 'node:test';
import assert from 'node:assert/strict';
import { sizeStockFor, isSizeSoldOut, pickPurchasableSize, firstInStockSizeLabel } from './newSizeStockRules';
import { validateCartAvailability } from './newOutOfStockRules';

const amla = {
  id: 'prod-amla', name: 'Amla Heritage Pickle', isAvailable: true, weightLabel: '500 g', price: 185,
  sizes: [{ label: '250 g', grams: 250, price: 105 }, { label: '500 g', grams: 500, price: 185 }, { label: '1 kg', grams: 1000, price: 345 }],
  sizeStockMap: { '1 kg': 44 } as Record<string, number>,
};

test('a size missing from a tracked stock map has 0 jars; an empty map is untracked', () => {
  assert.equal(sizeStockFor(amla.sizeStockMap, '500 g'), 0);
  assert.equal(sizeStockFor(amla.sizeStockMap, '1 kg'), 44);
  assert.equal(sizeStockFor({}, '500 g'), undefined);
  assert.equal(sizeStockFor(undefined, '500 g'), undefined);
  assert.equal(isSizeSoldOut(amla.sizeStockMap, '250 g'), true);
  assert.equal(isSizeSoldOut({}, '250 g'), false);
});

test('Amla with only 1 kg published: Explore sells the 1 kg size at its own price, product page starts on 1 kg', () => {
  assert.deepEqual(pickPurchasableSize(amla), { label: '1 kg', price: 345, cartPrice: 345, isDefault: false });
  assert.equal(firstInStockSizeLabel(amla), '1 kg');
});

test('default size is kept (and keeps the Explore price) when it has jars or stock is untracked', () => {
  assert.deepEqual(pickPurchasableSize({ ...amla, sizeStockMap: { '500 g': 3, '1 kg': 44 } }), { label: '500 g', price: 185, cartPrice: 185, isDefault: true });
  assert.deepEqual(pickPurchasableSize({ ...amla, sizeStockMap: {} }), { label: '500 g', price: 185, cartPrice: 185, isDefault: true });
  assert.equal(pickPurchasableSize({ ...amla, sizeStockMap: { '500 g': 0, '1 kg': 0 } }), null);
});

test('cart check refuses a 500 g Amla line when only 1 kg jars exist, and accepts the 1 kg line', () => {
  const bad = validateCartAvailability([{ productId: 'prod-amla', name: 'Amla Heritage Pickle', sizeLabel: '500 g', quantity: 1 }], [amla]);
  assert.equal(bad.valid, false);
  assert.match(bad.unavailableItems[0].reason, /500 g pack is Out of Stock/);
  const ok = validateCartAvailability([{ productId: 'prod-amla', name: 'Amla Heritage Pickle', sizeLabel: '1 kg', quantity: 2 }], [amla]);
  assert.equal(ok.valid, true);
  const tooMany = validateCartAvailability([{ productId: 'prod-amla', name: 'Amla Heritage Pickle', sizeLabel: '1 kg', quantity: 45 }], [amla]);
  assert.equal(tooMany.valid, false);
});

test('products with no per-size stock record keep their existing behaviour', () => {
  const untracked = { ...amla, sizeStockMap: undefined };
  assert.equal(validateCartAvailability([{ productId: 'prod-amla', name: 'x', sizeLabel: '500 g', quantity: 1 }], [untracked]).valid, true);
});

import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the customer catalogue loader reads size_stock into sizeStockMap (otherwise no size ever looked sold out)', () => {
  const repo = src('data/repositories/customerSupabaseRepository.ts');
  assert.equal((repo.match(/traceability, sizes, size_stock,/g) ?? []).length, 3); // all three select variants
  assert.match(repo, /sizeStockMap: row\.size_stock/);
});

test('checkout live validation and the cart/checkout screens use live per-size stock and prices', () => {
  const svc = src('services/newOutOfStockService.ts');
  assert.match(svc, /sizeStockMap: p\.sizeStock \?\? p\.sizeStockMap/); // edge result
  assert.match(svc, /select\('id, price, sizes, size_stock'\)/);
  assert.match(src('app/customer/cart.tsx'), /fetchLiveSizesAndStock/);
  assert.match(src('app/customer/checkout.tsx'), /fetchLiveSizesAndStock/);
  assert.match(src('store/useAppStore.ts'), /repriceCart\(get\(\)\.cart, rows\)/);
});
