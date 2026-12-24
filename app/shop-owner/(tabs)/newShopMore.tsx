import React from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/common/Button';
import { Card, Hero, MfgPage, SectionTitle, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchMyShopProfile, fetchShopNotifications } from '@/services/newMfgRedesignService';
import { LinkRow } from '@/components/shopowner/newShopUi';
import { useAppStore } from '@/store/useAppStore';

/** More: Shop Profile, Shop Details, My Requests, My Stock, Delivery History, Notifications, Settings, Help and Support, Logout. */
export default function ShopMoreScreen() {
  const router = useRouter();
  const signOut = useAppStore((s) => s.signOut);
  const data = useAsyncData(async () => ({ profile: await fetchMyShopProfile(), unread: (await fetchShopNotifications().catch(() => [])).filter((n) => n.unread).length }));
  const p = data.data?.profile ?? null;
  const go = (path: string, params?: Record<string, string>) => () => router.push((params ? { pathname: path, params } : path) as any);
  return (
    <MfgPage title="More" showBack={false} state={data} testID="shop-more-screen">
      <Hero kicker="SHOP OWNER" title={p?.shopName ?? 'My shop'} sub={p ? `${p.ownerName} · Shop No. ${p.shopNumber} · ${p.shopOwnerCode}` : 'Complete your shop profile'} />
      <SectionTitle>Account</SectionTitle>
      <Card>
        <LinkRow icon="person-outline" title="Shop Profile" sub="Owner name, mobile, email and your Shop Owner ID" onPress={go('/shop-owner/newMyShop', { section: 'profile' })} testID="shop-more-profile" />
        <LinkRow icon="storefront-outline" title="Shop Details" sub="Shop name, number, address, type and location" onPress={go('/shop-owner/newMyShop', { section: 'shop' })} testID="shop-more-details" />
        <LinkRow icon="notifications-outline" title="Notifications" sub={data.data?.unread ? `${data.data.unread} unread` : 'Request updates and deliveries'} onPress={go('/shop-owner/newShopNotifications')} testID="shop-more-notifications" />
      </Card>
      <SectionTitle>Stock</SectionTitle>
      <Card>
        <LinkRow icon="document-text-outline" title="My Requests" sub="Every stock request and its status" onPress={go('/shop-owner/newShopMyRequests')} testID="shop-more-requests" />
        <LinkRow icon="cube-outline" title="My Stock" sub="Pickles in your shop, by batch, with ledger" onPress={go('/shop-owner/newShopStock')} testID="shop-more-stock" />
        <LinkRow icon="bus-outline" title="Delivery History" sub="Confirmed deliveries and purchase bills" onPress={go('/shop-owner/newShopDeliveryHistory')} testID="shop-more-deliveries" />
      </Card>
      <SectionTitle>Support</SectionTitle>
      <Card>
        <LinkRow icon="settings-outline" title="Settings" sub="Appearance and account" onPress={go('/shop-owner/newShopSettings')} testID="shop-more-settings" />
        <LinkRow icon="help-circle-outline" title="Help and Support" sub="How requests, approval and receiving work" onPress={go('/shop-owner/newShopHelp')} testID="shop-more-help" />
      </Card>
      <Button title="Logout" variant="danger" onPress={() => { signOut(); router.replace('/auth/login' as any); }} testID="shop-logout-btn" />
    </MfgPage>
  );
}
