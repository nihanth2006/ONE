import { View } from '@/theme/newThemedReactNative';
import { useThemedColor } from '@/theme/newUseThemedColor';
import { Stack } from 'expo-router';
import NewRoleNavigationOverlay from '@/components/navigation/newRoleNavigationOverlay';
import { Colors } from '@/constants/theme';
import { useProtectedRoleGuard } from '@/services/newAuthSecurityGuard';

export default function ShopOwnerLayout() {
  // Only accounts holding the shop_owner role (or an administrator) may open this section; everyone else is redirected by the guard.
  useProtectedRoleGuard('shop_owner');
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
      <Stack.Screen name="newShopPickleDetails" />
      <Stack.Screen name="newShopRequestDetails" />
      <Stack.Screen name="newShopReceiveStock" />
      <Stack.Screen name="newShopDeliveryHistory" />
      <Stack.Screen name="newShopNotifications" />
      <Stack.Screen name="newShopSettings" />
      <Stack.Screen name="newShopHelp" />
    </Stack>
    <NewRoleNavigationOverlay role="shop_owner" />
    </View>
  );
}
