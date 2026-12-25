import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAuthorizedRoles } from './newAuthorizedRolesRules';

const base = { platformRoleIds: [] as string[], isAdminFromAdminUsers: false, hasManufacturerProfile: false, hasSupplierProfile: false };

test('existing roles keep their behaviour', () => {
  assert.deepEqual(normalizeAuthorizedRoles({ ...base, platformRoleIds: ['customer'] }).authorizedRoles, ['customer']);
  assert.equal(normalizeAuthorizedRoles({ ...base }).primaryRole, 'customer');
  const m = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['customer', 'manufacturer'] });
  assert.deepEqual(m.authorizedRoles, ['manufacturer']); assert.equal(m.primaryRole, 'manufacturer');
  const s = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['customer', 'supplier'] });
  assert.deepEqual(s.authorizedRoles, ['supplier']); assert.equal(s.primaryRole, 'supplier');
  const a = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['customer', 'super_admin', 'shop_owner'], isSuperAdminFromRpc: true });
  assert.deepEqual(a.authorizedRoles, ['verification_admin']); assert.equal(a.primaryRole, 'admin'); assert.equal(a.isAdmin, true);
  assert.deepEqual(normalizeAuthorizedRoles({ ...base, hasManufacturerProfile: true }).authorizedRoles, ['manufacturer']);
});

test('shop_owner role resolves to its own workspace and primary role', () => {
  const r = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['customer', 'shop_owner'] });
  assert.deepEqual(r.authorizedRoles, ['shop_owner']);
  assert.equal(r.primaryRole, 'shop_owner'); assert.equal(r.isAdmin, false);
  assert.deepEqual(normalizeAuthorizedRoles({ ...base, platformRoleIds: ['shop_owner'] }).authorizedRoles, ['shop_owner']);
});

test('a shop_owner role never grants manufacturer, supplier or admin access, and those roles still win', () => {
  const r = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['shop_owner'] });
  for (const forbidden of ['manufacturer', 'supplier', 'verification_admin']) assert.equal(r.authorizedRoles.includes(forbidden as any), false);
  const both = normalizeAuthorizedRoles({ ...base, platformRoleIds: ['shop_owner', 'manufacturer'] });
  assert.equal(both.primaryRole, 'manufacturer');
  assert.equal(normalizeAuthorizedRoles({ ...base, platformRoleIds: ['shop_owner', 'unknown_role'] }).authorizedRoles.includes('unknown_role' as any), false);
});
