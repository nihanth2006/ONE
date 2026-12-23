import { View } from '@/theme/newThemedReactNative';
import { Stack } from 'expo-router';
import NewRoleNavigationOverlay from '@/components/navigation/newRoleNavigationOverlay';
import { useProtectedRoleGuard } from '@/services/newAuthSecurityGuard';

export default function CustomerLayout() {
  useProtectedRoleGuard('customer');

  return (
    <View style={{ flex: 1 }}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
      <Stack.Screen
        name="newSplashAnimation"
        options={{
          animation: 'fade',
          gestureEnabled: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="newLocationPermission" options={{ animation: 'fade' }} />
      <Stack.Screen name="product/[id]" />
      <Stack.Screen name="taste-results" />
      <Stack.Screen name="cart" />
      <Stack.Screen name="checkout" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="newPaymentSuccess" />
      <Stack.Screen name="order-confirmation" />
      <Stack.Screen name="order/[id]" />
      <Stack.Screen name="tracking/[id]" />
      <Stack.Screen name="returns" />
      <Stack.Screen name="complaints" />
      <Stack.Screen name="support" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="wishlist" />
      <Stack.Screen name="newStockNotifications" />
      <Stack.Screen name="orders" />
      <Stack.Screen name="newCustomerAnalytics" />
      <Stack.Screen name="addresses" />
      <Stack.Screen name="taste-feedback" />
      <Stack.Screen name="avakaya-story" />
    </Stack>
    <NewRoleNavigationOverlay role="customer" />
    </View>
  );
}
