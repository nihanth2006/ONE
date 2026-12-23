import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { NewNoTheme } from '@/theme/newNoTheme';
import { NewReceiptPaper, RECEIPT_PAPER_COLOR } from '@/components/customer/newReceiptPaper';
import { thermalFeedSchedule } from '@/services/newReceiptPrintRules';
import type { ReceiptData } from '@/services/newReceiptRules';

export type ThermalPrinterStatus = 'loading' | 'printing' | 'done';

interface Props {
  /** The real receipt. Until it is available the printer sits idle with an amber light. */
  receipt: ReceiptData | null;
  printerWidth: number;
  /** true: print the receipt line by line. false: show the finished receipt straight away. */
  animate: boolean;
  /** Changing this value prints the receipt again (intentional replay). */
  runId: number;
  onStatusChange: (status: ThermalPrinterStatus) => void;
}

const BODY_H = 58;
/** Blank paper that leads the printed text by roughly one line, like paper pushed out ahead of the head. */
const LEAD = 20;
const JS = { useNativeDriver: false } as const;

/**
 * Small black thermal printer with a lit paper slot. The paper starts as a thin blank edge at the slot, grows
 * downward one printed line at a time, and the ink (the actual receipt) appears just behind the edge. The printer
 * itself never moves. Everything shown on the paper is the real NewReceiptPaper built from the Supabase receipt.
 */
export default function NewThermalPrinter({ receipt, printerWidth, animate, runId, onStatusChange }: Props) {
  const paperW = printerWidth - 24;
  const [naturalH, setNaturalH] = useState(0);
  const [status, setStatus] = useState<ThermalPrinterStatus>('loading');

  const ink = useRef(new Animated.Value(0)).current;
  const edge = useRef(new Animated.Value(0)).current;
  const quiver = useRef(new Animated.Value(0)).current;
  const settle = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0.4)).current;
  const onStatus = useRef(onStatusChange);
  onStatus.current = onStatusChange;

  const update = (next: ThermalPrinterStatus) => {
    setStatus(next);
    onStatus.current(next);
  };

  // Light and slot glow while the printer is working.
  useEffect(() => {
    if (status === 'done') {
      blink.setValue(1);
      glow.setValue(0.28);
      return;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(blink, { toValue: 0.25, duration: status === 'loading' ? 520 : 240, ...JS }),
          Animated.timing(blink, { toValue: 1, duration: status === 'loading' ? 520 : 240, ...JS }),
        ]),
        Animated.sequence([
          Animated.timing(glow, { toValue: status === 'loading' ? 0.55 : 0.95, duration: 420, ...JS }),
          Animated.timing(glow, { toValue: 0.4, duration: 420, ...JS }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, blink, glow]);

  // Print (or show) the receipt once it is loaded and its height is measured.
  useEffect(() => {
    if (!receipt) {
      setStatus('loading');
      onStatus.current('loading');
      return;
    }
    if (naturalH <= 0) return;

    if (!animate) {
      ink.setValue(naturalH);
      edge.setValue(1);
      sheen.setValue(1);
      settle.setValue(0);
      update('done');
      return;
    }

    ink.setValue(0);
    edge.setValue(0);
    sheen.setValue(0);
    settle.setValue(0);
    update('printing');

    const sequence: ReturnType<typeof Animated.timing | typeof Animated.delay>[] = [
      // A thin white edge slides out of the slot first.
      Animated.timing(edge, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), ...JS }),
      Animated.delay(220),
    ];
    thermalFeedSchedule(naturalH).forEach((step) => {
      sequence.push(Animated.timing(ink, { toValue: step.to, duration: step.duration, easing: Easing.out(Easing.quad), ...JS }));
      if (step.pause > 0) sequence.push(Animated.delay(step.pause));
    });

    // Barely visible sideways tremble of the paper while the head works.
    const tremble = Animated.loop(
      Animated.sequence([
        Animated.timing(quiver, { toValue: 0.5, duration: 60, ...JS }),
        Animated.timing(quiver, { toValue: -0.5, duration: 60, ...JS }),
      ])
    );
    tremble.start();

    const run = Animated.sequence(sequence);
    run.start(({ finished }) => {
      tremble.stop();
      Animated.timing(quiver, { toValue: 0, duration: 90, ...JS }).start();
      if (!finished) return;
      // Finishing touch: the sheet settles with a tiny bounce and a soft sheen passes over it.
      Animated.parallel([
        Animated.sequence([
          Animated.timing(settle, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), ...JS }),
          Animated.spring(settle, { toValue: 0, friction: 5, tension: 160, ...JS }),
        ]),
        Animated.timing(sheen, { toValue: 1, duration: 900, delay: 80, easing: Easing.inOut(Easing.cubic), ...JS }),
      ]).start();
      update('done');
    });
    return () => {
      run.stop();
      tremble.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt?.orderId, naturalH, animate, runId]);

  const full = Math.max(naturalH, 1);
  const windowH = useMemo(
    () =>
      Animated.add(ink, Animated.multiply(edge, LEAD)).interpolate({
        inputRange: [0, full],
        outputRange: [0, full],
        extrapolate: 'clamp',
      }),
    [ink, edge, full]
  );
  const sheenX = sheen.interpolate({ inputRange: [0, 1], outputRange: [-90, paperW + 60] });
  const sheenOpacity = sheen.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 0.34, 0.34, 0] });
  const settleScale = settle.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] });

  const ledColor = status === 'loading' ? '#FFB347' : '#4DFF88';

  return (
    <NewNoTheme>
      <View style={{ width: printerWidth, alignItems: 'center' }} testID="receipt-thermal-printer">
        {/* Printer body: stays put. */}
        <View style={[styles.body, { width: printerWidth }]}>
          <View style={styles.sheen} />
          <View style={styles.feedButton} />
          <Text style={styles.engrave} numberOfLines={1}>
            MA INTI PACHALLU
          </Text>
          <Animated.View style={[styles.led, { backgroundColor: ledColor, opacity: blink, shadowColor: ledColor }]} />
          <View style={styles.slotWell}>
            <Animated.View style={[styles.slotGlow, { opacity: glow }]} />
          </View>
        </View>

        {/* Paper: tucked under the printer's lower lip so it comes out of the slot. */}
        <Animated.View style={{ marginTop: -8, transform: [{ translateX: quiver }, { scale: settleScale }], zIndex: 1 }}>
          <Animated.View
            style={[styles.paperShadow, { width: paperW, height: naturalH > 0 && receipt ? windowH : 0 }]}
            pointerEvents="none"
          >
            <View style={styles.paperClip}>
              {/* Ink: the receipt, revealed top to bottom as it is printed. */}
              <Animated.View style={[styles.inkClip, { width: paperW, height: ink }]}>
                {receipt ? (
                  <View
                    style={{ position: 'absolute', top: 0, left: 0, width: paperW }}
                    onLayout={(e: any) => {
                      const h = e?.nativeEvent?.layout?.height ?? 0;
                      if (h > 0 && Math.abs(h - naturalH) > 0.5) setNaturalH(h);
                    }}
                  >
                    <NewReceiptPaper receipt={receipt} width={paperW} />
                  </View>
                ) : null}
              </Animated.View>
              {/* Blank paper that leads the text. */}
              <Animated.View style={[styles.blankLead, { width: paperW, top: ink }]} />
              {/* Finishing sheen. */}
              <Animated.View
                pointerEvents="none"
                style={[styles.sheenBand, { opacity: sheenOpacity, transform: [{ translateX: sheenX }, { skewX: '-18deg' }] }]}
              />
            </View>
          </Animated.View>
        </Animated.View>
      </View>
    </NewNoTheme>
  );
}

const styles = StyleSheet.create({
  body: {
    height: BODY_H,
    borderRadius: 16,
    backgroundColor: '#0A0A0B',
    borderWidth: 1,
    borderColor: '#2B2B2F',
    zIndex: 3,
    elevation: 14,
    shadowColor: '#000',
    shadowOpacity: 0.9,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  sheen: { position: 'absolute', top: 0, left: 16, right: 16, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  feedButton: { position: 'absolute', left: 18, top: 13, width: 16, height: 6, borderRadius: 3, backgroundColor: '#1D1D20' },
  engrave: {
    position: 'absolute',
    left: 42,
    top: 11,
    color: '#4C4C52',
    fontSize: 8,
    letterSpacing: 2.2,
    fontWeight: '700',
  },
  led: {
    position: 'absolute',
    right: 20,
    top: 13,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    shadowOpacity: 0.95,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  slotWell: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: '#27272B',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  slotGlow: { height: 2, marginHorizontal: 10, borderRadius: 1, backgroundColor: '#9DFFB5' },
  paperShadow: {
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  paperClip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  inkClip: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  blankLead: { position: 'absolute', left: 0, height: LEAD, backgroundColor: RECEIPT_PAPER_COLOR },
  sheenBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 56,
    backgroundColor: '#FFFFFF',
  },
});
