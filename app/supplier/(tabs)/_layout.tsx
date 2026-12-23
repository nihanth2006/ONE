import React from 'react';
import { Tabs } from 'expo-router';

/** Navigation is provided by the shared floating expandable navigation (see app/supplier/_layout.tsx). */
export default function SupplierTabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="deliveries" options={{ title: 'Deliveries' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
