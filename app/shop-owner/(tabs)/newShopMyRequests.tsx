import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/common/Button';
import { Chips, Empty, ErrorBox, Hero, Loading, MfgPage, SearchBox, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopRequests } from '@/services/newMfgRedesignService';
import { isOpenRequest } from '@/services/newShopOwnerRules';
import { RequestCard, useRealtimeReload } from '@/components/shopowner/newShopUi';

type F = 'open' | 'SUBMITTED' | 'REVISION_REQUESTED' | 'APPROVED' | 'DISPATCHED' | 'FULFILLED' | 'closed' | 'all';

/** My Requests: live list with status filters. Status changes made by the manufacturer arrive through Supabase Realtime. */
export default function ShopMyRequestsScreen() {
  const router = useRouter();
  const reqs = useAsyncData(fetchShopRequests);
  useRealtimeReload(['new_shop_requests', 'new_shop_request_items'], () => { void reqs.reload(false); });
  const [f, setF] = useState<F>('open');
  const [q, setQ] = useState('');
  const list = useMemo(() => (reqs.data ?? []).filter((r) => {
    const okF = f === 'all' ? true : f === 'open' ? isOpenRequest(r.status) : f === 'closed' ? ['REJECTED', 'CANCELLED'].includes(r.status) : f === 'FULFILLED' ? ['FULFILLED', 'DELIVERED'].includes(r.status) : f === 'APPROVED' ? ['ACCEPTED', 'APPROVED', 'PREPARING'].includes(r.status) : r.status === f;
    const t = q.trim().toLowerCase();
    return okF && (!t || r.requestNo.toLowerCase().includes(t) || r.items.some((i) => i.productName.toLowerCase().includes(t) || i.batchCode.toLowerCase().includes(t)) || (r.manufacturerName ?? '').toLowerCase().includes(t));
  }), [reqs.data, f, q]);
  return (
    <MfgPage title="My Requests" showBack={false} state={reqs} testID="shop-my-requests-screen">
      <Hero kicker="SHOP OWNER" title="My stock requests" sub="Track every request from Pending to Fulfilled. You can cancel until the manufacturer starts preparing." />
      <SearchBox value={q} onChange={setQ} placeholder="Search request no., pickle or batch" />
      <Chips value={f} onChange={setF} options={[
        { value: 'open', label: 'Open' }, { value: 'SUBMITTED', label: 'Pending' }, { value: 'REVISION_REQUESTED', label: 'Revision' }, { value: 'APPROVED', label: 'Approved' },
        { value: 'DISPATCHED', label: 'On the way' }, { value: 'FULFILLED', label: 'Fulfilled' }, { value: 'closed', label: 'Rejected / cancelled' }, { value: 'all', label: 'All' },
      ]} />
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && !reqs.error && list.length === 0 ? <Empty icon="document-text-outline" title="No requests here" text="Browse the marketplace and send your first stock request." /> : null}
      {list.map((r) => <RequestCard key={r.id} r={r} onPress={() => router.push({ pathname: '/shop-owner/newShopRequestDetails', params: { id: r.id } } as any)} />)}
      <Button title="Browse manufacturer stock" variant="secondary" onPress={() => router.push('/shop-owner/newShopMarketplace' as any)} />
    </MfgPage>
  );
}
