import React from 'react';
import { Tabs } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';

export default function ShopOwnerTabsLayout() {
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const pendingRequests = outletRequests.filter((r) => r.status === 'NEW' || r.status === 'REVISED_OFFER_SENT').length;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={() => null}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="newIncomingRequests" options={{ title: 'Requests' }} />
      <Tabs.Screen name="newRequestPickles" options={{ title: 'Request' }} />
      <Tabs.Screen name="newPurchaseBills" options={{ title: 'Bills' }} />
      <Tabs.Screen name="newMyOrders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="newMyShop" options={{ title: 'Shop' }} />
    </Tabs>
  );
}
