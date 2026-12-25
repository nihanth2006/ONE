import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildManufacturerHistory, filterHistory, HISTORY_CATEGORIES } from './newManufacturerHistory';

const sources = {
  requirements: [{ id: 'r1', ingredient_name: 'Sunflower Oil', supplier_business_name: 'S', required_quantity_kg: 20, status: 'ACCEPTED', created_at: '2026-01-01T00:00:00Z' }],
  paymentRequests: [{ id: 'pq1', product_name: 'Sunflower Oil', agreed_amount_inr: 5000, supplier_name: 'S', quantity: 20, unit: 'kg', status: 'PAID', created_at: '2026-01-02T00:00:00Z' }],
  payments: [{ id: 'h1', amount_inr: 5000, payment_status: 'PAID', razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', paid_at: '2026-01-02T01:00:00Z', created_at: '2026-01-02T01:00:00Z' }],
  purchaseOrders: [{ id: 'po1', po_number: 'PP-PO-1', material_name: 'Sunflower Oil', quantity: 20, unit: 'kg', received_quantity: 18, payment_status: 'PAID', status: 'PARTIALLY_RECEIVED', created_at: '2026-01-02T00:30:00Z', dispatched_at: '2026-01-03T00:00:00Z', dispatch_reference: 'TN-1' }],
  receipts: [{ id: 'rc1', receipt_no: 'GRN-1', material_name: 'Sunflower Oil', delivered_quantity: 18, accepted_quantity: 18, rejected_quantity: 0, unit: 'kg', has_discrepancy: false, received_at: '2026-01-04T00:00:00Z' }],
  rawLedger: [{ id: 'l1', material_key: 'sunflower oil', entry_type: 'RECEIVED', quantity: 18, on_hand_after: 18, created_at: '2026-01-04T00:00:01Z' }],
  recipes: [{ id: 'rec1', product_id: 'prod-avakaya', revision: 1, status: 'APPROVED', shelf_life_days: 180, maturation_days: 2, reviewed_at: '2026-01-05T00:00:00Z' }],
  batches: [{ id: 'b1', batch_code: 'PB-1', product_name: 'Avakaya', planned_output_kg: 100, produced_kg: 100, wastage_kg: 5, status: 'QC_APPROVED', created_at: '2026-01-06T00:00:00Z' }],
  preservation: [{ batch_id: 'b1', status: 'COMPLETED', created_at: '2026-01-06T00:00:01Z', new_production_batches: { batch_code: 'PB-1', product_name: 'Avakaya' } }],
  qc: [{ id: 'q1', batch_id: 'b1', result: 'APPROVED', ph_value: 3.6, jar_counts: { '1 kg': 90 }, created_at: '2026-01-09T00:00:00Z', new_production_batches: { batch_code: 'PB-1', product_name: 'Avakaya' } },
       { id: 'q2', batch_id: 'b2', result: 'REJECTED', ph_value: 4.9, created_at: '2026-01-08T00:00:00Z' }],
  packing: [{ id: 'pk1', batch_id: 'b1', jars: { '1000': 8, '250': 4 }, finished_kg: 9, packed_kg: 9, remaining_kg: 0, created_at: '2026-01-09T00:00:03Z', new_production_batches: { batch_code: 'PB-1' } }],
  publications: [{ id: 'pb1', batch_id: 'b1', size_label: '1 kg', jars: 8, published_at: '2026-01-09T00:00:04Z', new_production_batches: { batch_code: 'PB-1' } }],
  finishedStock: [{ id: 'f1', batch_code: 'PB-1', size_label: '1 kg', jars_remaining: 90, jars_total: 90, expiry_date: '2026-07-01', status: 'AVAILABLE', created_at: '2026-01-09T00:00:02Z' }],
};

describe('manufacturer history', () => {
  it('exposes exactly 15 categories plus ALL', () => {
    assert.equal(HISTORY_CATEGORIES.length, 16);
    assert.equal(HISTORY_CATEGORIES[0].key, 'ALL');
  });

  it('builds every category from real rows and sorts newest first', () => {
    const items = buildManufacturerHistory(sources);
    const cats = new Set(items.map((i) => i.category));
    assert.equal(cats.size, 15);
    for (let i = 1; i < items.length; i++) {
      assert.ok(new Date(items[i - 1].date).getTime() >= new Date(items[i].date).getTime());
    }
  });

  it('only approved inspections become finished approvals; rejected stay in quality checks', () => {
    const items = buildManufacturerHistory(sources);
    assert.equal(filterHistory(items, 'APPROVALS').length, 1);
    assert.equal(filterHistory(items, 'QC').length, 2);
  });

  it('dispatch entries exist only for dispatched orders and carry the reference', () => {
    const items = buildManufacturerHistory(sources);
    const d = filterHistory(items, 'DISPATCH');
    assert.equal(d.length, 1);
    assert.match(d[0].subtitle, /TN-1/);
  });

  it('empty sources produce an empty history (no fabricated rows)', () => {
    assert.deepEqual(buildManufacturerHistory({}), []);
  });
});
