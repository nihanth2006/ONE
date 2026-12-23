import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Colors } from '@/constants/theme';
import { NewNoTheme } from '@/theme/newNoTheme';
import { useThemedColor } from '@/theme/newUseThemedColor';
import { getBrandLogoSource, BrandAssets } from '@/constants/newBrandAssets';
import { resolveAuthenticatedHomeRoute } from '@/services/newAuthSessionHelper';
import { createSingleFireNavigator } from '@/services/newSplashTimeline';
import {
  EMERALD_ELLIPSE_CENTER,
  EMERALD_IMAGE_SIZE,
  INTRO_DURATION_MS,
  INTRO_LAYERS,
  coverPoint,
  introSparkles,
  keyframeInputs,
  keyframeOutputs,
  type Keyframes,
} from '@/services/newBrandIntroTimeline';
import { useAppStore } from '@/store/useAppStore';

// The five artwork frames supplied for the intro. They are shown as they are: the mascot and logo are never redrawn.
const ART = {
  kitchen: require('@/assets/newbrand/intro/newIntroKitchenLidOn.webp'),
  reveal: require('@/assets/newbrand/intro/newIntroPotReveal.webp'),
  thumbsUp: require('@/assets/newbrand/intro/newIntroThumbsUp.webp'),
  emerald: require('@/assets/newbrand/intro/newIntroEmeraldGold.webp'),
  poster: require('@/assets/newbrand/intro/newIntroBrandPoster.webp'),
};
const ART_COUNT = Object.keys(ART).length;
const GOLD = '#FFD76A';
const GOLD_FLASH = '#FFE9A8';
const FALLBACK_START_MS = 1600; // never wait longer than this for artwork before starting the clock

const HOLD_ONE: Keyframes = [[0, 1], [INTRO_DURATION_MS, 1]];
const HOLD_ZERO: Keyframes = [[0, 0], [INTRO_DURATION_MS, 0]];

/** One full-frame layer whose opacity / scale / vertical offset are sampled from keyframes on the shared intro clock (ms). */
function Layer({ t, opacity, scale, translateY, children }: { t: { value: number }; opacity: Keyframes; scale?: Keyframes; translateY?: Keyframes; children: React.ReactNode }) {
  const oi = useMemo(() => keyframeInputs(opacity), [opacity]);
  const oo = useMemo(() => keyframeOutputs(opacity), [opacity]);
  const si = useMemo(() => keyframeInputs(scale ?? HOLD_ONE), [scale]);
  const so = useMemo(() => keyframeOutputs(scale ?? HOLD_ONE), [scale]);
  const yi = useMemo(() => keyframeInputs(translateY ?? HOLD_ZERO), [translateY]);
  const yo = useMemo(() => keyframeOutputs(translateY ?? HOLD_ZERO), [translateY]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, oi, oo, Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(t.value, yi, yo, Extrapolation.CLAMP) },
      { scale: interpolate(t.value, si, so, Extrapolation.CLAMP) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}

function Art({ source, onLoad }: { source: number; onLoad: () => void }) {
  return <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={onLoad} onError={onLoad} cachePolicy="memory-disk" accessible={false} />;
}

function Sparkle({ t, x, y, size, delay, life }: { t: { value: number }; x: number; y: number; size: number; delay: number; life: number }) {
  const style = useAnimatedStyle(() => {
    const p = interpolate(t.value, [delay, delay + life * 0.35, delay + life], [0, 1, 0], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ scale: 0.4 + p * 0.9 }, { rotate: `${p * 90}deg` }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.sparkle, { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 3 }, style]} />
  );
}

/**
 * Launch intro: plays automatically on app start for exactly 5 seconds, then goes straight to the login screen
 * (or back to the signed-in dashboard if a session was restored). One clock drives every layer.
 */
export default function NewBrandIntroScreen() {
  const router = useRouter();
  const handOverColor = useThemedColor(Colors.cream);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const t = useSharedValue(0);
  const loaded = useRef(0);
  const started = useRef(false);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const navigatorRef = useRef(
    createSingleFireNavigator((targetRoute) => {
      const s = useAppStore.getState();
      const restored = resolveAuthenticatedHomeRoute({
        isAuthenticated: s.isAuthenticated,
        hasUser: Boolean(s.customerUser),
        role: s.role,
        authorizedRoles: s.authorizedRoles,
        manufacturerApprovalStatus: s.manufacturerProfile?.status ?? null,
      });
      router.replace((restored ?? targetRoute) as any);
    })
  );
  const finish = useCallback(() => {
    navigatorRef.current.trigger();
  }, []);

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    t.value = 0;
    t.value = withTiming(INTRO_DURATION_MS, { duration: INTRO_DURATION_MS, easing: Easing.linear }, (done) => {
      if (done) runOnJS(finish)();
    });
    // Safety net (for example a hidden web tab that pauses animation frames): leave on time regardless.
    doneTimer.current = setTimeout(finish, INTRO_DURATION_MS + 300);
  }, [finish, t]);

  const onArtLoaded = useCallback(() => {
    loaded.current += 1;
    if (loaded.current >= ART_COUNT) start();
  }, [start]);

  useEffect(() => {
    fallbackTimer.current = setTimeout(start, FALLBACK_START_MS);
    return () => {
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      if (doneTimer.current) clearTimeout(doneTimer.current);
    };
  }, [start]);

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  // Logo sits inside the golden ellipse of the emerald picture, using the native 2000x667 ratio (never stretched).
  const logoLayout = useMemo(() => {
    if (!size.w || !size.h) return null;
    const c = coverPoint(size, EMERALD_IMAGE_SIZE, EMERALD_ELLIPSE_CENTER.fx, EMERALD_ELLIPSE_CENTER.fy);
    const width = Math.min(size.w * 0.9, c.scale * EMERALD_IMAGE_SIZE.w * 0.94);
    const height = (width * BrandAssets.logoSize.height) / BrandAssets.logoSize.width;
    return { left: c.x - width / 2, top: c.y - height / 2, width, height };
  }, [size]);

  const sparkles = useMemo(() => {
    if (!size.w || !size.h) return [];
    return introSparkles().map((s) => {
      const p = coverPoint(size, EMERALD_IMAGE_SIZE, s.fx, s.fy);
      return { ...s, x: p.x, y: p.y };
    });
  }, [size]);


  return (
    <NewNoTheme>
      <View style={styles.root} onLayout={onLayout} testID="brand-intro" accessibilityLabel="Ma Inti Pachallu intro">
        <Layer t={t} {...INTRO_LAYERS.kitchen}><Art source={ART.kitchen} onLoad={onArtLoaded} /></Layer>
        <Layer t={t} {...INTRO_LAYERS.reveal}><Art source={ART.reveal} onLoad={onArtLoaded} /></Layer>
        <Layer t={t} {...INTRO_LAYERS.thumbsUp}><Art source={ART.thumbsUp} onLoad={onArtLoaded} /></Layer>
        <Layer t={t} {...INTRO_LAYERS.emerald}><Art source={ART.emerald} onLoad={onArtLoaded} /></Layer>
        {logoLayout ? (
          <Layer t={t} {...INTRO_LAYERS.logo}>
            <Image source={getBrandLogoSource() as any} style={{ position: 'absolute', ...logoLayout }} contentFit="contain" accessibilityLabel="Ma Inti Pachallu logo" />
          </Layer>
        ) : null}
        <Layer t={t} {...INTRO_LAYERS.poster}><Art source={ART.poster} onLoad={onArtLoaded} /></Layer>
        {sparkles.map((s, i) => <Sparkle key={i} t={t} x={s.x} y={s.y} size={s.size} delay={s.delay} life={s.life} />)}
        <Layer t={t} opacity={INTRO_LAYERS.goldFlash.opacity}><View style={[StyleSheet.absoluteFill, { backgroundColor: GOLD_FLASH }]} /></Layer>
        <Layer t={t} opacity={INTRO_LAYERS.handOver.opacity}><View style={[StyleSheet.absoluteFill, { backgroundColor: handOverColor }]} /></Layer>
      </View>
    </NewNoTheme>
  );
}

const styles = StyleSheet.create({
  // Deep emerald behind everything: if a picture is a moment late, the frame is never black.
  root: { flex: 1, backgroundColor: '#0B4A22', overflow: 'hidden' },
  sparkle: { position: 'absolute', backgroundColor: GOLD, shadowColor: GOLD, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
});
