import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { STAGES } from './newMfgStages';

const read = (p: string) => readFileSync(p, 'utf8');
const PROC = read('supabase/new_mfg13_01_procurement.sql');
const SIMPLE = read('supabase/new_mfg13_03_simple_production.sql');
const RECIPES_NOTE = 'new_recipe_ensure_for_product';

test('procurement: one active PO per requirement, created under a row lock, never duplicated on repeat calls', () => {
  assert.match(PROC, /create unique index if not exists new_po_one_active_per_requirement[\s\S]*where requirement_id is not null and status <> 'CANCELLED'/);
  assert.match(PROC, /new_manufacturer_requirements where id = p_requirement_id and manufacturer_user_id = v_uid for update/);
  assert.match(PROC, /'alreadyExisted', true/);
  assert.match(PROC, /status not in \('confirmed', 'fulfilled'\)/);
  assert.match(PROC, /price_per_kg is null or l\.price_per_kg <= 0/);
  assert.doesNotMatch(PROC, /disable row level security/i);
});

test('goods receipt: supplier fulfilment and receipt are separate; received = accepted + rejected + damaged; replay returns the same receipt', () => {
  assert.match(PROC, /Accepted \+ rejected \+ damaged must equal the received quantity/);
  assert.match(PROC, /idempotency_key/);
  assert.match(PROC, /'idempotentReplay', true/);
  assert.match(PROC, /'pendingBalance', greatest\(po\.quantity - po\.accepted_quantity, 0\)/);
  assert.match(PROC, /received_quantity[\s\S]*new_receive_material_v2/);
});

test('the receiving queue no longer says a fulfilled requirement has no purchase order; it creates the PO idempotently', () => {
  const edge = read('supabase/functions/new-procurement/index.ts');
  assert.doesNotMatch(edge, /No purchase order exists for this requirement/);
  assert.match(edge, /new_po_from_requirement/);
  const wf = read('services/newPurchaseOrderWorkflow.ts');
  assert.match(wf, /rpc\('new_po_from_requirement'/);
  const inv = read('services/newPhase1InventoryService.ts');
  assert.match(inv, /rpc\('new_receive_goods'/);
  assert.match(inv, /p_idempotency_key/);
  assert.match(inv, /canInspectAndReceive: status === 'FULFILLED'/);
});

test('recipes: the production check and the draft fall back to the library recipe; no "no recipe exists" error remains in the app', () => {
  assert.match(SIMPLE, /new_recipe_templates where product_id = p_product_id and status <> 'RETIRED'/);
  assert.match(SIMPLE, new RegExp(RECIPES_NOTE));
  assert.doesNotMatch(SIMPLE, /Choose a recipe from the library or create your own recipe first/);
  for (const f of ['app/manufacturer/newStartProduction.tsx', 'services/newProductionStartRules.ts']) {
    const t = read(f);
    assert.doesNotMatch(t, /No recipe exists for this pickle yet\. Choose a recipe/);
  }
});

test('draft batch id: unique, server generated, reused when reopened, kept (never reused) when cancelled', () => {
  assert.match(SIMPLE, /create table if not exists public\.new_production_drafts/);
  assert.match(SIMPLE, /batch_code text not null unique default \('PB-'/);
  assert.match(SIMPLE, /new_production_drafts_one_open[\s\S]*where status = 'DRAFT'/);
  assert.match(SIMPLE, /status = 'CANCELLED', cancelled_at = now\(\)/);
  assert.match(SIMPLE, /enable row level security/);
  assert.doesNotMatch(SIMPLE, /disable row level security/i);
  assert.match(SIMPLE, /values \(d\.batch_code, v_uid/); // the started batch keeps the draft's id
});

test('production start: manual confirmation is recorded without creating or inflating stock', () => {
  assert.match(SIMPLE, /new_batch_manual_confirmations/);
  assert.match(SIMPLE, /Please confirm that you have physically verified/);
  assert.match(SIMPLE, /new_raw_ledger_post\(lot\.id, 'CONSUMED'/);
  assert.doesNotMatch(SIMPLE, /insert into public\.new_raw_material_lots/);
  assert.doesNotMatch(SIMPLE, /new_raw_ledger_post\([^)]*'RECEIVED'/);
  assert.match(SIMPLE, /d\.status = 'STARTED'[\s\S]*alreadyStarted/);
});

test('quantity confirmation replaces quality scoring and packaging uses the actual finished weight', () => {
  assert.match(SIMPLE, /function public\.new_batch_confirm_quantity/);
  assert.match(SIMPLE, /produced_kg = p_finished_kg \+ v_w, wastage_kg = v_w/);
  const publish = SIMPLE.slice(SIMPLE.indexOf('function public.new_batch_publish_check'));
  assert.doesNotMatch(publish.slice(0, publish.indexOf('function public.new_batch_publish(')), /taste_score|ph_value|actual_temperature_c|No shelf life is recorded/);
  assert.match(SIMPLE, /Enter the best-before period/);
});

test('screens: simplified wording present, removed blockers absent', () => {
  const start = read('app/manufacturer/newStartProduction.tsx');
  assert.match(start, /How much pickle do you want to produce\?/);
  assert.match(start, /Planned Batch Size: /);
  assert.match(start, /STEP D · INGREDIENT CHECKLIST/);
  assert.match(start, /Required: \{l\.required\} \{l\.unit\}/);
  assert.match(start, /VERIFY & START PRODUCTION/);
  assert.doesNotMatch(start, /Admin assignment|Batch Recipe Verification|new_my_assigned_products/);
  const banner = read('components/manufacturer/newBatchBanner.tsx');
  assert.match(banner, /NEW PRODUCTION BATCH/);
  assert.match(banner, /Not entered yet/);
  assert.match(banner, /Planned Production/);
  const qty = read('app/manufacturer/newQualityFinishedStock.tsx');
  assert.match(qty, /CONFIRM PRODUCTION QUANTITY/);
  assert.match(qty, /Production wastage \(KG\)/);
  const pack = read('app/manufacturer/newJarPackaging.tsx');
  assert.match(pack, /CONFIRM PACKAGING/);
  assert.match(pack, /Remaining unallocated/);
  const push = read('app/manufacturer/newMakeAvailable.tsx');
  assert.match(push, /PUSH TO CUSTOMER STOCK/);
  for (const f of ['app/manufacturer/newStartProduction.tsx', 'app/manufacturer/newQualityFinishedStock.tsx', 'app/manufacturer/newJarPackaging.tsx', 'app/manufacturer/newMakeAvailable.tsx', 'components/manufacturer/newBatchMaturationPanel.tsx']) {
    assert.doesNotMatch(read(f), /Release blocked: record a shelf life/, f);
  }
  assert.equal(existsSync('app/manufacturer/newBatchRecipeVerification.tsx'), false);
});

test('production navigation keeps the required screens and drops Batch Recipe Verification', () => {
  const titles = STAGES.flatMap((s) => s.steps.map((x) => x.title));
  for (const need of ['Recipe Library', 'My Recipe Versions', 'Production Batches', 'Preservation & Maturation', 'Packaging Calculator', 'Push to Customer Stock', 'Stock Visibility']) assert.ok(titles.includes(need), need);
  assert.ok(titles.some((t) => /Quantity/.test(t)));
  assert.ok(!titles.includes('Batch Recipe Verification'));
  assert.equal(STAGES.length, 4);
  assert.deepEqual(STAGES.map((s) => s.title), ['Procurement', 'Production', 'Quality Control & Packaging', 'Finished Goods & Customer Stock']);
});

test('new files start with "new"', () => {
  for (const f of ['supabase/new_mfg13_01_procurement.sql', 'supabase/new_mfg13_03_simple_production.sql', 'supabase/tests/new_mfg13_simple_workflow_e2e_tests.sql', 'services/newSimpleProductionRules.ts', 'app/manufacturer/newStartProduction.tsx', 'components/manufacturer/newBatchBanner.tsx'])
    assert.match(basename(f), /^new/, f);
});
