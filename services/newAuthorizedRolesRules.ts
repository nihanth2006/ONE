// Pure role resolution for an authenticated account. Roles come ONLY from server-side assignments (platform_user_roles via get_my_auth_context);
// profile metadata and client-editable columns are never trusted. Kept free of React / Supabase imports so it is unit-tested directly.
import type { Role } from '@/types';

export type PrimaryRole = 'customer' | 'supplier' | 'manufacturer' | 'admin' | 'shop_owner';

export function normalizeAuthorizedRoles(input: {
  platformRoleIds: string[];
  isAdminFromAdminUsers: boolean;
  isSuperAdminFromRpc?: boolean;
  isVerificationAdminFromRpc?: boolean;
  profileRole?: string | null;
  hasManufacturerProfile: boolean;
  hasSupplierProfile: boolean;
}): {
  authorizedRoles: Role[];
  isAdmin: boolean;
  isSuperAdmin: boolean;
  primaryRole: PrimaryRole;
} {
  const roleSet = new Set<Role>();
  // Admin rights come ONLY from server-side role assignments (get_my_auth_context /
  // platform_user_roles). Profile metadata and client-editable columns are never trusted.
  let isSuperAdmin = Boolean(input.isSuperAdminFromRpc);
  let isAdmin = isSuperAdmin || Boolean(input.isVerificationAdminFromRpc);

  for (const r of input.platformRoleIds) {
    if (r === 'super_admin' || r === 'verification_admin') {
      roleSet.add('verification_admin');
      isAdmin = true;
      if (r === 'super_admin') isSuperAdmin = true;
    } else if (r === 'manufacturer') {
      roleSet.add('manufacturer');
    } else if (r === 'supplier') {
      roleSet.add('supplier');
    } else if (r === 'shop_owner') {
      roleSet.add('shop_owner');
    } else if (r === 'customer') {
      roleSet.add('customer');
    }
  }

  if (isAdmin || isSuperAdmin) {
    roleSet.add('verification_admin');
  }
  if (input.hasManufacturerProfile) {
    roleSet.add('manufacturer');
  }
  if (input.hasSupplierProfile) {
    roleSet.add('supplier');
  }

  // Super Admin / Verification Admin accounts must see ONLY the Admin workspace
  // and must never have customer workspace or multiple workspace selectors.
  if (isAdmin || isSuperAdmin) {
    roleSet.clear();
    roleSet.add('verification_admin');
  }

  // Supplier and Manufacturer accounts must never retain the default customer role
  // or be routed into a multi-workspace selector with Customer Pantry.
  if (roleSet.has('manufacturer') || roleSet.has('supplier')) {
    roleSet.delete('customer');
  }
  // Shop Owners have their own workspace and do not keep the default customer role either (an administrator, manufacturer or supplier role wins over it).
  if (roleSet.has('shop_owner') && !isAdmin && !isSuperAdmin) {
    roleSet.delete('customer');
  }

  // Only pure customer accounts (no admin, supplier, or manufacturer role) get customer access.
  if (!isAdmin && !isSuperAdmin && !roleSet.has('manufacturer') && !roleSet.has('supplier') && !roleSet.has('shop_owner')) {
    roleSet.add('customer');
  }

  const ordered: Role[] = [];
  for (const candidate of ['verification_admin', 'manufacturer', 'supplier', 'shop_owner', 'customer'] as Role[]) {
    if (roleSet.has(candidate)) ordered.push(candidate);
  }

  let primaryRole: PrimaryRole = 'customer';
  if (isAdmin) primaryRole = 'admin';
  else if (ordered.includes('manufacturer')) primaryRole = 'manufacturer';
  else if (ordered.includes('supplier')) primaryRole = 'supplier';
  else if (ordered.includes('shop_owner')) primaryRole = 'shop_owner';

  return {
    authorizedRoles: ordered,
    isAdmin,
    isSuperAdmin,
    primaryRole,
  };
}

