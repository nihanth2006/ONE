import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { Burgundy, Fonts, Radii } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';

/**
 * The manufacturer records the shelf life of this batch and how it was determined. Nothing is defaulted:
 * until a value is recorded the batch cannot be quality-approved or pushed to customer stock.
 */
export default function NewBatchShelfLifeCard({ batchId, onSaved }: { batchId: string; onSaved?: () => void }) {
  const showToast = useAppStore((s) => s.showToast);
  const [days, setDays] = useState('');
  const [basis, setBasis] = useState('');
  const [busy, setBusy] = useState(false);
  const d = Number(days);
  const dayErr = days && (!Number.isInteger(d) || d < 1 || d > 1095) ? 'Enter whole days between 1 and 1095.' : null;
  const submit = async () => {
    if (!days || dayErr) { showToast(dayErr ?? 'Enter the shelf life in days.', 'error'); return; }
    if (basis.trim().length < 5) { showToast('State how the shelf life was determined (at least 5 characters).', 'error'); return; }
    setBusy(true);
    try {
      await newMfgBackend.batchSetShelfLife(batchId, d, basis.trim());
      showToast(`Shelf life recorded: ${d} days.`, 'success');
      setDays(''); setBasis(''); onSaved?.();
    } catch (e: any) { showToast(e?.message ?? 'Could not record the shelf life.', 'error'); }
    finally { setBusy(false); }
  };
  return (
    <View style={styles.box} testID={`shelf-life-card-${batchId}`}>
      <Text style={styles.warn}>No shelf life is recorded for this batch yet. It is needed before quality approval and before the stock can go to customers.</Text>
      <TextInput value={days} onChangeText={(v) => setDays(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" placeholder="Shelf life in days" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
      {dayErr ? <Text style={styles.warn}>{dayErr}</Text> : null}
      <TextInput value={basis} onChangeText={setBasis} placeholder="How was it determined? (stability record, lab report…)" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
      <Button title="Record shelf life" compact loading={busy} disabled={busy} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 4 },
  warn: { fontFamily: Fonts.sans, fontSize: 12, color: '#075B25' },
  input: { minHeight: 40, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 10, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
});
