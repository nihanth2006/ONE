import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDeliveryRealtimeSpecs, createCoalescer, isFailedChannelStatus, reconnectDelayMs } from './newDeliveryRealtimeRules';

describe('delivery realtime rules', () => {
  it('no subscription without a signed-in manufacturer', () => {
    assert.deepEqual(buildDeliveryRealtimeSpecs(null), []);
  });
  it('subscribes by manufacturer for lists and by purchase order for details', () => {
    const all = buildDeliveryRealtimeSpecs('m1');
    assert.ok(all.some((s) => s.table === 'new_shipments' && s.filter === 'manufacturer_user_id=eq.m1'));
    assert.ok(all.some((s) => s.table === 'new_purchase_orders' && s.filter === 'manufacturer_user_id=eq.m1'));
    assert.ok(all.some((s) => s.table === 'new_shipment_stage_history'));
    const one = buildDeliveryRealtimeSpecs('m1', 'po9');
    assert.ok(one.some((s) => s.table === 'new_shipments' && s.filter === 'purchase_order_id=eq.po9'));
    assert.ok(one.some((s) => s.table === 'new_purchase_orders' && s.filter === 'id=eq.po9'));
  });
  it('reconnect backoff doubles and caps at 30s', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(reconnectDelayMs), [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });
  it('detects failed channel states', () => {
    for (const s of ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) assert.equal(isFailedChannelStatus(s), true);
    assert.equal(isFailedChannelStatus('SUBSCRIBED'), false);
  });
  it('coalesces a burst of events into one refetch', () => {
    const q: Array<{ fn: () => void; ms: number; id: number } | null> = [];
    let runs = 0;
    const c = createCoalescer(() => { runs++; }, 250, {
      set: (fn, ms) => { q.push({ fn, ms, id: q.length }); return q.length - 1; },
      clear: (h) => { q[h as number] = null; },
    });
    c.schedule(); c.schedule(); c.schedule();
    assert.equal(runs, 0);
    for (const t of q) t?.fn();
    assert.equal(runs, 1);
    c.schedule(); for (const t of q) t?.fn(); // already-run timer fn is guarded by pending flag
    assert.equal(runs, 2);
  });
  it('cancel prevents a pending refetch', () => {
    const q: Array<(() => void) | null> = []; let runs = 0;
    const c = createCoalescer(() => { runs++; }, 10, { set: (fn) => { q.push(fn); return q.length - 1; }, clear: (h) => { q[h as number] = null; } });
    c.schedule(); c.cancel(); q.forEach((f) => f?.());
    assert.equal(runs, 0);
  });
});
