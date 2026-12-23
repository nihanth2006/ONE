import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('Toast tone handling & Manufacturer product mapping authorization', () => {
  it('store supports toastTone with error/info/success and ToastBanner renders distinct icons', () => {
    const store = read('store/useAppStore.ts');
    assert.equal(store.includes("toastTone: 'success' | 'error' | 'info'"), true);
    assert.equal(store.includes("showToast: (message: string, tone?: 'success' | 'error' | 'info') => void"), true);

    const banner = read('components/common/ToastBanner.tsx');
    assert.equal(banner.includes("'alert-circle'"), true);
    assert.equal(banner.includes("'information-circle'"), true);
    assert.equal(banner.includes("'checkmark-circle'"), true);
    assert.equal(banner.includes('toastTone'), true);
    assert.equal(banner.includes('#FFFFFF'), true); // error icon: white on charcoal
    assert.equal(banner.includes('#7BE08F'), true); // success icon: light brand green (readable on the dark toast)
  });

  it('manufacturer screens pass explicit error and success toast tones and have no admin assignment gate', () => {
    const verify = read('app/manufacturer/newBatchRecipeVerification.tsx');
    assert.match(verify, /showToast\(['"]Your production batch has been created successfully!['"],\s*'success'\)/);
    assert.match(verify, /showToast\((translated\.userMessage|firstIssue),\s*'error'\)/);
    assert.equal(verify.includes('translateProductionStartError'), true);
    assert.equal(verify.includes('Admin assignment required'), false);
    assert.equal(verify.includes('Administrator assignment required'), false);
    assert.equal(verify.includes('new_my_assigned_products'), false);

    const mapping = read('app/manufacturer/newAdminProductMapping.tsx');
    assert.match(mapping, /showToast\(okMsg,\s*'success'\)/);
    assert.match(mapping, /showToast\(msg,\s*'error'\)/);
    assert.equal(mapping.includes('Product ID: {r.productId}'), true);
  });

  it('newProductMappingService enforces exact trimmed IDs and zero fuzzy name matching', () => {
    const svc = read('services/newProductMappingService.ts');
    assert.equal(svc.includes("new_admin_assign_product"), true);
    assert.equal(svc.includes("new_admin_unassign_product"), true);
    assert.equal(svc.includes("if (!pid) throw new Error('Product ID is required.')"), true);
    assert.equal(svc.includes("if (!mid) throw new Error('Select an approved manufacturer.')"), true);
    assert.equal(svc.includes('.toLowerCase()'), false);
  });

  it('direct verify SQL allows any approved manufacturer to produce/QC without product assignment and allows nullable recipe references on preservation records', () => {
    const sql = read('supabase/new_start_production_direct_verify.sql');
    assert.equal(sql.includes('This product is not assigned to your manufacturing unit.'), false);
    assert.equal(sql.includes('new_mfg_manufacturer_info(v_uid)'), true);
    assert.equal(sql.includes('Only approved manufacturers can produce.'), true);
    assert.equal(sql.includes('Only approved manufacturers can inspect batches.'), true);
    assert.equal(sql.includes('b.manufacturer_user_id <> v_uid'), true);
    assert.match(sql, /alter table public\.new_batch_preservation[\s\S]*alter column recipe_id drop not null/i);
    assert.match(sql, /alter table public\.new_batch_preservation[\s\S]*alter column recipe_snapshot_id drop not null/i);
    assert.equal(sql.includes('or new.recipe_id is distinct from old.recipe_id'), true);
    assert.equal(sql.includes('or new.recipe_snapshot_id is distinct from old.recipe_snapshot_id'), true);
    assert.equal(sql.includes('if new.recipe_snapshot_id is not null then'), true);
  });

  it('mapping auth SQL test script covers open production for approved manufacturers plus strict role & cross-tenant isolation and rolls back cleanly', () => {
    const testSql = read('supabase/tests/new_direct_verify_mapping_auth_tests.sql');
    assert.equal(testSql.includes('assigned product: start production succeeds'), true);
    assert.equal(testSql.includes('unassigned product: start production succeeds without admin assignment'), true);
    assert.equal(testSql.includes('direct verify: preservation record created with nullable recipe fields'), true);
    assert.equal(testSql.includes('other manufacturer product: start production allowed for approved manufacturer'), true);
    assert.equal(testSql.includes('other manufacturer batch: QC inspect blocked'), true);
    assert.equal(testSql.includes('customer blocked from start production'), true);
    assert.equal(testSql.includes('supplier blocked from start production'), true);
    assert.equal(testSql.includes('attacker blocked from start production'), true);
    assert.equal(testSql.includes('anonymous blocked from start production'), true);
    assert.match(testSql, /rollback;\s*$/i);
  });
});
