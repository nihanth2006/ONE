import React from "react";
import { StyleSheet, View } from "@/theme/newThemedReactNative";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NewHangingBulbSwitch, { BULB_WIDGET_HEIGHT, BULB_WIDGET_WIDTH } from "@/components/brand/newHangingBulbSwitch";

/** Sign-in, registration and onboarding screens have no app header: hang the same bulb in the same top-right spot. */
const PRE_LOGIN = /^\/(auth|onboarding|reset-password)(\/|$)/;
const EXCLUDED = /^\/onboarding\/splash$/;

export default function NewPreLoginBulbOverlay() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  if (!PRE_LOGIN.test(pathname) || EXCLUDED.test(pathname)) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.slot, { top: Math.max(insets.top, 8) }]}
      testID="prelogin-bulb-slot"
    >
      <NewHangingBulbSwitch />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: "absolute", right: 0, width: BULB_WIDGET_WIDTH + 4, height: BULB_WIDGET_HEIGHT, zIndex: 80, elevation: 20 },
});
