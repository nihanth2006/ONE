import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Grid, Hero, Loading, MfgPage, SectionTitle, Stat, fmtDate, fmtQty, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchMyShopProfile, fetchShopHomeOverview } from '@/services/newMfgRedesignService';
import { shopStatusLabel } from '@/services/newShopOwnerRules';
import { useRealtimeReload } from '@/components/shopowner/newShopUi';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

/** Shop Owner home: every number is read from the database through new_shop_home_overview (this shop's own rows only). */
export default function ShopOwnerDashboardScreen() {
  const router = useRouter();
  useRootBackProtection('Shop Owner');
  const home = useAsyncData(async () => ({ profile: await fetchMyShopProfile(), overview: await fetchShopHomeOverview() }));
  useRealtimeReload(['new_shop_requests', 'new_shop_inventory', 'new_outlet_stock_listings'], () => { void home.reload(false); });
  const p = home.data?.profile ?? null;
  const o = home.data?.overview ?? null;
  const go = (path: string) => () => router.push(path as any);
  return (
    <MfgPage title="Shop Home" showBack={false} state={home} testID="shop-home-screen">
      <Hero kicker="SHOP OWNER" title={p ? `Welcome, ${p.ownerName}` : 'Welcome'} sub={p ? `${p.shopName} · Shop No. ${p.shopNumber} · ${p.city}` : 'Set up your shop to start requesting stock.'} />
      {p ? <Text style={st.id} testID="shop-owner-id">Shop Owner ID · {p.shopOwnerCode}</Text> : null}
      {home.error ? <ErrorBox message={home.error} onRetry={() => home.reload(true)} /> : null}
      {home.loading && !home.data ? <Loading /> : null}
      {home.data && !p ? (<Card><Text>Your shop is not registered yet.</Text><Button title="Register my shop" onPress={go('/shop-owner/newMyShop')} /></Card>) : null}
      {o && p ? (
        <>
          <SectionTitle>Stock you can request</SectionTitle>
          <Grid>
            <Stat icon="cube-outline" label="Manufacturer listings" value={o.market.listings} sub={`${fmtQty(o.market.kg, 'kg')} from ${o.market.manufacturers} manufacturer${o.market.manufacturers === 1 ? '' : 's'}`} onPress={go('/shop-owner/newShopMarketplace')} />
            <Stat icon="storefront-outline" label="Available pickle stock" value={fmtQty(o.stock.kg, 'kg')} sub={`${o.stock.packets} packets in your shop`} tone="good" onPress={go('/shop-owner/newShopStock')} />
          </Grid>
          <SectionTitle>My stock requests</SectionTitle>
          <Grid>
            <Stat icon="document-text-outline" label="My stock requests" value={o.requests.total} onPress={go('/shop-owner/newShopMyRequests')} />
            <Stat icon="time-outline" label="Pending" value={o.requests.pending} tone={o.requests.pending ? 'alert' : 'neutral'} onPress={go('/shop-owner/newShopMyRequests')} />
            <Stat icon="checkmark-circle-outline" label="Approved" value={o.requests.approved} onPress={go('/shop-owner/newShopMyRequests')} />
            <Stat icon="bus-outline" label="On the way" value={o.requests.inTransit} onPress={go('/shop-owner/newShopMyRequests')} />
            <Stat icon="checkmark-done-outline" label="Received stock" value={fmtQty(o.stock.receivedKg, 'kg')} sub={`${o.requests.fulfilled} fulfilled`} tone="good" onPress={go('/shop-owner/newShopDeliveryHistory')} />
          </Grid>
          <Button title="Browse manufacturer stock" onPress={go('/shop-owner/newShopMarketplace')} testID="shop-home-browse-btn" />
          <SectionTitle>Recent activity</SectionTitle>
          {o.recent.length === 0 ? <Empty icon="time-outline" title="No activity yet" text="Your requests and deliveries will appear here." /> : null}
          {o.recent.map((e, i) => (
            <Card key={`${e.at}-${i}`}>
              <View style={st.row}><Text style={st.title}>{e.requestNo}</Text><Text style={st.muted}>{fmtDate(e.at)}</Text></View>
              <Text style={st.muted}>{shopStatusLabel(e.status)}{e.note ? ` · ${e.note}` : ''}</Text>
            </Card>
          ))}
        </>
      ) : null}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  id: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: T.mutedText, letterSpacing: 0.4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: Fonts.sansBold, fontSize: 13, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
});
