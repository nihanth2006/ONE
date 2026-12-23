import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from '@/theme/newThemedReactNative';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts } from '@/constants/theme';
import { NewCustomerThemeCanvas } from '@/components/common/newCustomerThemeCanvas';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { NewReceiptPaper } from '@/components/customer/newReceiptPaper';
import { fetchReceipt, saveReceipt } from '@/services/newReceiptService';
import { receiptFileName, receiptToPlainText, type ReceiptData } from '@/services/newReceiptRules';

/** Downloads the receipt as a text file on the web, or opens the share sheet (save to Files, send) on a phone. */
async function downloadReceipt(receipt: ReceiptData): Promise<void> {
  const text = receiptToPlainText(receipt);
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = receiptFileName(receipt);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return;
  }
  await Share.share({ title: `Receipt ${receipt.orderNumber}`, message: text });
}

export default function NewOrderReceiptScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orderId = typeof params.orderId === 'string' ? params.orderId.trim() : '';

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'download' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReceipt(await fetchReceipt(orderId));
    } catch (err: any) {
      setError(err?.message || 'The receipt could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = async () => {
    if (!receipt || busy) return;
    setBusy('download');
    setNotice(null);
    try {
      await downloadReceipt(receipt);
    } catch (err: any) {
      setNotice(err?.message || 'The receipt could not be downloaded.');
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!receipt || busy || receipt.saved) return;
    setBusy('save');
    setNotice(null);
    try {
      setReceipt(await saveReceipt(orderId));
      setNotice('Receipt saved to My Orders.');
    } catch (err: any) {
      setNotice(err?.message || 'The receipt could not be saved.');
    } finally {
      setBusy(null);
    }
  };

  const paperWidth = Math.min(340, width - 40);

  return (
    <NewCustomerThemeCanvas variant="orders" style={styles.root}>
      <TopBar title="Receipt" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={Burgundy.goldLight} size="large" />
            <Text style={styles.centerText}>Loading your receipt...</Text>
          </View>
        ) : error || !receipt ? (
          <EmptyState
            icon="receipt-outline"
            title="Receipt not available"
            description={error || 'The receipt could not be loaded.'}
            actionLabel="Try Again"
            onAction={load}
          />
        ) : (
          <>
            <NewReceiptPaper receipt={receipt} width={paperWidth} />

            <View style={[styles.actions, { width: paperWidth }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Download receipt"
                onPress={handleDownload}
                disabled={busy !== null}
                testID="receipt-download-btn"
                style={({ pressed }) => [styles.primary, pressed && styles.pressed, busy && styles.disabled]}
              >
                {busy === 'download' ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                )}
                <Text style={styles.primaryText}>Download receipt</Text>
              </Pressable>

              {receipt.saved ? (
                <View style={styles.savedRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#2FBF6B" />
                  <Text style={styles.savedText}>Saved to My Orders</Text>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save receipt to my orders"
                  onPress={handleSave}
                  disabled={busy !== null}
                  testID="receipt-save-btn"
                  style={({ pressed }) => [styles.secondary, pressed && styles.pressed, busy && styles.disabled]}
                >
                  {busy === 'save' ? (
                    <ActivityIndicator color={Burgundy.cream} size="small" />
                  ) : (
                    <Ionicons name="bookmark-outline" size={18} color={Burgundy.cream} />
                  )}
                  <Text style={styles.secondaryText}>Save to My Orders</Text>
                </Pressable>
              )}

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/customer/order/${receipt.orderId}`)}
                style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
              >
                <Text style={styles.linkText}>View order details</Text>
              </Pressable>
              {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            </View>
          </>
        )}
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 60 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 60 },
  centerText: { color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 13 },
  actions: { marginTop: 22, gap: 12 },
  primary: {
    minHeight: 50,
    borderRadius: 26,
    backgroundColor: '#1F9D4B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { color: '#FFFFFF', fontFamily: Fonts.sansBold, fontSize: 15 },
  secondary: {
    minHeight: 48,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: Burgundy.cream,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryText: { color: Burgundy.cream, fontFamily: Fonts.sansBold, fontSize: 14 },
  savedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 },
  savedText: { color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 13 },
  linkBtn: { alignItems: 'center', paddingVertical: 8 },
  linkText: { color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 13, textDecorationLine: 'underline' },
  notice: { color: Burgundy.cream, fontFamily: Fonts.sans, fontSize: 12.5, textAlign: 'center' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
