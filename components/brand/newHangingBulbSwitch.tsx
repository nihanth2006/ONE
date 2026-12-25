import React, { useCallback, useEffect, useId, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "@/theme/newThemedReactNative";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { useNewThemeStore } from "@/store/newThemeStore";

/** Width of the widget; headers reserve this much room on their right edge. */
export const BULB_WIDGET_WIDTH = 36;
export const BULB_WIDGET_HEIGHT = 64;

const BULB_X = 11; // x of the wire / bulb centre
const CORD_X = 29; // x of the pull cord
const CORD_BASE = 34; // resting cord length
const MAX_PULL = 24; // furthest the cord stretches
const TRIGGER_PULL = 12; // pull this far (or tap) to flip the light
const NATIVE = Platform.OS !== "web";

const GLASS = "M7.6 19 C7.6 22 3 23.5 3 29.5 C3 35 6.5 38 11 38 C15.5 38 19 35 19 29.5 C19 23.5 14.4 22 14.4 19 Z";
const FILAMENT = "M9.4 21.5 L9.4 27 L10.7 25 L12 28 L13 25 L13 21.5";

/**
 * The PicklePro signature switch: a hanging Edison bulb on a rope with a separate pull-cord.
 * Pull the cord down (drag, mouse or touch) or tap it: the cord stretches and springs back, the bulb swings,
 * its filament lights or goes dark and the whole app changes between light and dark mode.
 * Light mode = bulb OFF (clear glass, visible filament, no light). Dark mode = bulb ON (warm golden glow).
 */
export default function NewHangingBulbSwitch() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const mode = useNewThemeStore((s) => s.mode);
  const dark = mode === "dark";

  const pull = useRef(new Animated.Value(0)).current; // cord stretch in px
  const swing = useRef(new Animated.Value(0)).current; // -1..1 swing of the bulb
  const lit = useRef(new Animated.Value(dark ? 1 : 0)).current; // 1 = bulb on (dark mode)
  const pulse = useRef(new Animated.Value(0)).current; // glow bloom when switching on
  const firstRun = useRef(true);
  const busy = useRef(false);
  const lastDy = useRef(0);
  const downAt = useRef(0);

  // Keep the bulb's lit / unlit state tied to the selected theme (also when the mode is restored from storage).
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      lit.setValue(dark ? 1 : 0);
      return;
    }
    lit.stopAnimation();
    if (dark) {
      // switching ON: a quick warm flicker, then full brightness with a short bloom
      pulse.setValue(0);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(lit, { toValue: 0.55, duration: 90, useNativeDriver: NATIVE }),
          Animated.timing(lit, { toValue: 0.25, duration: 60, useNativeDriver: NATIVE }),
          Animated.timing(lit, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }),
        ]),
        Animated.sequence([
          Animated.delay(150),
          Animated.timing(pulse, { toValue: 1, duration: 200, useNativeDriver: NATIVE }),
          Animated.timing(pulse, { toValue: 0, duration: 560, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
        ]),
      ]).start();
    } else {
      // switching OFF: the light drops away with a tiny after-glow
      Animated.sequence([
        Animated.timing(lit, { toValue: 0.3, duration: 120, useNativeDriver: NATIVE }),
        Animated.timing(lit, { toValue: 0.12, duration: 60, useNativeDriver: NATIVE }),
        Animated.timing(lit, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      ]).start();
    }
  }, [dark, lit, pulse]);

  const commit = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setTimeout(() => { busy.current = false; }, 650);
    const goingDark = useNewThemeStore.getState().mode !== "dark";
    useNewThemeStore.getState().toggle();
    pull.stopAnimation();
    Animated.sequence([
      Animated.timing(pull, { toValue: MAX_PULL, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.spring(pull, { toValue: 0, friction: 4.2, tension: 170, useNativeDriver: NATIVE }),
    ]).start();
    swing.stopAnimation();
    swing.setValue(goingDark ? -1 : 1);
    Animated.spring(swing, { toValue: 0, friction: 3.1, tension: 36, useNativeDriver: NATIVE }).start();
  }, [pull, swing]);

  const release = useCallback(() => {
    const dy = lastDy.current;
    const quickTap = Math.abs(dy) < 4 && Date.now() - downAt.current < 600;
    if (quickTap || dy >= TRIGGER_PULL) {
      commit();
    } else {
      Animated.spring(pull, { toValue: 0, friction: 6, tension: 180, useNativeDriver: NATIVE }).start();
    }
    lastDy.current = 0;
  }, [commit, pull]);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: () => {
      lastDy.current = 0;
      downAt.current = Date.now();
      pull.stopAnimation();
    },
    onUpdate: (e: any) => {
      const dy = e.translationY as number;
      lastDy.current = dy;
      // rubber-band: follows the finger, stiffens near the limit
      const v = dy <= 0 ? 0 : dy < MAX_PULL ? dy : MAX_PULL + (dy - MAX_PULL) * 0.08;
      pull.setValue(Math.min(v, MAX_PULL + 4));
    },
    onFinalize: () => release(),
  } as any);

  const swingDeg = swing.interpolate({ inputRange: [-1, 1], outputRange: ["-16deg", "16deg"] });
  const cordScale = pull.interpolate({ inputRange: [0, MAX_PULL + 4], outputRange: [1, 1 + (MAX_PULL + 4) / CORD_BASE] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  const haloOpacity = Animated.add(Animated.multiply(lit, 0.85), Animated.multiply(pulse, 0.15));

  const webKeys =
    Platform.OS === "web"
      ? ({
          tabIndex: 0,
          onKeyDown: (e: any) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault?.();
              commit();
            }
          },
        } as any)
      : null;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.root}
        testID="light-bulb-switch"
        accessible
        accessibilityRole="switch"
        role="switch"
        aria-checked={dark}
        accessibilityLabel={`Light bulb switch, bulb ${dark ? "on" : "off"}. Pull the cord to change between light mode and dark mode`}
        accessibilityState={{ checked: dark }}
        accessibilityActions={[{ name: "activate" }]}
        onAccessibilityAction={commit}
        {...webKeys}
      >
        {/* warm halo: exists only while the bulb is ON (dark mode), fully transparent in light mode */}
        <Animated.View pointerEvents="none" testID="light-bulb-halo" style={[styles.halo, { opacity: haloOpacity, transform: [{ scale: haloScale }] }]}>
          <Svg width={78} height={78} viewBox="0 0 78 78">
            <Defs>
              <RadialGradient id={`${uid}h`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#FFE9A8" stopOpacity="0.95" />
                <Stop offset="0.35" stopColor="#FFC857" stopOpacity="0.5" />
                <Stop offset="1" stopColor="#FFB020" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx="39" cy="39" r="39" fill={`url(#${uid}h)`} />
          </Svg>
        </Animated.View>

        {/* bulb on its rope: swings from the top of the wire */}
        <Animated.View style={[styles.bulb, { transformOrigin: `${BULB_X}px 0px`, transform: [{ rotate: swingDeg }] } as any]}>
          <Svg width={22} height={44} viewBox="0 0 22 44">
            <Defs>
              <LinearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.30" />
                <Stop offset="0.55" stopColor="#E4F2E8" stopOpacity="0.07" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.2" />
              </LinearGradient>
              <LinearGradient id={`${uid}m`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#3B3B3B" />
                <Stop offset="1" stopColor="#111111" />
              </LinearGradient>
            </Defs>
            {/* twisted rope */}
            <Line x1={BULB_X} y1="0" x2={BULB_X} y2="10.5" stroke="#D2B687" strokeWidth="2.4" />
            <Line x1={BULB_X} y1="0" x2={BULB_X} y2="10.5" stroke="#8D7345" strokeWidth="2.4" strokeDasharray="1 1.3" />
            {/* black socket with ridges and side key */}
            <Rect x="6" y="10" width="10" height="9.5" rx="1.6" fill={`url(#${uid}m)`} />
            <Line x1="6.4" y1="13.2" x2="15.6" y2="13.2" stroke="#4A4A4A" strokeWidth="0.7" />
            <Line x1="6.4" y1="15.6" x2="15.6" y2="15.6" stroke="#4A4A4A" strokeWidth="0.7" />
            <Rect x="15.6" y="11.8" width="2.2" height="3.4" rx="0.8" fill="#2A2A2A" />
            {/* glass, unlit */}
            <Path d={GLASS} fill={`url(#${uid}g)`} stroke="rgba(255,255,255,0.7)" strokeWidth="0.9" />
            {/* filament support wires + coil (clearly visible through the clear glass) */}
            <Line x1="9.4" y1="19.5" x2="9.4" y2="21.5" stroke="#C9B27A" strokeWidth="0.6" />
            <Line x1="13" y1="19.5" x2="13" y2="21.5" stroke="#C9B27A" strokeWidth="0.6" />
            <Path d={FILAMENT} fill="none" stroke="#D8C28A" strokeWidth="1" strokeLinejoin="round" />
            <Ellipse cx="7.4" cy="27" rx="1" ry="3.2" fill="rgba(255,255,255,0.5)" />
            <Path d="M14.6 31.5 C14.2 34 12.8 35.6 11 36" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" strokeLinecap="round" />
          </Svg>
          {/* lit layer cross-fades in on top */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: lit }]}>
            <Svg width={22} height={44} viewBox="0 0 22 44">
              <Defs>
                <RadialGradient id={`${uid}l`} cx="50%" cy="58%" r="60%">
                  <Stop offset="0" stopColor="#FFFDF0" />
                  <Stop offset="0.35" stopColor="#FFE58F" />
                  <Stop offset="0.75" stopColor="#FFC24A" />
                  <Stop offset="1" stopColor="#E8920F" />
                </RadialGradient>
              </Defs>
              <Path d={GLASS} fill={`url(#${uid}l)`} stroke="#FFD27A" strokeWidth="0.9" />
              <G>
                <Path d={FILAMENT} fill="none" stroke="#FF8A00" strokeWidth="1.5" strokeLinejoin="round" opacity="0.55" />
                <Path d={FILAMENT} fill="none" stroke="#FFF7D6" strokeWidth="0.9" strokeLinejoin="round" />
              </G>
              <Ellipse cx="7.6" cy="27" rx="1.1" ry="3" fill="rgba(255,255,255,0.7)" />
            </Svg>
          </Animated.View>
        </Animated.View>

        {/* pull cord: stretches with the pull, bead at the end */}
        <View pointerEvents="none" style={styles.cordWrap} testID="light-bulb-cord">
          <Animated.View style={[styles.cordLine, { transformOrigin: "0px 0px", transform: [{ scaleY: cordScale }] } as any]} />
          <Animated.View style={[styles.knob, { transform: [{ translateY: pull }] }]} />
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    right: 4,
    top: 0,
    width: BULB_WIDGET_WIDTH,
    height: BULB_WIDGET_HEIGHT,
    zIndex: 60,
    elevation: 12,
    cursor: "pointer",
  } as any,
  halo: { position: "absolute", left: BULB_X - 39, top: 29 - 39, width: 78, height: 78 },
  bulb: { position: "absolute", left: 0, top: 0, width: 22, height: 44 },
  cordWrap: { position: "absolute", left: CORD_X - 3, top: 0, width: 6, height: CORD_BASE + 10 },
  cordLine: { position: "absolute", left: 2.2, top: 0, width: 1.6, height: CORD_BASE, backgroundColor: "#D8C39A", borderRadius: 1 },
  knob: {
    position: "absolute",
    left: 0,
    top: CORD_BASE - 1,
    width: 6,
    height: 8,
    borderRadius: 3.2,
    backgroundColor: "#EBD9AE",
    borderWidth: 1,
    borderColor: "#B89B62",
  },
});
