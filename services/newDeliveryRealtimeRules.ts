// Pure helpers for the manufacturer live-delivery subscription (no I/O, unit-tested).

export interface DeliveryRealtimeSpec { table: string; filter?: string; source: 'shipment' | 'shipment_history' | 'purchase_order' | 'chat'; }

/** Channels a manufacturer's delivery screens listen to. Filters are scoped by manufacturer / purchase order; RLS applies server-side too. */
export function buildDeliveryRealtimeSpecs(manufacturerId: string | null | undefined, purchaseOrderId?: string | null): DeliveryRealtimeSpec[] {
  if (!manufacturerId) return [];
  const specs: DeliveryRealtimeSpec[] = [
    { table: 'new_shipments', filter: purchaseOrderId ? `purchase_order_id=eq.${purchaseOrderId}` : `manufacturer_user_id=eq.${manufacturerId}`, source: 'shipment' },
    { table: 'new_purchase_orders', filter: purchaseOrderId ? `id=eq.${purchaseOrderId}` : `manufacturer_user_id=eq.${manufacturerId}`, source: 'purchase_order' },
    // History has no manufacturer column; RLS restricts events to shipments the user is a party to.
    { table: 'new_shipment_stage_history', source: 'shipment_history' },
  ];
  return specs;
}

/** Reconnect delay: 1s, 2s, 4s ... capped at 30s. */
export function reconnectDelayMs(attempt: number): number {
  const a = Math.max(0, Math.floor(attempt));
  return Math.min(30000, 1000 * 2 ** a);
}

export function isFailedChannelStatus(status: string): boolean {
  return status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED';
}

/**
 * Coalesces a burst of change events (several tables fire for one stage change) into ONE authoritative refetch.
 * `schedule()` can be called any number of times; `run` fires once after `waitMs` of quiet. Returns controls.
 */
export function createCoalescer(run: () => void, waitMs: number, timers: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void }) {
  let handle: unknown = null;
  let pending = false;
  return {
    schedule() {
      pending = true;
      if (handle != null) timers.clear(handle);
      handle = timers.set(() => { handle = null; if (pending) { pending = false; run(); } }, waitMs);
    },
    cancel() { pending = false; if (handle != null) { timers.clear(handle); handle = null; } },
  };
}
