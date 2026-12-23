import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from '@/theme/newThemedReactNative';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewNoTheme } from '@/theme/newNoTheme';
import NewThermalPrinter, { type ThermalPrinterStatus } from '@/components/customer/newThermalPrinter';
import { fetchReceipt, saveReceipt } from '@/services/newReceiptService';
import { shouldPlayPrintAnimation } from '@/services/newReceiptPrintRules';
import { downloadReceiptPdf, printReceipt } from '@/services/newReceiptActions';
import type { ReceiptData } from '@/services/newReceiptRules';

/** Receipts whose print animation already ran in this session: opening one again shows the finished receipt. */
const playedReceipts = new Set<string>();

const BG = '#050807';
const GREEN = '#1F9D4B';
const GREEN_SOFT = '#CDEFD6';

type Busy = 'print' | 'download' | 'save' | null;

export default function NewOrderReceiptScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orderId = typeof params.orderId === 'string' ? params.orderId.trim() : '';

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [animate, setAnimate] = useState<boolean | null>(null);
  const [runId, setRunId] = useState(0);
  const [status, setStatus] = useState<ThermalPrinterStatus>('loading');
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const alive = useRef(true);
  const scrollRef = useRef<any>(null);
  const navTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const decided = useRef(false);
  const actionsIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (navTimer.current) clearTimeout(navTimer.current);
    };
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v: boolean) => alive.current && setReduceMotion(!!v))
      .catch(() => alive.current && setReduceMotion(false));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReceipt(await fetchReceipt(orderId));
    } catch (err: any) {
      if (alive.current) setError(err?.message || 'The receipt could not be loaded.');
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  // Decide once, when both the receipt and the reduced-motion preference are known, whether to play the animation.
  useEffect(() => {
    if (!receipt || reduceMotion === null || decided.current) return;
    decided.current = true; // the printer starts only after this decision, so a seen receipt never flashes through a print
    setAnimate(shouldPlayPrintAnimation({ alreadyPlayed: playedReceipts.has(orderId), reduceMotion }));
  }, [receipt, reduceMotion, orderId]);

  const ready = status === 'done';

  const handleStatus = useCallback(
    (next: ThermalPrinterStatus) => {
      setStatus(next);
      if (next === 'done' && orderId) {
        playedReceipts.add(orderId);
        AccessibilityInfo.announceForAccessibility?.('Your receipt is ready.');
      }
    },
    [orderId]
  );

  // Buttons appear smoothly, only after the receipt has finished printing.
  useEffect(() => {
    if (!ready) {
      actionsIn.setValue(0);
      return;
    }
    Animated.timing(actionsIn, {
      toValue: 1,
      duration: reduceMotion ? 1 : 520,
      delay: reduceMotion ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    const t = setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), reduceMotion ? 60 : 520);
    return () => clearTimeout(t);
  }, [ready, reduceMotion, actionsIn]);

  const handleReplay = () => {
    if (!receipt || busy) return;
    setNotice(null);
    setAnimate(true);
    setStatus('printing');
    setRunId((n) => n + 1);
    scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };

  const handlePrint = async () => {
    if (!receipt || busy) return;
    setBusy('print');
    setNotice(null);
    try {
      await printReceipt(receipt);
    } catch (err: any) {
      if (alive.current) setNotice(err?.message || 'The receipt could not be printed.');
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const handleDownload = async () => {
    if (!receipt || busy) return;
    setBusy('download');
    setNotice(null);
    try {
      const result = await downloadReceiptPdf(receipt);
      if (alive.current && result === 'downloaded') setNotice('Receipt PDF downloaded.');
    } catch (err: any) {
      if (alive.current) setNotice(err?.message || 'The receipt could not be downloaded.');
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const openOrder = (id: string) => router.replace(`/customer/order/${id}`);

  // Saves the receipt against the existing paid order (no new order is created), then opens that order.
  const handleSave = async () => {
    if (!receipt || busy) return;
    if (receipt.saved) {
      openOrder(receipt.orderId);
      return;
    }
    setBusy('save');
    setNotice(null);
    try {
      const saved = await saveReceipt(orderId);
      if (!alive.current) return;
      setReceipt(saved);
      setNotice('Saved to My Orders.');
      navTimer.current = setTimeout(() => alive.current && openOrder(saved.orderId), 700);
    } catch (err: any) {
      if (alive.current) setNotice(err?.message || 'The receipt could not be saved.');
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const printerW = Math.min(300, width - 40);
  const topGap = Math.max(14, Math.min(44, Math.round(height * 0.05)));
  const showReplay = ready && !reduceMotion && !!receipt;

  return (
    <NewNoTheme>
      <View style={styles.root} testID="receipt-screen">
        {/* Soft green glow behind the printer. */}
        <View pointerEvents="none" style={[styles.glowOuter, { top: insets.top + topGap - 80, left: width / 2 - 260 }]} />
        <View pointerEvents="none" style={[styles.glowInner, { top: insets.top + topGap - 40, left: width / 2 - 170 }]} />

        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/customer/orders'))}
            hitSlop={10}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            testID="receipt-back-btn"
          >
            <Ionicons name="chevron-back" size={20} color="#E8F5E9" />
          </Pressable>
          {showReplay ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Replay receipt printing"
              onPress={handleReplay}
              hitSlop={10}
              style={({ pressed }) => [styles.replay, pressed && styles.pressed]}
              testID="receipt-replay-btn"
            >
              <Ionicons name="refresh" size={14} color={GREEN_SOFT} />
              <Text style={styles.replayText}>REPLAY</Text>
            </Pressable>
          ) : (
            <View style={styles.iconBtn} />
          )}
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.scroll, { paddingTop: topGap, paddingBottom: Math.max(insets.bottom, 12) + 16 }]}
          showsVerticalScrollIndicator={false}
        >
          <NewThermalPrinter
            receipt={animate === null ? null : receipt}
            printerWidth={printerW}
            animate={animate !== false}
            runId={runId}
            onStatusChange={handleStatus}
          />

          {loading || (!receipt && !error) ? (
            <View style={styles.caption} accessibilityLiveRegion="polite">
              <ActivityIndicator color="#9DFFB5" size="small" />
              <Text style={styles.captionText}>Preparing your receipt...</Text>
            </View>
          ) : null}

          {!loading && error ? (
            <View style={styles.errorBox} testID="receipt-error">
              <Text style={styles.errorTitle}>Receipt not available</Text>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={load}
                style={({ pressed }) => [styles.outlineBtn, { width: printerW }, pressed && styles.pressed]}
                testID="receipt-retry-btn"
              >
                <Text style={styles.outlineText}>TRY AGAIN</Text>
              </Pressable>
            </View>
          ) : null}

          {ready && receipt ? (
            <Animated.View
              style={[
                styles.actions,
                {
                  width: printerW,
                  opacity: actionsIn,
                  transform: [{ translateY: actionsIn.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
                },
              ]}
              testID="receipt-actions"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Print receipt"
                onPress={handlePrint}
                disabled={busy !== null}
                testID="receipt-print-btn"
                style={({ pressed }) => [styles.primary, pressed && styles.pressed, busy !== null && styles.disabled]}
              >
                {busy === 'print' ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name="print-outline" size={18} color="#FFFFFF" />}
                <Text style={styles.primaryText}>PRINT RECEIPT</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Download receipt as PDF"
                onPress={handleDownload}
                disabled={busy !== null}
                testID="receipt-download-btn"
                style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed, busy !== null && styles.disabled]}
              >
                {busy === 'download' ? <ActivityIndicator color={GREEN_SOFT} size="small" /> : <Ionicons name="download-outline" size={18} color="#F2F7F3" />}
                <Text style={styles.outlineText}>DOWNLOAD RECEIPT</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={receipt.saved ? 'Open the saved order' : 'Save receipt to my orders'}
                onPress={handleSave}
                disabled={busy !== null}
                testID="receipt-save-btn"
                style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed, busy !== null && styles.disabled]}
              >
                {busy === 'save' ? (
                  <ActivityIndicator color={GREEN_SOFT} size="small" />
                ) : (
                  <Ionicons name={receipt.saved ? 'checkmark-circle' : 'bookmark-outline'} size={18} color="#4DFF88" />
                )}
                <Text style={styles.saveText}>{receipt.saved ? 'SAVED \u00B7 VIEW ORDER' : 'SAVE TO MY ORDERS'}</Text>
              </Pressable>

              {notice ? (
                <Text style={styles.notice} accessibilityLiveRegion="polite" testID="receipt-notice">
                  {notice}
                </Text>
              ) : null}
            </Animated.View>
          ) : null}
        </ScrollView>
      </View>
    </NewNoTheme>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG, overflow: 'hidden' },
  glowOuter: { position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: 'rgba(31,157,75,0.05)' },
  glowInner: { position: 'absolute', width: 340, height: 340, borderRadius: 170, backgroundColor: 'rgba(31,157,75,0.06)' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, zIndex: 5 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  replay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(205,239,214,0.28)',
  },
  replayText: { color: GREEN_SOFT, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  scroll: { alignItems: 'center', paddingHorizontal: 20 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 30 },
  captionText: { color: '#B7C9BC', fontSize: 13, letterSpacing: 0.4 },
  errorBox: { alignItems: 'center', gap: 10, marginTop: 28 },
  errorTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  errorText: { color: '#FFC9C9', fontSize: 13, textAlign: 'center', maxWidth: 300 },
  actions: { marginTop: 18, gap: 10 },
  primary: {
    minHeight: 48,
    borderRadius: 26,
    backgroundColor: GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', letterSpacing: 1.3 },
  outlineBtn: {
    minHeight: 48,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 0,
  },
  outlineText: { color: '#F2F7F3', fontSize: 13.5, fontWeight: '800', letterSpacing: 1.3 },
  saveBtn: {
    minHeight: 48,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(77,255,136,0.55)',
    backgroundColor: 'rgba(31,157,75,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  saveText: { color: GREEN_SOFT, fontSize: 13.5, fontWeight: '800', letterSpacing: 1.3 },
  notice: { color: GREEN_SOFT, fontSize: 12.5, textAlign: 'center', marginTop: 2 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
