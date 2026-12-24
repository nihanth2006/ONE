import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSelection, canConfirmReceipt, canRespondRevision, canShopCancel, maxPackets, mobileDigits, newIdempotencyKey, offeredPacketSizes,
  pricePerPacket, progressIndex, shopStatusLabel, shopStatusTone, validateReceipt, validateShopRegistration,
} from './newShopOwnerRules';
import { resolveSectionAccess, homeRouteForRoles } from './newVerificationStatusRules';
import { resolveRoleBackAction } from './newAuthSessionRules';

const good = { ownerName: 'Ravi Kumar', shopName: 'Sri Stores', shopNumber: 'S-101', mobile: '98765 43210', email: 'a@b.co', password: 'abcdefgh', confirmPassword: 'abcdefgh', address: '12 Main Road', city: 'Hyderabad', pincode: '500001', shopType: 'KIRANA' };

test('registration: valid form has no errors; every required field is checked', () => {
  assert.deepEqual(validateShopRegistration(good), {});
  const e = validateShopRegistration({ ...good, ownerName: '', shopName: '', shopNumber: '', mobile: '123', email: 'x', password: 'short', address: '', city: '', pincode: '12', shopType: '' });
  for (const k of ['ownerName', 'shopName', 'shopNumber', 'mobile', 'email', 'password', 'address', 'city', 'pincode', 'shopType']) assert.ok((e as any)[k], k);
  assert.equal(validateShopRegistration({ ...good, confirmPassword: 'different1' }).confirmPassword, 'Passwords do not match.');
  assert.equal(validateShopRegistration({ ...good, mobile: '5876543210' }).mobile !== undefined, true, 'Indian mobiles start with 6-9');
  assert.deepEqual(validateShopRegistration({ ...good, password: '' }, { needPassword: false }), {});
  assert.equal(mobileDigits('+91 98765 43210'), '9876543210');
});

test('calculator: 20 kg Andhra Avakaya example, packet counts and totals', () => {
  // 5 kg as 10 x 500 g at Rs 200/kg
  const r = calculateSelection([{ grams: 500, packets: 10 }], 20, 200);
  assert.equal(r.ok, true); assert.equal(r.totalKg, 5); assert.equal(r.totalPackets, 10); assert.equal(r.totalAmount, 1000); assert.equal(r.remainingKg, 15);
  // mixed sizes
  const m = calculateSelection([{ grams: 250, packets: 8 }, { grams: 1000, packets: 3 }, { grams: 500, packets: 0 }], 20, 200);
  assert.equal(m.ok, true); assert.equal(m.totalKg, 5); assert.equal(m.totalPackets, 11); assert.equal(m.totalAmount, 1000); assert.equal(m.lines.length, 2);
  // all 7 sizes exact
  for (const [g, n] of [[10, 2000], [20, 1000], [50, 400], [100, 200], [250, 80], [500, 40], [1000, 20]] as const) {
    const x = calculateSelection([{ grams: g, packets: n }], 20, 100); assert.equal(x.ok, true, `${g} g`); assert.equal(x.totalKg, 20); assert.equal(x.remainingKg, 0);
  }
});

test('calculator: never exceeds available stock, never invents a price, respects offered sizes', () => {
  const over = calculateSelection([{ grams: 1000, packets: 21 }], 20, 200);
  assert.equal(over.ok, false); assert.match(over.error!, /only 20 kg/);
  assert.equal(calculateSelection([{ grams: 500, packets: 40 }, { grams: 250, packets: 1 }], 20, 200).ok, false, 'mixed lines are summed');
  assert.equal(calculateSelection([{ grams: 100, packets: 5 }], 20, 200, [250, 500]).ok, false);
  assert.equal(calculateSelection([{ grams: 300, packets: 5 }], 20, 200).ok, false);
  assert.equal(calculateSelection([], 20, 200).totalAmount, 0);
  assert.equal(calculateSelection([{ grams: 500, packets: -3 }, { grams: 500, packets: 2.9 }], 20, 100).totalPackets, 2);
  assert.equal(maxPackets(20, 500), 40); assert.equal(maxPackets(20, 500, 15000), 10); assert.equal(maxPackets(0.4, 500), 0);
  assert.equal(pricePerPacket(200, 500), 100); assert.equal(pricePerPacket(333, 250), 83.25);
  assert.deepEqual(offeredPacketSizes([1000, 250, 7]), [250, 1000]); assert.equal(offeredPacketSizes(null).length, 7);
});

test('status model: labels, tones, progress and allowed actions match the database rules', () => {
  assert.equal(shopStatusLabel('SUBMITTED'), 'Pending'); assert.equal(shopStatusLabel('REVISION_REQUESTED'), 'Revision requested'); assert.equal(shopStatusLabel('FULFILLED'), 'Fulfilled');
  assert.equal(shopStatusTone('REJECTED'), 'bad'); assert.equal(shopStatusTone('FULFILLED'), 'good'); assert.equal(shopStatusTone('SUBMITTED'), 'wait');
  assert.equal(progressIndex('SUBMITTED'), 0); assert.equal(progressIndex('ACCEPTED'), 0); assert.equal(progressIndex('DISPATCHED'), 3); assert.equal(progressIndex('FULFILLED'), 4); assert.equal(progressIndex('DELIVERED'), 4);
  for (const s of ['SUBMITTED', 'ACCEPTED', 'REVISION_REQUESTED', 'APPROVED']) assert.equal(canShopCancel(s), true, s);
  for (const s of ['PREPARING', 'DISPATCHED', 'FULFILLED', 'REJECTED', 'CANCELLED']) assert.equal(canShopCancel(s), false, s);
  assert.equal(canRespondRevision('REVISION_REQUESTED'), true); assert.equal(canRespondRevision('SUBMITTED'), false);
  assert.equal(canConfirmReceipt('DISPATCHED'), true); assert.equal(canConfirmReceipt('APPROVED'), false);
});

test('receipt validation: whole numbers, never above dispatched, shortage needs a note', () => {
  assert.deepEqual(validateReceipt([{ itemId: 'a', dispatched: 8, received: 8 }]), { ok: true, discrepancy: false });
  assert.equal(validateReceipt([{ itemId: 'a', dispatched: 8, received: 9 }]).ok, false);
  assert.equal(validateReceipt([{ itemId: 'a', dispatched: 8, received: 7 }]).ok, false);
  assert.deepEqual(validateReceipt([{ itemId: 'a', dispatched: 8, received: 7, note: 'leaked' }]), { ok: true, discrepancy: true });
  assert.equal(validateReceipt([{ itemId: 'a', dispatched: 8, received: 1.5 }]).ok, false);
  assert.equal(validateReceipt([{ itemId: 'a', dispatched: 8, received: 0, note: 'not delivered' }]).ok, true);
});

test('idempotency keys are unique per call', () => {
  const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
  assert.equal(keys.size, 50);
});

test('role access: shop owners only enter the shop-owner section and cannot enter other sections', () => {
  const base = { pathname: '/shop-owner/(tabs)', isAuthenticated: true, isAdmin: false };
  assert.deepEqual(resolveSectionAccess({ ...base, section: 'shop_owner', roles: ['shop_owner'] }), { allowed: true });
  assert.deepEqual(resolveSectionAccess({ ...base, section: 'shop_owner', roles: ['customer'] }), { allowed: false, redirectTo: '/customer/(tabs)' });
  assert.deepEqual(resolveSectionAccess({ ...base, section: 'shop_owner', roles: ['customer'], isAuthenticated: false }), { allowed: false, redirectTo: '/auth/login' });
  const mfg = resolveSectionAccess({ ...base, pathname: '/manufacturer/(tabs)', section: 'manufacturer', roles: ['shop_owner'] });
  assert.equal(mfg.allowed, false);
  assert.equal((mfg as any).redirectTo, '/shop-owner/(tabs)');
  const sup = resolveSectionAccess({ ...base, pathname: '/supplier/(tabs)', section: 'supplier', roles: ['shop_owner'] });
  assert.equal(sup.allowed, false);
  const adminPage = resolveSectionAccess({ ...base, pathname: '/manufacturer/admin-approvals', section: 'manufacturer', roles: ['shop_owner'] });
  assert.equal(adminPage.allowed, false);
  assert.equal(homeRouteForRoles({ roles: ['shop_owner'], isAdmin: false }), '/shop-owner/(tabs)');
  assert.equal(homeRouteForRoles({ roles: ['shop_owner', 'customer'], isAdmin: false }), '/shop-owner/(tabs)');
  assert.equal(homeRouteForRoles({ roles: ['manufacturer', 'shop_owner'], isAdmin: false, manufacturerStatus: 'APPROVED' }), '/manufacturer/(tabs)');
});

test('back navigation for shop owners stays inside the shop-owner section', () => {
  assert.equal(resolveRoleBackAction({ pathname: '/shop-owner/(tabs)', role: 'shop_owner', canGoBack: true }).action, 'stay_on_root');
  assert.equal(resolveRoleBackAction({ pathname: '/shop-owner/newShopStock', role: 'shop_owner', canGoBack: false }).homeRoute, '/shop-owner/(tabs)');
  assert.equal(resolveRoleBackAction({ pathname: '/shop-owner/newShopRequestDetails', role: 'shop_owner', canGoBack: true }).action, 'go_back');
});

import { resolveAuthenticatedHomeRoute } from './newAuthSessionRules';
test('login redirects a shop owner to the shop-owner dashboard and never to another role dashboard', () => {
  const r = resolveAuthenticatedHomeRoute({ isAuthenticated: true, hasUser: true, role: 'shop_owner', authorizedRoles: ['shop_owner'], manufacturerApprovalStatus: null });
  assert.equal(r, '/shop-owner/(tabs)');
  assert.equal(resolveAuthenticatedHomeRoute({ isAuthenticated: false, hasUser: false, role: 'shop_owner', manufacturerApprovalStatus: null }), null);
  const c = resolveAuthenticatedHomeRoute({ isAuthenticated: true, hasUser: true, role: 'shop_owner', authorizedRoles: ['customer'], manufacturerApprovalStatus: null });
  assert.equal(c, '/customer/(tabs)');
});
