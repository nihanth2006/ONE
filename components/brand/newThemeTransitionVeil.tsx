import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet } from "@/theme/newThemedReactNative";
import { useNewThemeStore } from "@/store/newThemeStore";
import { DarkTheme, LightTheme } from "@/constants/newThemePalette";
import { NewNoTheme } from "@/theme/newNoTheme";

/**
 * Full-screen, touch-transparent veil that makes the theme change feel like a light being switched.
 * The new theme is applied instantly underneath; the veil starts in the previous theme's page colour and dissolves,
 * so the screen fades from the old light to the new one instead of cutting.
 */
export default function NewThemeTransitionVeil() {
  const switchId = useNewThemeStore((s) => s.switchId);
  const mode = useNewThemeStore((s) => s.mode);
  const opacity = useRef(new Animated.Value(0)).current;
  const seen = useRef(switchId);
  const fromColor = useRef<string>(LightTheme.page);

  useEffect(() => {
    if (switchId === seen.current) return;
    seen.current = switchId;
    fromColor.current = mode === "dark" ? LightTheme.page : DarkTheme.page; // the mode we just left
    opacity.stopAnimation();
    opacity.setValue(mode === "dark" ? 0.8 : 0.7);
    Animated.timing(opacity, {
      toValue: 0,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [switchId, mode, opacity]);

  // The veil paints the exact page token of the theme just left, so it must not be re-mapped by the theme layer.
  return (
    <NewNoTheme>
      <Animated.View
        pointerEvents="none"
        testID="theme-transition-veil"
        style={[styles.veil, { opacity, backgroundColor: fromColor.current }]}
      />
    </NewNoTheme>
  );
}

const styles = StyleSheet.create({
  veil: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999, elevation: 99999 },
});
