import React, { useEffect, useState } from 'react';
import { Text, View } from '@/theme/newThemedReactNative';
import { Button } from '@/components/common/Button';
import { Card, ErrorBox, Field, Hero, Loading, MfgPage, Pill, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchMyShopProfile, saveShopProfile } from '@/services/newMfgRedesignService';
import { useAppStore } from '@/store/useAppStore';

/** Shop registration / profile. Saving registers the signed-in user as a shop owner (shop number and contact details are required). */
export default function ShopOwnerMyShopScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const prof = useAsyncData(fetchMyShopProfile);
  const [f, setF] = useState({ shopName: '', shopNumber: '', ownerName: '', phone: '', address: '', city: '', state: '', pincode: '', gst: '' });
  const [busy, setBusy] = useState(false); const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { const p = prof.data; if (p) setF({ shopName: p.shopName, shopNumber: p.shopNumber, ownerName: p.ownerName, phone: p.phone, address: p.address, city: p.city, state: p.state ?? '', pincode: p.pincode ?? '', gst: p.gstNumber ?? '' }); }, [prof.data]);

  const errs = {
    shopName: f.shopName.trim().length < 2 ? 'Enter the shop name.' : null,
    shopNumber: !f.shopNumber.trim() ? 'Enter the shop number.' : null,
    ownerName: f.ownerName.trim().length < 2 ? 'Enter the owner name.' : null,
    phone: !/^[0-9+ -]{7,15}$/.test(f.phone.trim()) ? 'Enter a valid phone number.' : null,
    address: f.address.trim().length < 5 ? 'Enter the shop address.' : null,
    city: f.city.trim().length < 2 ? 'Enter the city.' : null,
    pincode: f.pincode && !/^[0-9]{6}$/.test(f.pincode.trim()) ? 'Pincode must be 6 digits.' : null,
    gst: f.gst && (f.gst.trim().length < 10 || f.gst.trim().length > 20) ? 'Check the GST number.' : null,
  };
  const hasErr = Object.values(errs).some(Boolean);
  const save = async () => {
    setTouched(true); if (hasErr) return; setBusy(true);
    try { const r = await saveShopProfile(f); showToast(r?.created ? 'Shop registered. You can now browse stock.' : 'Shop details saved.', 'success'); await prof.reload(false); }
    catch (e: any) { showToast(e?.message ?? 'Could not save the shop.', 'error'); } finally { setBusy(false); }
  };
  const e = (k: keyof typeof errs) => (touched ? errs[k] : null);
  return (
    <MfgPage title="My Shop" showBack={false} state={prof} testID="shop-my-shop-screen">
      <Hero kicker="SHOP OWNER" title={prof.data ? prof.data.shopName : 'Register your shop'} sub={prof.data ? `Shop ${prof.data.shopNumber} · ${prof.data.city}` : 'Add your shop details to browse stock and send requests to manufacturers.'} />
      {prof.error ? <ErrorBox message={prof.error} onRetry={() => prof.reload(true)} /> : null}
      {prof.loading && !prof.data ? <Loading /> : null}
      {prof.data ? <View style={{ flexDirection: 'row' }}><Pill label={prof.data.status} /></View> : null}
      <Card>
        <Field label="Shop name" value={f.shopName} onChange={set('shopName')} error={e('shopName')} />
        <Field label="Shop number" value={f.shopNumber} onChange={set('shopNumber')} error={e('shopNumber')} />
        <Field label="Owner name" value={f.ownerName} onChange={set('ownerName')} error={e('ownerName')} />
        <Field label="Phone" value={f.phone} onChange={set('phone')} keyboardType="phone-pad" error={e('phone')} />
        <Field label="Address" value={f.address} onChange={set('address')} multiline error={e('address')} />
        <Field label="City" value={f.city} onChange={set('city')} error={e('city')} />
        <Field label="State" value={f.state} onChange={set('state')} />
        <Field label="Pincode" value={f.pincode} onChange={set('pincode')} keyboardType="numeric" error={e('pincode')} />
        <Field label="GST number (optional)" value={f.gst} onChange={set('gst')} error={e('gst')} />
        <Button title={prof.data ? 'Save changes' : 'Register shop'} loading={busy} disabled={busy} onPress={save} testID="shop-save-btn" />
      </Card>
      <Text style={{ fontSize: 11 }}>Other shop owners can never see your details or requests.</Text>
    </MfgPage>
  );
}
