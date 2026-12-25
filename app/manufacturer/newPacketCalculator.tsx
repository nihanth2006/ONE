import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Field, Hero, MfgPage, Pill, Row, SectionTitle, fmtQty } from '@/components/manufacturer/newMfgUi';
import { PACKET_GRAMS, checkMix, convertStock, packetLabel } from '@/services/newPacketConversion';

/** Packet conversion: kilograms to 10 g – 1 kg packets, plus a mixed-size check that can never exceed the saleable quantity. */
export default function NewPacketCalculatorScreen() {
  const [kgText, setKgText] = useState('10');
  const [mix, setMix] = useState<Record<number, string>>({});
  const kg = Number(kgText.replace(',', '.'));
  const valid = Number.isFinite(kg) && kg > 0;
  const rows = useMemo(() => (valid ? convertStock(kg) : []), [kg, valid]);
  const lines = PACKET_GRAMS.map((g) => ({ grams: g, packets: Number(mix[g] || 0) }));
  const result = useMemo(() => (valid ? checkMix(lines, kg) : null), [mix, kg, valid]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <MfgPage title="Packet Calculator" testID="packet-calculator-screen">
      <Hero kicker="SHOP OWNER" title="Kilograms to packets" sub="Exact arithmetic in grams. An allocation can never go beyond the saleable stock." />
      <Field label="Saleable stock (kg)" value={kgText} onChange={setKgText} keyboardType="decimal-pad" error={kgText && !valid ? 'Enter a quantity above zero.' : null} />
      {valid ? (
        <Card>
          {rows.map((r) => (
            <Row key={r.grams} label={`${r.label} packets`} value={`${r.packets.toLocaleString('en-IN')}${r.leftoverGrams ? `  (+${r.leftoverGrams} g left)` : ''}`} bold />
          ))}
        </Card>
      ) : null}
      <SectionTitle>Mixed allocation</SectionTitle>
      <Text style={st.muted}>Enter how many packets of each size to allocate from the same stock.</Text>
      <Card>
        {PACKET_GRAMS.map((g) => (
          <View key={g} style={st.mixRow}>
            <Text style={st.mixLabel}>{packetLabel(g)}</Text>
            <View style={{ width: 110 }}><Field label="Packets" value={mix[g] ?? ''} onChange={(v) => setMix((m) => ({ ...m, [g]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" /></View>
          </View>
        ))}
        {result ? (
          <View style={{ gap: 6, marginTop: 6 }}>
            <Row label="Used" value={fmtQty(result.usedKg, 'kg')} bold />
            <Row label="Left" value={fmtQty(Math.max(0, result.remainingKg), 'kg')} bold />
            <Pill label={result.ok ? 'Within saleable stock' : result.error ?? 'Not allowed'} tone={result.ok ? 'good' : 'bad'} />
          </View>
        ) : null}
      </Card>
    </MfgPage>
  );
}
const st = StyleSheet.create({
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: T.mutedText },
  mixRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mixLabel: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
});
