import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewNoTheme } from '@/theme/newNoTheme';
import { NewReceiptPaper } from '@/components/customer/newReceiptPaper';
import { fetchReceipt, saveReceipt } from '@/services/newReceiptService';
import {
  FOLD_TIMING,
  canStartPrinting,
  paperFitScale,
  printStepSchedule,
  type ReceiptData,
} from '@/services/newReceiptRules';

type Phase = 'loading' | 'printing' | 'ready' | 'saving' | 'saveError' | 'folding' | 'done' | 'unavailable';

interface Props {
  /** The paid order the receipt belongs to. */
  orderId: string;
  /** True only after the backend has verified the payment. The printer never starts without it. */
  paymentVerified: boolean;
  /** NO button, or after an unavailable receipt. The order and the payment are never touched. */
  onClose: () => void;
  /** After YES: the receipt is saved, folded and flown to Orders. */
  onOpenOrders: () => void;
  /** Called instead of printing when this receipt was already saved earlier. */
  skipIfSaved?: boolean;
}

const useNativeDriver = Platform.OS !== 'web';
const PANEL_HEIGHT = 176;
const SLOT_HEIGHT = 16;

export default function NewReceiptPrinter({ orderId, paymentVerified, onClose, onOpenOrders, skipIfSaved }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'web' ? 18 : 10);

  const [phase, setPhase] = useState<Phase>('loading');
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [paperHeight, setPaperHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [slotShown, setSlotShown] = useState(false);

  const backdrop = useRef(new Animated.Value(0)).current;
  const slotIn = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.35)).current;
  const feed = useRef(new Animated.Value(0)).current;
  const jitter = useRef(new Animated.Value(0)).current;
  const panelIn = useRef(new Animated.Value(0)).current;
  const detach = useRef(new Animated.Value(0)).current;
  const thirds = useRef(new Animated.Value(0)).current;
  const half = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const startedPrinting = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v: boolean) => alive.current && setReduceMotion(!!v))
      .catch(() => {});
  }, []);

  // Backdrop and slot appear first (payment success is already on screen behind them).
  useEffect(() => {
    Animated.timing(backdrop, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
    Animated.timing(slotIn, {
      toValue: 1,
      duration: reduceMotion ? 1 : 300,
      delay: reduceMotion ? 0 : 160,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver,
    }).start(() => alive.current && setSlotShown(true));
  }, [backdrop, slotIn, reduceMotion]);

  // Load the real receipt. Nothing is printed unless the backend returns a verified one.
  const load = useCallback(async () => {
    setPhase('loading');
    setMessage(null);
    try {
      const r = await fetchReceipt(orderId);
      if (!alive.current) return;
      if (!canStartPrinting({ paymentVerified, receipt: r })) {
        setMessage('A receipt is available only after the payment is verified.');
        setPhase('unavailable');
        return;
      }
      if (r.saved && skipIfSaved) {
        onClose();
        return;
      }
      setReceipt(r);
    } catch (err: any) {
      if (!alive.current) return;
      setMessage(err?.message || 'The receipt could not be loaded.');
      setPhase('unavailable');
    }
  }, [orderId, paymentVerified, skipIfSaved, onClose]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  // Slot glow while the printer is working.
  useEffect(() => {
    if (phase !== 'loading' && phase !== 'printing') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 0.95, duration: 420, useNativeDriver }),
        Animated.timing(glow, { toValue: 0.35, duration: 420, useNativeDriver }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [phase, glow]);

  // Layout of the printed paper.
  const slotW = Math.min(330, winW - 44);
  const paperW = slotW - 26;
  const clipTop = topInset + 12 + SLOT_HEIGHT / 2;
  const availableH = Math.max(160, winH - clipTop - PANEL_HEIGHT - 8);
  const fit = paperFitScale(paperHeight, availableH);
  const displayH = paperHeight * fit;

  const showReadyPanel = useCallback(() => {
    setPhase('ready');
    AccessibilityInfo.announceForAccessibility?.('Your receipt is ready!');
    Animated.timing(panelIn, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
  }, [panelIn]);

  // Print once the slot is shown, the receipt loaded and the paper measured.
  useEffect(() => {
    if (!slotShown || !receipt || paperHeight <= 0 || startedPrinting.current) return;
    startedPrinting.current = true;
    setPhase('printing');
    if (reduceMotion) {
      feed.setValue(1);
      showReadyPanel();
      return;
    }
    const steps = printStepSchedule(paperHeight);
    const sequence: ReturnType<typeof Animated.timing | typeof Animated.delay>[] = [];
    steps.forEach((step) => {
      sequence.push(
        Animated.timing(feed, {
          toValue: step.to,
          duration: step.duration,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        })
      );
      if (step.pause > 0) sequence.push(Animated.delay(step.pause));
    });
    // Tiny sideways wobble from the paper being pulled through the head.
    const wobble = Animated.loop(
      Animated.sequence([
        Animated.timing(jitter, { toValue: 0.7, duration: 55, useNativeDriver }),
        Animated.timing(jitter, { toValue: -0.7, duration: 55, useNativeDriver }),
      ])
    );
    wobble.start();
    Animated.sequence(sequence).start(() => {
      wobble.stop();
      Animated.timing(jitter, { toValue: 0, duration: 80, useNativeDriver }).start();
      if (alive.current) showReadyPanel();
    });
  }, [slotShown, receipt, paperHeight, reduceMotion, feed, jitter, showReadyPanel]);

  const handleNo = useCallback(() => {
    if (phase === 'saving' || phase === 'folding') return;
    Animated.timing(backdrop, { toValue: 0, duration: 200, useNativeDriver }).start(() => onClose());
  }, [phase, backdrop, onClose]);

  const runFold = useCallback(() => {
    setPhase('folding');
    if (reduceMotion) {
      tick.setValue(1);
      setTimeout(() => alive.current && (setPhase('done'), onOpenOrders()), 700);
      return;
    }
    Animated.sequence([
      Animated.timing(detach, { toValue: 1, duration: FOLD_TIMING.detach, easing: Easing.out(Easing.cubic), useNativeDriver }),
      Animated.timing(thirds, { toValue: 1, duration: FOLD_TIMING.foldThirds, easing: Easing.inOut(Easing.cubic), useNativeDriver }),
      Animated.timing(half, { toValue: 1, duration: FOLD_TIMING.foldHalf, easing: Easing.inOut(Easing.cubic), useNativeDriver }),
      Animated.timing(fly, { toValue: 1, duration: FOLD_TIMING.fly, easing: Easing.inOut(Easing.cubic), useNativeDriver }),
      Animated.spring(tick, { toValue: 1, friction: 5, tension: 140, useNativeDriver }),
      Animated.delay(FOLD_TIMING.tick - 300),
    ]).start(() => {
      if (!alive.current) return;
      setPhase('done');
      onOpenOrders();
    });
  }, [reduceMotion, detach, thirds, half, fly, tick, onOpenOrders]);

  const handleYes = useCallback(async () => {
    if (phase !== 'ready' && phase !== 'saveError') return;
    setPhase('saving');
    setMessage(null);
    try {
      const saved = await saveReceipt(orderId);
      if (!alive.current) return;
      setReceipt(saved);
      runFold();
    } catch (err: any) {
      if (!alive.current) return;
      setMessage(err?.message || 'The receipt could not be saved. Please try again.');
      setPhase('saveError');
    }
  }, [phase, orderId, runFold]);

  // Flight path: from the middle of the printed paper to the "My Orders" chip at the top right.
  const chipW = 118;
  const chipH = 36;
  const chipTop = topInset + 8;
  const chipLeft = winW - chipW - 14;
  const targetX = chipLeft + chipW / 2 - winW / 2;
  const targetY = chipTop + chipH / 2 - (clipTop + displayH / 2);

  const flyScale = useMemo(() => fly.interpolate({ inputRange: [0, 1], outputRange: [1, 0.26] }), [fly]);
  const foldTransform = useMemo(
    () => [
      { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, targetX] }) },
      {
        translateY: Animated.add(
          detach.interpolate({ inputRange: [0, 1], outputRange: [0, 14] }),
          fly.interpolate({ inputRange: [0, 1], outputRange: [0, targetY - 14] })
        ),
      },
      {
        rotate: Animated.add(
          detach.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }),
          fly.interpolate({ inputRange: [0, 1], outputRange: [0, 18] })
        ).interpolate({ inputRange: [-30, 30], outputRange: ['-30deg', '30deg'] }),
      },
      { scaleX: Animated.multiply(half.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }), flyScale) },
      { scaleY: Animated.multiply(thirds.interpolate({ inputRange: [0, 1], outputRange: [1, 0.36] }), flyScale) },
    ],
    [fly, detach, half, thirds, flyScale, targetX, targetY]
  );
  const foldOpacity = fly.interpolate({ inputRange: [0, 0.88, 1], outputRange: [1, 1, 0] });
  const creaseOpacity = thirds.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] });
  const halfCreaseOpacity = half.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] });
  const chipOpacity = fly.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] });
  const slotRetreat = detach.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] });

  const busy = phase === 'saving' || phase === 'folding' || phase === 'done';
  const printing = phase === 'loading' || phase === 'printing';
  const paperTranslate = feed.interpolate({ inputRange: [0, 1], outputRange: [-Math.max(displayH, 1) - 4, 0] });

  return (
    <NewNoTheme>
      <View style={StyleSheet.absoluteFill} pointerEvents="auto" testID="receipt-printer-overlay">
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]} />

        {/* Printed paper. It is clipped at the slot while it is being fed out. */}
        {receipt ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.foldWrap,
              {
                top: clipTop,
                width: winW,
                height: displayH > 0 ? displayH : undefined,
                opacity: foldOpacity,
                transform: foldTransform,
              },
            ]}
          >
            <View style={[styles.clip, phase === 'printing' || phase === 'loading' ? styles.clipOn : null]}>
              <Animated.View
                style={[
                  styles.paperMover,
                  {
                    width: paperW,
                    left: (winW - paperW) / 2,
                    opacity: paperHeight > 0 ? 1 : 0,
                    transform: [
                      { translateY: paperHeight > 0 ? paperTranslate : -9999 },
                      { translateX: jitter },
                      { scale: fit },
                    ],
                    transformOrigin: 'top',
                  } as any,
                ]}
                onLayout={(e: any) => {
                  const h = e?.nativeEvent?.layout?.height ?? 0;
                  if (h > 0 && Math.abs(h - paperHeight) > 0.5) setPaperHeight(h);
                }}
              >
                <View style={styles.paperShadow}>
                  <NewReceiptPaper receipt={receipt} width={paperW} />
                </View>
              </Animated.View>
            </View>

            {/* Fold creases (thirds, then half). */}
            <Animated.View pointerEvents="none" style={[styles.crease, { top: '33.3%', opacity: creaseOpacity }]} />
            <Animated.View pointerEvents="none" style={[styles.crease, { top: '66.6%', opacity: creaseOpacity }]} />
            <Animated.View
              pointerEvents="none"
              style={[styles.creaseV, { left: winW / 2, opacity: halfCreaseOpacity }]}
            />
          </Animated.View>
        ) : null}

        {/* Mini black printer slot built into the phone screen. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slotWrap,
            {
              top: topInset + 12,
              left: (winW - slotW) / 2,
              width: slotW,
              opacity: Animated.multiply(slotIn, slotRetreat),
              transform: [{ scaleX: slotIn.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
            },
          ]}
        >
          <View style={styles.slot}>
            <Animated.View style={[styles.slotGlow, { opacity: printing ? glow : 0.2 }]} />
          </View>
          <View style={styles.slotLip} />
        </Animated.View>

        {phase === 'loading' && !receipt ? (
          <View style={[styles.statusRow, { top: topInset + 12 + SLOT_HEIGHT + 22 }]} pointerEvents="none">
            <ActivityIndicator color="#E8F5E9" size="small" />
            <Text style={styles.statusText}>Preparing your receipt...</Text>
          </View>
        ) : null}

        {/* Where the folded receipt lands. */}
        <Animated.View
          pointerEvents="none"
          style={[styles.chip, { top: chipTop, left: chipLeft, width: chipW, height: chipH, opacity: chipOpacity }]}
        >
          <Ionicons name="cube-outline" size={16} color="#0B3D1D" />
          <Text style={styles.chipText}>My Orders</Text>
          <Animated.View
            style={[
              styles.tickBadge,
              { opacity: tick, transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] },
            ]}
          >
            <Ionicons name="checkmark" size={13} color="#FFFFFF" />
          </Animated.View>
        </Animated.View>
        {phase === 'folding' || phase === 'done' ? (
          <Animated.Text style={[styles.savedCaption, { top: chipTop + chipH + 8, opacity: tick }]}>
            Receipt saved to My Orders
          </Animated.Text>
        ) : null}

        {/* Confirmation. */}
        {receipt && (phase === 'ready' || phase === 'saving' || phase === 'saveError') ? (
          <Animated.View
            style={[
              styles.panel,
              {
                bottom: Math.max(insets.bottom, 12) + 8,
                opacity: panelIn,
                transform: [{ translateY: panelIn.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
              },
            ]}
          >
            <Text style={styles.panelTitle} accessibilityLiveRegion="polite">
              Your receipt is ready!
            </Text>
            {phase === 'saveError' && message ? <Text style={styles.panelError}>{message}</Text> : null}
            <View style={styles.panelButtons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yes, save receipt"
                disabled={busy}
                onPress={handleYes}
                testID="receipt-yes-btn"
                style={({ pressed }) => [styles.yesBtn, pressed && styles.pressed, busy && styles.disabled]}
              >
                {phase === 'saving' ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Ionicons name="bookmark-outline" size={17} color="#FFFFFF" />
                )}
                <Text style={styles.yesText}>
                  {phase === 'saveError' ? 'TRY AGAIN' : 'YES \u2013 Save Receipt'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="No, close"
                disabled={busy}
                onPress={handleNo}
                testID="receipt-no-btn"
                style={({ pressed }) => [styles.noBtn, pressed && styles.pressed, busy && styles.disabled]}
              >
                <Text style={styles.noText}>{'NO \u2013 Close'}</Text>
              </Pressable>
            </View>
          </Animated.View>
        ) : null}

        {phase === 'unavailable' ? (
          <View style={[styles.panel, styles.panelUnavailable, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
            <Text style={styles.panelTitle}>Receipt not available yet</Text>
            {message ? <Text style={styles.panelError}>{message}</Text> : null}
            <View style={styles.panelButtons}>
              <Pressable accessibilityRole="button" onPress={load} style={styles.yesBtn}>
                <Text style={styles.yesText}>TRY AGAIN</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={handleNo} style={styles.noBtn}>
                <Text style={styles.noText}>Close</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </NewNoTheme>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(4, 10, 6, 0.86)' },
  foldWrap: { position: 'absolute', left: 0, alignItems: 'center', justifyContent: 'flex-start' },
  clip: { width: '100%', height: '100%' },
  clipOn: { overflow: 'hidden' },
  paperMover: { position: 'absolute', top: 0 },
  paperShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  crease: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  creaseV: { position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: 'rgba(0,0,0,0.22)' },
  slotWrap: { position: 'absolute', height: SLOT_HEIGHT + 4, alignItems: 'center' },
  slot: {
    width: '100%',
    height: SLOT_HEIGHT,
    borderRadius: SLOT_HEIGHT / 2,
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: '#2E2E2E',
    overflow: 'hidden',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.8,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 12,
  },
  slotGlow: { height: 2, marginHorizontal: 14, borderRadius: 1, backgroundColor: '#9DFFB5' },
  slotLip: { width: '94%', height: 2, backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 1, marginTop: 1 },
  statusRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  statusText: { color: '#E8F5E9', fontSize: 13, letterSpacing: 0.3 },
  chip: {
    position: 'absolute',
    borderRadius: 18,
    backgroundColor: '#E8F5E9',
    borderWidth: 1.5,
    borderColor: '#2E9E55',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipText: { color: '#0B3D1D', fontWeight: '700', fontSize: 13 },
  tickBadge: {
    position: 'absolute',
    top: -9,
    right: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1F9D4B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  savedCaption: {
    position: 'absolute',
    right: 14,
    color: '#CDEFD6',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  panel: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignSelf: 'center',
    maxWidth: 440,
    padding: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(18, 28, 21, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(120, 220, 150, 0.35)',
    gap: 12,
  },
  panelUnavailable: { backgroundColor: 'rgba(28, 20, 20, 0.96)', borderColor: 'rgba(240,150,150,0.35)' },
  panelTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', textAlign: 'center', letterSpacing: 0.2 },
  panelError: { color: '#FFC9C9', fontSize: 12.5, textAlign: 'center' },
  panelButtons: { flexDirection: 'row', gap: 10 },
  yesBtn: {
    flex: 1.9,
    minHeight: 50,
    borderRadius: 26,
    backgroundColor: '#1F9D4B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  yesText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5, letterSpacing: 0.2, flexShrink: 1, textAlign: 'center' },
  noBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  noText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
