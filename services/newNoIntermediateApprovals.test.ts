import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { classifySupplierOrder } from './newSupplierOpsRules';

// Guards the "no intermediate stage approvals" rule for the supplier -> manufacturer workflow.
// Security / payment / assignment / lab-validation / final QC checks must stay; stage-to-stage sign-offs must not return.

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const MIGRATION = read('supabase/new_mfg8_no_intermediate_approvals.sql');

test('supplier "accept order" gate is gone: the system accepts a PO once it is CONFIRMED (payment verified / credit granted)', () => {
  assert.match(MIGRATION, /new_po_auto_accept/);
  assert.match(MIGRATION, /new\.status = 'CONFIRMED' and new\.supplier_confirmed_at is null/);
  assert.match(MIGRATION, /create trigger new_po_auto_accept_trg before insert or update on public\.new_purchase_orders/);
  assert.doesNotMatch(read('app/supplier/newSupplierOrderDetail.tsx'), /Accept order for fulfilment|confirmPurchaseOrder/);
  assert.doesNotMatch(read('app/supplier/(tabs)/orders.tsx'), /title="Accept order"|confirmPurchaseOrder/);
  assert.doesNotMatch(read('services/newSupplierOpsService.ts'), /confirmPurchaseOrder|new_supplier_confirm_po/);
  assert.doesNotMatch(read('app/supplier/(tabs)/deliveries.tsx'), /p\.supplierConfirmedAt &&/);
});

test('a CONFIRMED PO is immediately actionable for the supplier (no NEW/approval bucket)', () => {
  assert.equal(classifySupplierOrder({ status: 'CONFIRMED' }), 'CONFIRMED');
  assert.equal(classifySupplierOrder({ status: 'AWAITING_PAYMENT' }), 'NEW');
  assert.equal(classifySupplierOrder({ status: 'CONFIRMED' }, [{ stage: 'PREPARING', quantity: 5 }]), 'PREPARING');
});

test('maturation completes automatically; the manual "Mark maturation complete" step is gone from the UI', () => {
  const panel = read('components/manufacturer/newBatchMaturationPanel.tsx');
  assert.doesNotMatch(panel, /Mark maturation complete|completeMaturation/);
  const qc = read('app/manufacturer/newQualityFinishedStock.tsx');
  assert.doesNotMatch(qc, /Send to QC|handleReadyForQc|observation sign-off/);
  // the mandatory final quality check + release confirmation on the QC screen stays
  assert.match(qc, /Approve & Release Finished Stock/);
  assert.match(MIGRATION, /new_preservation_try_complete\(p\.batch_id, v_uid/);
  assert.match(MIGRATION, /new_preservation_autocomplete_due/);
  assert.match(MIGRATION, /cron\.schedule\('new-preservation-autocomplete'/);
  // the mandatory evidence stays: at least one inspection and the maturity date
  assert.match(MIGRATION, /if v_obs < 1 or p_actor is null then return false/);
  assert.match(MIGRATION, /current_date < b\.eligible_date then return false/);
  // system-only functions are not callable by users
  assert.match(MIGRATION, /revoke all on function public\.new_preservation_try_complete\(uuid, uuid, text\) from public, anon, authenticated/);
  assert.match(MIGRATION, /revoke all on function public\.new_preservation_autocomplete_due\(\) from public, anon, authenticated/);
});

test('verified library recipe is selected without submit/review but keeps assignment, lab-evidence and manufacturer checks', () => {
  assert.match(MIGRATION, /create or replace function public\.new_recipe_use_verified_template/);
  assert.match(MIGRATION, /is_approved_manufacturer\(\)/);
  assert.match(MIGRATION, /t\.status <> 'VERIFIED'/);
  assert.match(MIGRATION, /new_product_manufacturer_map m where m\.product_id = t\.product_id and m\.manufacturer_id = v_uid/);
  assert.match(MIGRATION, /no lab-validation evidence/);
  assert.match(MIGRATION, /insert into public\.new_recipe_snapshots/);
  assert.match(MIGRATION, /revoke all on function public\.new_recipe_use_verified_template\(uuid\) from public, anon/);
  const svc = read('services/newRecipeTemplateService.ts');
  assert.match(svc, /new_recipe_use_verified_template/);
  const screen = read('app/manufacturer/newRecipeTemplateDetails.tsx');
  assert.match(screen, /Use this verified recipe/);
  // unverified / customised recipes still go through the existing admin review (food-safety), not removed
  assert.match(screen, /administrator review/);
});

test('production check no longer tells the manufacturer to wait for an approval', () => {
  const m = MIGRATION.slice(MIGRATION.indexOf('new_production_check'));
  assert.match(m, /Select a verified recipe from the recipe library first/);
  assert.doesNotMatch(m, /Submit the recipe for approval|Ask the administrator to re-approve/);
});

test('the migration introduces no approval-waiting status values', () => {
  assert.doesNotMatch(MIGRATION, /PENDING_APPROVAL|APPROVAL_REQUIRED|AWAITING_APPROVAL/);
});

test('no Express/Node backend and no service-role key were introduced by this change', () => {
  for (const f of [
    'services/newRecipeTemplateService.ts',
    'services/newSupplierOpsService.ts',
    'components/manufacturer/newBatchMaturationPanel.tsx',
    'app/manufacturer/newRecipeTemplateDetails.tsx',
  ]) {
    assert.doesNotMatch(read(f), /service_role|SERVICE_ROLE|RAZORPAY_KEY_SECRET|express\(/i, f);
  }
});

test('new files start with "new"', () => {
  for (const f of [
    'supabase/new_mfg8_no_intermediate_approvals.sql',
    'supabase/tests/new_mfg8_no_approval_e2e_tests.sql',
    'services/newNoIntermediateApprovals.test.ts',
  ]) assert.match(path.basename(f), /^new/);
});
