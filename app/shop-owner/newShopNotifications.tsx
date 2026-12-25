import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Hero, Loading, MfgPage, fmtDate, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopNotifications, markShopNotificationRead } from '@/services/newMfgRedesignService';
import { useRealtimeReload } from '@/components/shopowner/newShopUi';

/** Notifications written by the database when a request is approved, revised, rejected, dispatched, or fulfilled. */
export default function ShopNotificationsScreen() {
  const router = useRouter();
  const data = useAsyncData(fetchShopNotifications);
  useRealtimeReload(['notifications'], () => { void data.reload(false); });
  const list = data.data ?? [];
  const open = async (id: string, route: string | null, unread: boolean) => {
    if (unread) { try { await markShopNotificationRead(id); } catch { /* the list reloads anyway */ } }
    if (route && route.startsWith('/shop-owner')) router.push(route as any); else await data.reload(false);
  };
  return (
    <MfgPage title="Notifications" state={data} testID="shop-notifications-screen">
      <Hero kicker="SHOP OWNER" title="Updates on your requests" sub="New messages appear here instantly." />
      {list.some((n) => n.unread) ? <Button title="Mark all as read" variant="secondary" compact onPress={async () => { await markShopNotificationRead().catch(() => {}); await data.reload(false); }} /> : null}
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {!data.loading && !data.error && list.length === 0 ? <Empty icon="notifications-outline" title="No notifications yet" /> : null}
      {list.map((n) => (
        <Card key={n.id} onPress={() => { void open(n.id, n.route, n.unread); }}>
          <View style={st.row}><Text style={[st.title, n.unread && { color: '#075B25' }]}>{n.unread ? '● ' : ''}{n.title}</Text><Text style={st.muted}>{fmtDate(n.createdAt)}</Text></View>
          <Text style={st.muted}>{n.body}</Text>
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 13.5, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
});
