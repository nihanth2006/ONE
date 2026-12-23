import React from 'react';
import { useRouter } from 'expo-router';
import { Text } from '@/theme/newThemedReactNative';
import { Button } from '@/components/common/Button';
import { Card, ErrorBox, Grid, Hero, Loading, MfgPage, SectionTitle, Stat, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchMyShopProfile, fetchShopRequests } from '@/services/newMfgRedesignService';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

/** Shop owner home: registration prompt, then live counts of this shop's own requests. */
export default function ShopOwnerDashboardScreen() {
  const router = useRouter();
  useRootBackProtection('Shop Owner');
  const home = useAsyncData(async () => ({ profile: await fetchMyShopProfile(), requests: await fetchShopRequests() }));
  const p = home.data?.profile ?? null; const reqs = home.data?.requests ?? [];
  const c = (s: string[]) => reqs.filter((r) => s.includes(r.status)).length;
  const spent = reqs.filter((r) => r.status === 'DELIVERED').reduce((t, r) => t + r.totalAmount, 0);
  return (
    <MfgPage title="Shop Home" showBack={false} state={home} testID="shop-home-screen">
      <Hero kicker="SHOP OWNER" title={p?.shopName ?? 'Welcome'} sub={p ? `Shop ${p.shopNumber} · ${p.city}` : 'Register your shop to start requesting stock.'} />
      {home.error ? <ErrorBox message={home.error} onRetry={() => home.reload(true)} /> : null}
      {home.loading && !home.data ? <Loading /> : null}
      {home.data && !p ? (<Card><Text>Your shop is not registered yet.</Text><Button title="Register my shop" onPress={() => router.push('/shop-owner/(tabs)/newMyShop' as any)} /></Card>) : null}
      {p ? (
        <>
          <SectionTitle>Your requests</SectionTitle>
          <Grid>
            <Stat icon="time-outline" label="Waiting" value={c(['SUBMITTED'])} onPress={() => router.push('/shop-owner/(tabs)/newIncomingRequests' as any)} />
            <Stat icon="flame-outline" label="In progress" value={c(['APPROVED', 'PREPARING', 'DISPATCHED'])} onPress={() => router.push('/shop-owner/(tabs)/newMyOrders' as any)} />
            <Stat icon="checkmark-done-outline" label="Delivered" value={c(['DELIVERED'])} tone="good" onPress={() => router.push('/shop-owner/(tabs)/newPurchaseBills' as any)} />
            <Stat icon="cash-outline" label="Purchased" value={money(spent)} />
          </Grid>
          <Button title="Request pickles" onPress={() => router.push('/shop-owner/(tabs)/newRequestPickles' as any)} testID="shop-home-request-btn" />
        </>
      ) : null}
    </MfgPage>
  );
}
