// Shop Owner registration. Creates the Supabase Auth account, then saves the shop profile through new_shop_save_profile, which generates the
// unique Shop Owner ID, enforces a unique shop number and mobile, and grants the shop_owner role on the server (the app never chooses a role).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Colors, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { saveShopProfile } from '@/services/newMfgRedesignService';
import { SHOP_TYPES, hasErrors, validateShopRegistration, type ShopRegistrationErrors, type ShopRegistrationInput } from '@/services/newShopOwnerRules';
import { locateOnce } from '@/services/newLocationService';
import { useAppStore } from '@/store/useAppStore';

const EMPTY: ShopRegistrationInput = { ownerName: '', shopName: '', shopNumber: '', mobile: '', email: '', password: '', confirmPassword: '', address: '', city: '', pincode: '', shopType: 'KIRANA', location: '', alternateContact: '', state: '' };

export function NewShopOwnerRegistration({ onBack }: { onBack: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const setAuthorizedRoles = useAppStore((s) => s.setAuthorizedRoles);
  const hydrate = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);
  const [f, setF] = useState<ShopRegistrationInput>(EMPTY);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [errs, setErrs] = useState<ShopRegistrationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [awaitingEmail, setAwaitingEmail] = useState(false);
  const set = (k: keyof ShopRegistrationInput) => (v: string) => { setF((x) => ({ ...x, [k]: v })); if (errs[k]) setErrs((e) => ({ ...e, [k]: undefined })); };

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const r = await locateOnce({ prompt: true });
      if (r.status === 'granted' && r.location) {
        setCoords({ lat: r.location.latitude, lng: r.location.longitude });
        const l: any = r.location;
        setF((x) => ({ ...x, location: x.location || [l.area, l.city].filter(Boolean).join(', ') || `${l.latitude.toFixed(5)}, ${l.longitude.toFixed(5)}`, city: x.city || l.city || '', state: x.state || l.region || '', pincode: x.pincode || (l.postcode ?? '') }));
        showToast('Location added.', 'success');
      } else showToast(r.error ?? 'Could not read your location. You can type it instead.', 'error');
    } finally { setLocating(false); }
  };

  const saveProfileAndEnter = async () => {
    await saveShopProfile({ shopName: f.shopName, shopNumber: f.shopNumber, ownerName: f.ownerName, phone: f.mobile, address: f.address, city: f.city, pincode: f.pincode, shopType: f.shopType, state: f.state, location: f.location, latitude: coords?.lat ?? null, longitude: coords?.lng ?? null, email: f.email, alternateContact: f.alternateContact });
    setAuthorizedRoles(['shop_owner']);
    await hydrate();
    signIn('shop_owner');
    showToast('Shop Owner account created.', 'success');
    router.replace('/shop-owner/(tabs)' as any);
  };

  const submit = async () => {
    setSubmitError(null);
    const e = validateShopRegistration(f);
    setErrs(e);
    if (hasErrors(e)) { setSubmitError('Please correct the highlighted fields.'); return; }
    if (!customerSupabaseRepository.isConfigured()) { setSubmitError('The backend is not configured, so a Shop Owner account cannot be created.'); return; }
    setBusy(true);
    try {
      const res = await customerSupabaseRepository.signUpCustomer({ email: f.email, password: f.password, fullName: f.ownerName, mobile: f.mobile });
      if (res.error || !res.user) { setSubmitError(res.error ?? 'Unable to create the account.'); return; }
      setCustomerUser(res.user);
      if (res.needsEmailConfirm) { setAwaitingEmail(true); showToast('Verify your email link, then tap Complete registration.'); return; }
      try { await saveProfileAndEnter(); }
      catch (err: any) { setSubmitError(`${err?.message ?? 'Could not save the shop.'} Your login was created; fix the problem and tap Complete registration.`); setAwaitingEmail(true); }
    } finally { setBusy(false); }
  };

  const completeAfterConfirm = async () => {
    setBusy(true); setSubmitError(null);
    try {
      const inRes = await customerSupabaseRepository.signInCustomer(f.email, f.password);
      if (inRes.error || !inRes.user) { setSubmitError('Please confirm your email link first, then tap again.'); return; }
      await saveProfileAndEnter();
    } catch (err: any) { setSubmitError(err?.message ?? 'Could not save the shop.'); } finally { setBusy(false); }
  };

  const Input = ({ k, label, ph, kb, multi, secure }: { k: keyof ShopRegistrationInput; label: string; ph?: string; kb?: any; multi?: boolean; secure?: boolean }) => (
    <View style={st.field}>
      <Text style={st.label}>{label}</Text>
      <TextInput value={String(f[k] ?? '')} onChangeText={set(k)} placeholder={ph} placeholderTextColor={Burgundy.creamMuted} keyboardType={kb} multiline={multi} secureTextEntry={secure && !showPw}
        autoCapitalize={kb === 'email-address' || secure ? 'none' : 'words'} editable={!awaitingEmail} testID={`shop-reg-${k}`}
        style={[st.input, multi && { height: 70, textAlignVertical: 'top', paddingTop: 10 }, !!errs[k] && st.inputErr]} />
      {errs[k] ? <Text style={st.err}>{errs[k]}</Text> : null}
    </View>
  );

  return (
    <BurgundyCanvas style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TopBar title="Shop Owner Registration" showBack onBack={onBack} />
        <ScrollView contentContainerStyle={[st.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 92 }]} keyboardShouldPersistTaps="handled">
          <Text style={st.kicker}>SHOP OWNER ACCOUNT</Text>
          <Text style={st.title}>Register your shop</Text>
          <Text style={st.sub}>Buy quality-approved finished pickles directly from manufacturers. You receive a unique Shop Owner ID after registering.</Text>
          {submitError ? <View style={st.errBanner}><Ionicons name="alert-circle" size={17} color={Burgundy.redText} /><Text style={st.errBannerText}>{submitError}</Text></View> : null}
          <View style={st.card}>
            <FrostedBackdrop variant="elevated" intensity={28} />
            <Text style={st.section}>Owner</Text>
            <Input k="ownerName" label="Owner name *" ph="e.g. Ravi Kumar" />
            <Input k="mobile" label="Mobile number *" ph="10-digit mobile" kb="phone-pad" />
            <Input k="email" label="Email *" ph="you@example.com" kb="email-address" />
            <View style={st.field}>
              <Text style={st.label}>Password *</Text>
              <View style={[st.pwBox, !!errs.password && st.inputErr]}>
                <TextInput value={f.password} onChangeText={set('password')} secureTextEntry={!showPw} placeholder="At least 8 characters" placeholderTextColor={Burgundy.creamMuted} style={st.pwInput} autoCapitalize="none" editable={!awaitingEmail} testID="shop-reg-password" />
                <Pressable onPress={() => setShowPw((v) => !v)} accessibilityRole="button" accessibilityLabel={showPw ? 'Hide password' : 'Show password'}><Text style={st.show}>{showPw ? 'Hide' : 'Show'}</Text></Pressable>
              </View>
              {errs.password ? <Text style={st.err}>{errs.password}</Text> : null}
            </View>
            <Input k="confirmPassword" label="Confirm password *" secure />
            <Input k="alternateContact" label="Alternate contact (optional)" kb="phone-pad" />
            <Text style={st.section}>Shop</Text>
            <Input k="shopName" label="Shop name *" ph="e.g. Sri Lakshmi Stores" />
            <Input k="shopNumber" label="Shop number / ID *" ph="Your shop licence or door number (must be unique)" />
            <View style={st.field}>
              <Text style={st.label}>Shop type *</Text>
              <View style={st.chips}>
                {SHOP_TYPES.map((t) => (
                  <Pressable key={t.value} onPress={() => set('shopType')(t.value)} accessibilityRole="radio" accessibilityState={{ selected: f.shopType === t.value }} style={[st.chip, f.shopType === t.value && st.chipOn]}>
                    <Text style={[st.chipText, f.shopType === t.value && st.chipTextOn]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
              {errs.shopType ? <Text style={st.err}>{errs.shopType}</Text> : null}
            </View>
            <Input k="address" label="Shop address *" multi />
            <Input k="city" label="City *" />
            <Input k="state" label="State" />
            <Input k="pincode" label="PIN code *" kb="numeric" ph="6 digits" />
            <Input k="location" label="Shop location / landmark" ph="Near bus stand, main road…" />
            <Button title={locating ? 'Finding location…' : coords ? 'Location added ✓ (tap to refresh)' : 'Use my current location'} variant="secondary" compact loading={locating} onPress={useMyLocation} />
          </View>
          {awaitingEmail
            ? <Button title="Complete registration" loading={busy} disabled={busy} onPress={completeAfterConfirm} testID="shop-reg-complete" />
            : <Button title="Create Shop Owner account" loading={busy} disabled={busy} onPress={submit} testID="shop-reg-submit" />}
          <Pressable onPress={() => router.replace('/auth/login')} accessibilityRole="button" style={{ alignSelf: 'center', padding: 12 }}><Text style={st.link}>Already registered? Sign in</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const st = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 14, width: '100%', maxWidth: 460, alignSelf: 'center', gap: 12 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.2, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 27, lineHeight: 31, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamSoft },
  errBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radii.md, backgroundColor: Burgundy.redBg, borderWidth: 1, borderColor: 'rgba(191, 227, 178, 0.35)' },
  errBannerText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.redText },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorderBright, borderRadius: Radii.xl, padding: 16, overflow: 'hidden', position: 'relative', ...Shadows.card, ...WebGlassStyle.card(22) },
  section: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginBottom: 10, marginTop: 4 },
  field: { marginBottom: 13 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginBottom: 6 },
  input: { minHeight: 47, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 13, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
  inputErr: { borderColor: Colors.chiliRed },
  pwBox: { height: 47, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' },
  pwInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
  show: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight, paddingLeft: 10 },
  err: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.redText, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Burgundy.glassBorder, backgroundColor: Burgundy.glassInput },
  chipOn: { backgroundColor: '#075B25', borderColor: '#075B25' },
  chipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.cream },
  chipTextOn: { color: '#F1FBEA' },
  link: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
});
