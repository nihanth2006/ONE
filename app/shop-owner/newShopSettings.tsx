import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Hero, MfgPage, Row } from '@/components/manufacturer/newMfgUi';
import { useAppStore } from '@/store/useAppStore';

/** Settings: account basics. Appearance (light/dark) is switched with the bulb in the header, the same as every other role. */
export default function ShopSettingsScreen() {
  const router = useRouter();
  const user = useAppStore((s) => s.customerUser);
  const signOut = useAppStore((s) => s.signOut);
  return (
    <MfgPage title="Settings" testID="shop-settings-screen">
      <Hero kicker="SHOP OWNER" title="Settings" />
      <Card>
        <Row label="Signed in as" value={user?.email ?? '—'} />
        <Row label="Role" value="Shop Owner" />
        <Text style={st.muted}>Switch light and dark mode with the hanging bulb at the top of the screen.</Text>
      </Card>
      <Button title="Edit shop profile" variant="secondary" onPress={() => router.push('/shop-owner/newMyShop' as any)} />
      <Button title="Logout" variant="danger" onPress={() => { signOut(); router.replace('/auth/login' as any); }} />
    </MfgPage>
  );
}
const st = StyleSheet.create({ muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 } });
