import { View } from 'react-native';
import { Stack } from 'expo-router';
import NewRoleNavigationOverlay from '@/components/navigation/newRoleNavigationOverlay';
import { Colors } from '@/constants/theme';

export default function ShopOwnerLayout() {
  return (
    <View style={{ flex: 1 }}>
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.cream },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="newMyShop" />
      <Stack.Screen name="newIncomingRequests" />
      <Stack.Screen name="newRequestPickles" />
      <Stack.Screen name="newPurchaseBills" />
      <Stack.Screen name="newMyOrders" />
    </Stack>
    <NewRoleNavigationOverlay role="shop_owner" />
    </View>
  );
}
