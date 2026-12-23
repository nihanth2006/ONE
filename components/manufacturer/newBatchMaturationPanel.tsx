import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { Burgundy, Fonts, Radii } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import NewBatchRecipeLinkCard from '@/components/manufacturer/newBatchRecipeLinkCard';
import NewBatchShelfLifeCard from '@/components/manufacturer/newBatchShelfLifeCard';
import {
  addObservation, loadPreservation, parseOptionalNumber, validateVerification, verifyPreservationComplete,
  type NewPreservationBatchInfo, type NewPreservationObservation, type NewPreservationRecord,
} from '@/services/newPreservationRecordService';

/**
 * Preservation record for one batch. Completion is MANUAL: the manufacturer enters the actual duration (days), actual temperature and start date,
 * then confirms. Nothing here is calendar-driven. Recipe-recommended maturation and the validated shelf life are shown as separate reference values.
 */
export default function NewBatchMaturationPanel({ batchId, onChanged }: { batchId: string; onChanged?: () => void }) {
  const showToast = useAppStore((s) => s.showToast);
  const [record, setRecord] = useState<NewPreservationRecord | null>(null);
  const [batch, setBatch] = useState<NewPreservationBatchInfo | null>(null);
  const [obs, setObs] = useState<NewPreservationObservation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState(''); const [temp, setTemp] = useState(''); const [ph, setPh] = useState(''); const [hum, setHum] = useState('');
  const [vDays, setVDays] = useState(''); const [vTemp, setVTemp] = useState(''); const [vStart, setVStart] = useState(''); const [vNotes, setVNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await loadPreservation(batchId);
    setLoadError(r.error ?? null); setRecord(r.record); setBatch(r.batch); setObs(r.observations);
    if (r.record) setVStart((cur) => cur || r.record!.preservationStartDate);
  }, [batchId]);
  useEffect(() => { void load(); }, [load]);

  const submitObservation = async () => {
    const t = parseOptionalNumber(temp), p = parseOptionalNumber(ph), h = parseOptionalNumber(hum);
    if (!t.ok || !p.ok || !h.ok) { showToast('Temperature, pH and humidity must be numbers or left blank.'); return; }
    setBusy(true);
    const res = await addObservation({ batchId, text: text.trim(), temperatureC: t.value, humidityPct: h.value, ph: p.value, containerOk: null });
    setBusy(false);
    if (res.error) { showToast(res.error); return; }
    setText(''); setTemp(''); setPh(''); setHum(''); await load(); onChanged?.();
  };
  const submitVerification = async () => {
    const v = validateVerification(vDays, vTemp, vStart);
    if (!v.ok) { showToast(v.message); return; }
    setBusy(true);
    const res = await verifyPreservationComplete({ batchId, durationDays: v.durationDays, temperatureC: v.temperatureC, startDate: v.startDate, notes: vNotes.trim() });
    setBusy(false);
    if (res.error) { showToast(res.error); return; }
    showToast('Preservation verified and completed. The batch can now go to quality control.');
    await load(); onChanged?.();
  };

  if (loadError) return <Text style={styles.warn}>Preservation record unavailable: {loadError}</Text>;
  if (!record) return <Text style={styles.muted}>No preservation record for this batch.</Text>;
  const done = record.status === 'COMPLETED';
  const req = record.requirements;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Preservation Status: {done ? 'COMPLETED' : 'PRESERVING — awaiting manufacturer verification'}</Text>
      {done ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.value}>Recorded Duration: {record.actualDurationDays != null ? `${record.actualDurationDays} days` : 'not recorded'}</Text>
          <Text style={styles.value}>Recorded Temperature: {record.actualTemperatureC != null ? `${record.actualTemperatureC}°C` : 'not recorded'}</Text>
          <Text style={styles.muted}>Preservation started: {record.preservationStartDate}</Text>
          <Text style={styles.muted}>Verified By: Manufacturer · Verified At: {record.verifiedAt ? new Date(record.verifiedAt).toLocaleString() : 'not recorded'}</Text>
          {record.completionNotes ? <Text style={styles.muted}>Notes: {record.completionNotes}</Text> : null}
        </View>
      ) : null}

      <Text style={styles.muted}>
        Reference (not the recorded values): recipe-recommended maturation {batch && batch.recipeId ? `${batch.maturationDays} days` : 'not specified — no recipe linked'}
        {' · shelf life '}{batch?.shelfLifeDays != null ? `${batch.shelfLifeDays} days` : 'not recorded yet'}
        {req.processNotes ? ` · process notes: ${req.processNotes}` : ''}
      </Text>
      {batch && batch.shelfLifeDays == null && batch.status !== 'QC_APPROVED' && batch.status !== 'QC_REJECTED'
        ? (batch.recipeId
            ? <NewBatchShelfLifeCard batchId={batchId} onSaved={() => { void load(); onChanged?.(); }} />
            : <NewBatchRecipeLinkCard batchId={batchId} onLinked={() => { void load(); onChanged?.(); }} />) : null}

      {obs.length === 0 ? <Text style={styles.muted}>No inspection observations logged (optional).</Text> : null}
      {obs.map((o) => (
        <Text key={o.id} style={styles.muted}>
          {o.observedOn}: {o.observation}{o.temperatureC != null ? ` · ${o.temperatureC}°C` : ''}{o.phValue != null ? ` · pH ${o.phValue}` : ''}{o.humidityPct != null ? ` · ${o.humidityPct}% RH` : ''}
        </Text>
      ))}

      {!done ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.title}>Verify & complete preservation</Text>
          <Text style={styles.muted}>Enter what actually happened to this batch. Completion needs the actual duration and temperature; the calendar plays no part.</Text>
          <View style={styles.row}>
            <TextInput value={vDays} onChangeText={setVDays} placeholder="Actual days *" keyboardType="number-pad" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
            <TextInput value={vTemp} onChangeText={setVTemp} placeholder="Actual temp °C *" keyboardType="decimal-pad" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
          </View>
          <TextInput value={vStart} onChangeText={setVStart} placeholder="Preservation start date YYYY-MM-DD *" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <TextInput value={vNotes} onChangeText={setVNotes} placeholder="Notes (optional)" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <Button title="Verify & Complete Preservation" compact loading={busy} onPress={submitVerification} />
          <Text style={styles.title}>Optional inspection log</Text>
          <TextInput value={text} onChangeText={setText} placeholder="Observation (does not complete preservation)" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <View style={styles.row}>
            <TextInput value={temp} onChangeText={setTemp} placeholder="Temp °C" keyboardType="decimal-pad" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
            <TextInput value={ph} onChangeText={setPh} placeholder="pH" keyboardType="decimal-pad" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
            <TextInput value={hum} onChangeText={setHum} placeholder="RH %" keyboardType="decimal-pad" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
          </View>
          <Button title="Add observation" compact variant="ghost" loading={busy} onPress={submitObservation} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6, marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: Burgundy.glassBorder },
  row: { flexDirection: 'row', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  value: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  warn: { fontFamily: Fonts.sans, fontSize: 12, color: '#075B25' },
  input: { minHeight: 40, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 10, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
});
