import React, { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, View, useWindowDimensions } from "@/theme/newThemedReactNative";
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandLayout } from "@/constants/newBrandDesign";
import { HeaderGradients } from "@/constants/newThemePalette";
import { useIsDark } from "@/store/newThemeStore";
import NewHangingBulbSwitch, { BULB_WIDGET_WIDTH } from "@/components/brand/newHangingBulbSwitch";

interface NewFlowingGreenHeaderProps {
  children: React.ReactNode;
  /** Compact variant for nested screens (smaller content row and wave). */
  compact?: boolean;
  /** The hanging-bulb theme switch (top-right). On by default so every role and screen has the same switch. */
  showBulb?: boolean;
}

/**
 * Dark-to-fresh green header with an organic, curved wave bottom edge that melts into the mint canvas.
 * The body and the wave use the same horizontal gradient so there is no visible seam.
 */
export default function NewFlowingGreenHeader({ children, compact = false, showBulb = true }: NewFlowingGreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const dark = useIsDark();
  const [g0, g1, g2] = HeaderGradients[dark ? "dark" : "light"];
  // Warm light from the lit bulb (dark mode) washes over the nearby header surfaces; invisible in light mode.
  const reflect = useRef(new Animated.Value(dark ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(reflect, { toValue: dark ? 1 : 0, duration: dark ? 520 : 260, useNativeDriver: Platform.OS !== "web" }).start();
  }, [dark, reflect]);
  const waveH = compact ? BrandLayout.headerWaveHeightSmall : BrandLayout.headerWaveHeight;
  const w = Math.max(width, 1);
  // Soft double-curve: dips low on the left, rises and settles on the right.
  const d = `M0 0 L${w} 0 L${w} ${waveH * 0.35} C ${w * 0.82} ${waveH * 1.05}, ${w * 0.62} ${waveH * 0.15}, ${w * 0.42} ${waveH * 0.62} C ${w * 0.24} ${waveH * 1.02}, ${w * 0.1} ${waveH * 0.9}, 0 ${waveH * 0.55} Z`;
  return (
    <View style={styles.root} testID="flowing-green-header">
      <View style={{ paddingTop: Math.max(insets.top, 8) }}>
        <View style={styles.bodyBg} pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 10">
            <Defs>
              <LinearGradient id="hb" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={g0} />
                <Stop offset="0.55" stopColor={g1} />
                <Stop offset="1" stopColor={g2} />
              </LinearGradient>
            </Defs>
            <Path d="M0 0H100V10H0Z" fill="url(#hb)" />
          </Svg>
        </View>
        <View style={[styles.content, compact && styles.contentCompact, showBulb && { paddingRight: 14 + BULB_WIDGET_WIDTH - 6 }]}>{children}</View>
        {showBulb ? (
          <View style={[styles.bulbSlot, { top: Math.max(insets.top, 8) }]} pointerEvents="box-none">
            <NewHangingBulbSwitch />
          </View>
        ) : null}
      </View>
      {showBulb ? (
        <Animated.View
          pointerEvents="none"
          testID="header-light-reflection"
          style={[styles.reflection, { top: Math.max(insets.top, 8) - 8, opacity: reflect }]}
        >
          <Svg width={240} height={150} viewBox="0 0 240 150">
            <Defs>
              <RadialGradient id="hlr" cx="182" cy="46" rx="150" ry="92" fx="182" fy="40" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFD98A" stopOpacity="0.5" />
                <Stop offset="0.4" stopColor="#FFC35A" stopOpacity="0.2" />
                <Stop offset="1" stopColor="#FFB020" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="240" height="150" fill="url(#hlr)" />
          </Svg>
        </Animated.View>
      ) : null}
      <Svg width={w} height={waveH} style={styles.wave} pointerEvents="none">
        <Defs>
          <LinearGradient id="hw" x1="0" y1="0" x2={String(w)} y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={g0} />
            <Stop offset="0.55" stopColor={g1} />
            <Stop offset="1" stopColor={g2} />
          </LinearGradient>
        </Defs>
        <Path d={d} fill="url(#hw)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 40, backgroundColor: "transparent" },
  bodyBg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  content: {
    minHeight: BrandLayout.headerContentHeight,
    paddingHorizontal: 14,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  contentCompact: { minHeight: 52 },
  wave: { marginTop: -1 },
  reflection: { position: "absolute", right: 0, width: 240, height: 150 },
  bulbSlot: { position: "absolute", right: 0, top: 0, width: BULB_WIDGET_WIDTH + 4, height: 64, zIndex: 60 },
});
