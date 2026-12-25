import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { loadPreservation, type NewPreservationRecord } from '@/services/newPreservationRecordService';

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) && !Number.isNaN(new Date(s.trim()).getTime());
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Simple preservation record for one batch: start date, expected completion, actual completion date and one manual confirmation.
 * No temperature, duration or other technical parameters are asked. The batch ID stays connected through the batch banner above this panel.
 */
export default function NewBatchMaturationPanel({ batchId, onChanged }: { batchId: string; onChanged?: () => void }) {
  const showToast = useAppStore((s) => s.showToast);
  const [record, setRecord] = useState<NewPreservationRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [start, setStart] = useState('');
  const [expected, setExpected] = useState('');
  const [completed, setCompleted] = useState(today());
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await loadPreservation(batchId);
    setLoadError(r.error ?? null); setRecord(r.record);
    if (r.record) {
      setStart((cur) => cur || r.record!.preservationStartDate);
      setExpected((cur) => cur || ((r.record as any)?.expectedCompletionDate ?? ''));
    }
  }, [batchId]);
  useEffect(() => { void load(); }, [load]);

  const validate = (): string | null => {
    if (!isDate(start)) return 'Enter the preservation start date as YYYY-MM-DD.';
    if (expected.trim() && !isDate(expected)) return 'Enter the expected completion date as YYYY-MM-DD, or leave it empty.';
    if (expected.trim() && expected.trim() < start.trim()) return 'The expected completion cannot be before the start date.';
    return null;
  };

  const saveDates = async () => {
    const err = validate(); setFormError(err); if (err) return;
    setBusy(true);
    try { await newMfgBackend.preservationSaveDates(batchId, start.trim(), expected.trim() || null); showToast('Preservation dates saved.', 'success'); await load(); }
    catch (e: any) { setFormError(e?.message ?? 'Could not save the dates.'); } finally { setBusy(false); }
  };

  const confirmDone = async () => {
    const err = validate() ?? (!isDate(completed) ? 'Enter the actual completion date as YYYY-MM-DD.' : completed.trim() < start.trim() ? 'The completion date cannot be before the start date.' : completed.trim() > today() ? 'The completion date cannot be in the future.' : !confirmed ? 'Tick the box to confirm preservation and maturation is completed.' : null);
    setFormError(err); if (err) return;
    setBusy(true);
    try {
      await newMfgBackend.preservationConfirm(batchId, start.trim(), expected.trim() || null, completed.trim(), '');
      showToast('Preservation and maturation completed. Next: record the finished quantity.', 'success');
      await load(); onChanged?.();
    } catch (e: any) { setFormError(e?.message ?? 'Could not confirm preservation.'); } finally { setBusy(false); }
  };

  if (loadError) return <Text style={styles.warn}>Preservation record unavailable: {loadError}</Text>;
  if (!record) return <Text style={styles.muted}>No preservation record for this batch.</Text>;
  const done = record.status === 'COMPLETED';
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Preservation: {done ? 'Completed' : 'In progress'}</Text>
      {done ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.muted}>Preservation start date: {record.preservationStartDate}</Text>
          {(record as any).expectedCompletionDate ? <Text style={styles.muted}>Expected maturation completion: {(record as any).expectedCompletionDate}</Text> : null}
          <Text style={styles.value}>Actual completion date: {record.completedOn}</Text>
          <Text style={styles.muted}>Confirmed manually by the manufacturer.</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Preservation start date</Text>
          <TextInput value={start} onChangeText={setStart} placeholder="YYYY-MM-DD" placeholderTextColor={Burgundy.creamMuted} style={styles.input} testID="pres-start" />
          <Text style={styles.label}>Expected maturation completion (optional)</Text>
          <TextInput value={expected} onChangeText={setExpected} placeholder="YYYY-MM-DD" placeholderTextColor={Burgundy.creamMuted} style={styles.input} testID="pres-expected" />
          <Button title="Save dates" compact variant="secondary" loading={busy} onPress={saveDates} />
          <Text style={styles.label}>Actual completion date</Text>
          <TextInput value={completed} onChangeText={setCompleted} placeholder="YYYY-MM-DD" placeholderTextColor={Burgundy.creamMuted} style={styles.input} testID="pres-completed" />
          <Pressable style={styles.checkRow} onPress={() => setConfirmed((c) => !c)} accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }} testID="pres-confirm">
            <Ionicons name={confirmed ? 'checkbox' : 'square-outline'} size={22} color={Burgundy.goldLight} />
            <Text style={styles.checkText}>I confirm that preservation and maturation is completed.</Text>
          </Pressable>
          {formError ? <Text style={styles.warn}>{formError}</Text> : null}
          <Button title="CONFIRM PRESERVATION COMPLETED" compact loading={busy} disabled={busy} onPress={confirmDone} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6, marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: Burgundy.glassBorder },
  title: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  label: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.cream },
  value: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  warn: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12.5, color: Burgundy.cream },
  input: { minHeight: 40, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 10, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
});
