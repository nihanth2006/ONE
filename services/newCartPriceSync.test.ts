import test from 'node:test';
import assert from 'node:assert/strict';
import { repriceCart, priceChangeMessage } from './newCartPriceSync';
import { pickPurchasableSize } from './newSizeStockRules';

const line = (productId: string, sizeLabel: string, unitPrice: number, quantity = 1) => ({ productId, name: productId, maker: 'm', sizeLabel, unitPrice, quantity, image: '' });

test('a cart line follows the live size price; unchanged lines and combo lines are left alone', () => {
  const cart = [line('prod-coriander', '250 g', 149, 2), line('prod-amla', '1 kg', 345), line('combo-1', 'Combo', 500)];
  const live = [
    { id: 'prod-coriander', sizes: [{ label: '250 g', price: 99 }, { label: '500 g', price: 169 }] },
    { id: 'prod-amla', sizes: [{ label: '1 kg', price: 345 }] },
  ];
  const r = repriceCart(cart, live);
  assert.equal(r.cart[0].unitPrice, 99);
  assert.equal(r.cart[0].quantity, 2); // quantity untouched
  assert.equal(r.cart[1], cart[1]); // same object when nothing changed
  assert.equal(r.cart[2], cart[2]); // combo line (not a product id) untouched
  assert.deepEqual(r.changes.map((c) => [c.productId, c.from, c.to]), [['prod-coriander', 149, 99]]);
  assert.match(priceChangeMessage(r.changes), /149 → ₹99/);
});

test('a manufacturer-published price reaches an existing cart; invalid or missing sizes never change a line', () => {
  const cart = [line('prod-x', '500 g', 200)];
  assert.equal(repriceCart(cart, [{ id: 'prod-x', sizes: [{ label: '500 g', price: 215 }] }]).cart[0].unitPrice, 215);
  assert.equal(repriceCart(cart, [{ id: 'prod-x', sizes: [{ label: '500 g', price: 0 }] }]).cart, cart);
  assert.equal(repriceCart(cart, [{ id: 'prod-x', sizes: [{ label: '1 kg', price: 300 }] }]).cart, cart);
  assert.equal(repriceCart(cart, []).cart, cart);
});

test('Explore adds to cart at the size price that the product page and server use, while its card keeps showing products.price', () => {
  const coriander = { weightLabel: '250 g', price: 149, sizes: [{ label: '250 g', grams: 250, price: 99 }, { label: '500 g', grams: 500, price: 169 }], sizeStockMap: {} as Record<string, number> };
  const s = pickPurchasableSize(coriander)!;
  assert.equal(s.price, 149); // card display unchanged (pending owner approval)
  assert.equal(s.cartPrice, 99); // cart/server price
});
