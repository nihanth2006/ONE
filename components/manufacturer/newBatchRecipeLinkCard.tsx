import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { Burgundy, Fonts, Radii } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { linkVerifiedRecipe } from '@/services/newPreservationRecordService';

/**
 * For a batch that was started without a recipe (so it has no validated shelf life). The manufacturer confirms in writing that the batch was produced
 * to their VERIFIED recipe; the server then attaches that recipe and copies its validated shelf life. Nothing is typed in or defaulted here.
 */
export default function NewBatchRecipeLinkCard({ batchId, onLinked }: { batchId: string; onLinked?: () => void }) {
  const showToast = useAppStore((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (text.trim().length < 10) { showToast('Confirm in writing (at least 10 characters) that this batch was produced to the verified recipe.'); return; }
    setBusy(true);
    const res = await linkVerifiedRecipe(batchId, text.trim());
    setBusy(false);
    if (res.error) { showToast(res.error); return; }
    showToast('Verified recipe linked: its validated shelf life now applies to this batch.');
    setOpen(false); setText(''); onLinked?.();
  };
  return (
    <View style={styles.box}>
      <Text style={styles.warn}>No verified recipe is linked to this batch, so it has no validated shelf life and finished stock cannot be released.</Text>
      <Text style={styles.muted}>Select a lab-verified recipe in Recipe & Ingredient Validation (admin validates the shelf life), then link it here. The shelf life is always taken from the verified recipe, never entered by hand.</Text>
      {open ? (
        <View style={{ gap: 8 }}>
          <TextInput value={text} onChangeText={setText} multiline placeholder="Confirm this batch was produced to the verified recipe (required)" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <View style={styles.row}>
            <Button title="Link verified recipe" compact loading={busy} onPress={submit} />
            <Button title="Cancel" compact variant="ghost" onPress={() => { setOpen(false); setText(''); }} />
          </View>
        </View>
      ) : <Button title="Link verified recipe" compact variant="secondary" onPress={() => setOpen(true)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6, marginTop: 6 },
  row: { flexDirection: 'row', gap: 8 },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  warn: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  input: { minHeight: 56, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 10, paddingTop: 8, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
});
