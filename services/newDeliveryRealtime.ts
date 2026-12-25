// Live delivery sync for the manufacturer. A supplier stage change (new_shipments / history / PO) triggers ONE debounced refetch
// of the authoritative record. Reconnects with backoff, refetches after every (re)connect and when the app returns to the foreground.
import { useEffect, useRef } from 'react';
import { AppState } from '@/theme/newThemedReactNative';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { buildDeliveryRealtimeSpecs, createCoalescer, isFailedChannelStatus, reconnectDelayMs } from './newDeliveryRealtimeRules';

export type DeliveryLiveStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export function subscribeDeliveryChanges(
  manufacturerId: string | null | undefined,
  purchaseOrderId: string | null | undefined,
  onChange: () => void,
  onStatus?: (s: DeliveryLiveStatus) => void,
): () => void {
  const specs = buildDeliveryRealtimeSpecs(manufacturerId, purchaseOrderId);
  if (!supabase || specs.length === 0) { onStatus?.('offline'); return () => {}; }
  const client = supabase;
  let channel: ReturnType<typeof client.channel> | null = null;
  let attempt = 0;
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  const refetch = createCoalescer(onChange, 250, { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as any) });

  const connect = () => {
    if (stopped) return;
    if (channel) { void client.removeChannel(channel); channel = null; }
    onStatus?.(attempt === 0 ? 'connecting' : 'reconnecting');
    const ch = client.channel(createUniqueRealtimeTopic(`mfg-delivery-${manufacturerId}-${purchaseOrderId ?? 'all'}`));
    for (const s of specs) {
      ch.on('postgres_changes' as any, s.filter ? { event: '*', schema: 'public', table: s.table, filter: s.filter } : { event: '*', schema: 'public', table: s.table }, () => refetch.schedule());
    }
    ch.subscribe((status: string) => {
      if (stopped) return;
      if (status === 'SUBSCRIBED') {
        const wasRetry = attempt > 0;
        attempt = 0;
        onStatus?.('live');
        if (wasRetry) onChange(); // events may have been missed while disconnected
      } else if (isFailedChannelStatus(status)) {
        onStatus?.('reconnecting');
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(() => { attempt += 1; connect(); }, reconnectDelayMs(attempt));
      }
    });
    channel = ch;
  };
  connect();

  const appSub = AppState.addEventListener('change', (st) => { if (st === 'active') refetch.schedule(); });
  return () => {
    stopped = true;
    refetch.cancel();
    if (retryTimer) clearTimeout(retryTimer);
    appSub.remove();
    if (channel) void client.removeChannel(channel);
  };
}

/** React hook: `reload` is called (debounced, de-duplicated) whenever a delivery record changes. Returns nothing; use onStatus for a live badge. */
export function useDeliveryRealtime(
  manufacturerId: string | null | undefined,
  purchaseOrderId: string | null | undefined,
  reload: () => void,
  onStatus?: (s: DeliveryLiveStatus) => void,
) {
  const reloadRef = useRef(reload); reloadRef.current = reload;
  const statusRef = useRef(onStatus); statusRef.current = onStatus;
  useEffect(() => subscribeDeliveryChanges(manufacturerId, purchaseOrderId, () => reloadRef.current(), (s) => statusRef.current?.(s)), [manufacturerId, purchaseOrderId]);
}
