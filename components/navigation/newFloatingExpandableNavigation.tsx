import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "@/theme/newThemedReactNative";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandColors, BrandGradients, BrandLayout, BrandShadows } from "@/constants/newBrandDesign";

export interface NewFloatingNavItem {
  key: string;
  /** Used for accessibility only; the pill shows icons without text labels. */
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  badgeCount?: number;
  onPress: () => void;
}

interface Props {
  items: NewFloatingNavItem[];
  /** Hide completely (for example on checkout or while a chat composer is shown). */
  hidden?: boolean;
  /** Changing this value collapses the pill (pass the current pathname). */
  collapseSignal?: string;
  /** Extra bottom offset for screens that pin their own action bar. */
  lift?: number;
}

const GAP = 10;

/**
 * Collapsed by default: only the circular green PLUS button is visible. Pressing it expands an icon-only
 * white pill out of the button (300 ms) and rotates the PLUS into an X; pressing X (or selecting an item)
 * collapses it again.
 */
export default function NewFloatingExpandableNavigation({ items, hidden = false, collapseSignal, lift = 0 }: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [pillMounted, setPillMounted] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  const n = Math.max(items.length, 1);
  const available = winW - BrandLayout.navRightGap - BrandLayout.navButtonSize - GAP - 12;
  const itemSize = Math.max(34, Math.min(46, Math.floor((available - 16) / n)));
  const pillWidth = n * itemSize + 16;

  const animateTo = useCallback(
    (to: 0 | 1, done?: () => void) => {
      Animated.timing(progress, {
        toValue: to,
        duration: BrandLayout.navAnimationMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => finished && done?.());
    },
    [progress]
  );

  const expand = useCallback(() => {
    setPillMounted(true);
    setExpanded(true);
    animateTo(1);
  }, [animateTo]);

  const collapse = useCallback(() => {
    setExpanded(false);
    animateTo(0, () => setPillMounted(false));
  }, [animateTo]);

  // Collapse automatically whenever the route changes.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (expanded) collapse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapseSignal]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const s = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardOpen(true));
    const h = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  const widthAnim = progress.interpolate({ inputRange: [0, 1], outputRange: [0, pillWidth] });
  const opacityAnim = progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.5, 1] });
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] });

  const body = useMemo(
    () =>
      items.map((it) => (
        <Pressable
          key={it.key}
          onPress={() => {
            collapse();
            it.onPress();
          }}
          style={({ pressed }) => [
            styles.item,
            { width: itemSize, height: BrandLayout.navPillHeight - 16 },
            it.active && styles.itemActive,
            pressed && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={it.label}
          accessibilityState={{ selected: it.active }}
          testID={`floating-nav-item-${it.key}`}
        >
          <Ionicons
            name={it.active ? it.activeIcon : it.icon}
            size={BrandLayout.navIconSize}
            color={it.active ? BrandColors.brandGreen : BrandColors.darkText}
          />
          {typeof it.badgeCount === "number" && it.badgeCount > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{it.badgeCount > 9 ? "9+" : it.badgeCount}</Text>
            </View>
          ) : null}
        </Pressable>
      )),
    [items, itemSize, collapse]
  );

  if (hidden || keyboardOpen) return null;

  return (
    <View
      style={[styles.root, { bottom: Math.max(insets.bottom, 0) + BrandLayout.navBottomGap + lift, right: BrandLayout.navRightGap }]}
      pointerEvents="box-none"
      testID="floating-nav-root"
    >
      {pillMounted ? (
        <Animated.View
          style={[styles.pillOuter, { width: widthAnim, opacity: opacityAnim }]}
          testID="floating-nav-pill"
          pointerEvents={expanded ? "auto" : "none"}
        >
          <View style={[styles.pill, { width: pillWidth }]}>{body}</View>
        </Animated.View>
      ) : null}
      <Pressable
        onPress={expanded ? collapse : expand}
        accessibilityRole="button"
        accessibilityLabel={expanded ? "Close navigation" : "Open navigation"}
        accessibilityState={{ expanded }}
        testID="floating-nav-toggle"
        style={({ pressed }) => [styles.plusWrap, pressed && { transform: [{ scale: 0.95 }] }]}
      >
        <LinearGradient colors={BrandGradients.primaryButton} style={styles.plus} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Animated.View style={{ transform: [{ rotate }] }}>
            <Ionicons name="add" size={32} color="#FFFFFF" />
          </Animated.View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    zIndex: 100,
    elevation: 20,
  },
  pillOuter: {
    height: BrandLayout.navPillHeight,
    marginRight: GAP,
    overflow: "hidden",
    borderRadius: BrandLayout.navPillHeight / 2,
    backgroundColor: BrandColors.white,
    alignItems: "flex-end",
    ...BrandShadows.floating,
    borderWidth: 1,
    borderColor: BrandColors.greenHairline,
  },
  pill: {
    height: BrandLayout.navPillHeight - 2,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  item: {
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  itemActive: { backgroundColor: BrandColors.lightGreen },
  badge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: BrandColors.brandGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "700" },
  plusWrap: { width: BrandLayout.navButtonSize, height: BrandLayout.navButtonSize },
  plus: {
    width: BrandLayout.navButtonSize,
    height: BrandLayout.navButtonSize,
    borderRadius: BrandLayout.navButtonSize / 2,
    alignItems: "center",
    justifyContent: "center",
    ...BrandShadows.floating,
  },
});
