import { View } from '@/theme/newThemedReactNative';
import { useThemedColor } from '@/theme/newUseThemedColor';
import { Stack } from 'expo-router';
import NewRoleNavigationOverlay from '@/components/navigation/newRoleNavigationOverlay';
import { Colors } from '@/constants/theme';

export default function ShopOwnerLayout() {
  const stackBg = useThemedColor(Colors.cream);
  return (
    <View style={{ flex: 1 }}>
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: stackBg },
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
