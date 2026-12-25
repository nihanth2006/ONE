import React from 'react';
import { Tabs } from 'expo-router';

/** The bottom navigation is drawn by NewRoleNavigationOverlay (role "shop_owner"), so the built-in tab bar is hidden. */
export default function ShopOwnerTabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="newShopMarketplace" options={{ title: 'Marketplace' }} />
      <Tabs.Screen name="newShopMyRequests" options={{ title: 'Requests' }} />
      <Tabs.Screen name="newShopStock" options={{ title: 'My Stock' }} />
      <Tabs.Screen name="newShopMore" options={{ title: 'More' }} />
      <Tabs.Screen name="newMyShop" options={{ title: 'Shop' }} />
      <Tabs.Screen name="newIncomingRequests" options={{ title: 'Requests (legacy link)' }} />
      <Tabs.Screen name="newRequestPickles" options={{ title: 'Request (legacy link)' }} />
      <Tabs.Screen name="newPurchaseBills" options={{ title: 'Bills (legacy link)' }} />
      <Tabs.Screen name="newMyOrders" options={{ title: 'Orders (legacy link)' }} />
    </Tabs>
  );
}
