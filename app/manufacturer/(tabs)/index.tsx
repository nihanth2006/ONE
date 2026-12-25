import NewJarShowcaseStrip from '@/components/brand/newJarShowcaseStrip';
import React, { useEffect } from 'react';
import { Text, View, StyleSheet } from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, ErrorBox, Grid, Hero, Loading, MfgPage, SectionTitle, Stat, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchHomeOverview } from '@/services/newMfgRedesignService';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

/** Home: live business overview. Every figure comes from new_mfg_home_overview (server-side, this manufacturer only). */
export default function ManufacturerHomeScreen() {
  const router = useRouter();
  useRootBackProtection('Manufacturer');
  const profile = useAppStore((s) => s.manufacturerProfile);
  const state = useAsyncData(fetchHomeOverview);
  const { data: h, loading, error, reload } = state;

  // Orders, requests, stock and procurement change on the server: refresh a moment after any of them move.
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const bump = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { void reload(false); }, 500); };
    const ch = client.channel(`mfg-home-${Date.now()}`);
    for (const table of ['new_manufacturer_order_fulfillments', 'new_shop_requests', 'new_purchase_orders', 'new_finished_batch_stock', 'new_manufacturer_requirements']) {
      ch.on('postgres_changes' as any, { event: '*', schema: 'public', table }, bump);
    }
    ch.subscribe();
    return () => { if (timer) clearTimeout(timer); void client.removeChannel(ch); };
  }, [reload]);

  const go = (route: string) => () => router.push(route as any);
  const org = profile?.companyName || 'Your business';
  const rawEntries = h ? Object.entries(h.rawStock) : [];
  const rawText = rawEntries.length ? rawEntries.map(([u, q]) => `${Number(q).toLocaleString('en-IN')} ${u}`).join(' · ') : 'None';

  return (
    <MfgPage title="Home" showBack={false} state={state} testID="manufacturer-home-screen">
      <NewJarShowcaseStrip caption="Your pickles, live" />
      <Hero kicker="MANUFACTURER HOME" title={org} sub="Live figures from your orders, stock, batches and procurement." />

      {error ? <ErrorBox message={error} onRetry={() => reload(true)} /> : null}
      {loading && !h ? <Loading /> : null}

      {h ? (
        <>
          <SectionTitle>Customer orders</SectionTitle>
          <Grid>
            <Stat icon="receipt-outline" label="Total orders" value={h.orders.total} onPress={go('/manufacturer/newCustomerOrders')} testID="home-orders-total" />
            <Stat icon="time-outline" label="Pending" value={h.orders.pending} tone={h.orders.pending > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newCustomerOrders')} testID="home-orders-pending" />
            <Stat icon="checkmark-circle-outline" label="Accepted" value={h.orders.accepted} onPress={go('/manufacturer/newCustomerOrders')} />
            <Stat icon="flame-outline" label="Preparing" value={h.orders.preparing} onPress={go('/manufacturer/newCustomerOrders')} />
            <Stat icon="bus-outline" label="Dispatched" value={h.orders.dispatched} onPress={go('/manufacturer/newCustomerOrders')} />
            <Stat icon="home-outline" label="Delivered" value={h.orders.delivered} tone="good" onPress={go('/manufacturer/newCustomerOrders')} />
          </Grid>

          <SectionTitle>This month</SectionTitle>
          <Grid>
            <Stat icon="cash-outline" label="Revenue" value={money(h.monthly.revenue)} sub="excludes cancelled & returned" tone="good" testID="home-month-revenue" />
            <Stat icon="cart-outline" label="Orders" value={h.monthly.orders} />
            <Stat icon="cube-outline" label="Jars sold" value={h.monthly.jars} />
          </Grid>

          <SectionTitle>Stock & production</SectionTitle>
          <Grid>
            <Stat icon="layers-outline" label="Raw stock" value={rawText} onPress={go('/manufacturer/(tabs)/newInventory')} />
            <Stat icon="ribbon-outline" label="Finished stock" value={`${h.finishedStock.kg.toLocaleString('en-IN')} kg`} sub={`${h.finishedStock.jars} jars on sale`} onPress={go('/manufacturer/(tabs)/newInventory')} />
            <Stat icon="flask-outline" label="Active batches" value={h.activeBatches} onPress={go('/manufacturer/newProductionManagement')} />
          </Grid>

          <SectionTitle>Needs your attention</SectionTitle>
          <Grid>
            <Stat icon="alert-circle-outline" label="Low-stock materials" value={h.lowStock.raw} tone={h.lowStock.raw > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newRawMaterialInventory')} />
            <Stat icon="hourglass-outline" label="Raw lots expiring in 14 days" value={h.lowStock.rawExpiring} tone={h.lowStock.rawExpiring > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newRawMaterialInventory')} />
            <Stat icon="cart-outline" label="Pending procurement requests" value={h.procurement.pendingRequests} tone={h.procurement.pendingRequests > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newMyIngredientRequests')} />
            <Stat icon="card-outline" label="Quotations awaiting payment" value={h.procurement.awaitingPayment} tone={h.procurement.awaitingPayment > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newPurchaseOrders')} />
            <Stat icon="download-outline" label="Deliveries to receive" value={h.procurement.awaitingReceipt} onPress={go('/manufacturer/newMaterialReceiving')} />
            <Stat icon="storefront-outline" label="Shop-owner requests pending" value={h.shopRequests.pending} tone={h.shopRequests.pending > 0 ? 'alert' : 'neutral'} onPress={go('/manufacturer/newShopRequests')} testID="home-shop-requests" />
            <Stat icon="chatbubbles-outline" label="Unread chats" value={h.unreadChats} onPress={go('/manufacturer/(tabs)/newBusinessChat')} />
            <Stat icon="timer-outline" label="Finished jars expiring in 30 days" value={h.lowStock.finishedExpiring} onPress={go('/manufacturer/(tabs)/newInventory')} />
          </Grid>

          <SectionTitle>Customer home screen</SectionTitle>
          <Card onPress={go('/manufacturer/newCustomerHomeManagement')} testID="home-customer-home-card">
            <Text style={st.cardTitle}>Manage what customers see</Text>
            <Text style={st.cardSub}>Publish or hide pickles, feature them, set their order, edit descriptions, images and promo lines. Changes appear in the customer app straight away.</Text>
          </Card>
        </>
      ) : null}
    </MfgPage>
  );
}

const st = StyleSheet.create({
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 15, color: T.deepGreen },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: T.mutedText, lineHeight: 17 },
});
