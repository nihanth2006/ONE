import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_DEFINITIONS, buildSections, nextActionSection } from './newManufacturerSectionsRules';

describe('12-section manufacturer workflow', () => {
  it('has exactly the 12 required sections in order, with unique routes', () => {
    assert.equal(SECTION_DEFINITIONS.length, 12);
    assert.deepEqual(SECTION_DEFINITIONS.map((s) => s.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.deepEqual(SECTION_DEFINITIONS.map((s) => s.title), [
      'Procurement & Supplier Requests', 'Business Chat & Payments', 'Live Deliveries', 'Material Receiving', 'Raw Material Inventory', 'Recipe Library',
      'Production Management', 'Preservation & Maturation', 'Quality & Quantity Recording', 'Packaging Calculator', 'Manufacturer History & Reports', 'Finished Goods Availability',
    ]);
    assert.equal(new Set(SECTION_DEFINITIONS.map((s) => s.route)).size, 12);
  });
  it('shows zeros (not sample data) when there is no data', () => {
    const s = buildSections(null);
    assert.ok(s.every((x) => x.count === 0 && !x.needsAction));
    assert.equal(nextActionSection(s), null);
  });
  it('maps real dashboard counts onto sections', () => {
    const s = buildSections({ pendingRequests: 2, pendingPayments: 1, awaitingReceiving: 3, qcPending: 4, totalBatches: 9, rawMaterialsInStock: 7, batches: { IN_PRODUCTION: 5, MATURING: 6 }, purchaseOrders: { DISPATCHED: 8 } },
      { recipeTemplatesCount: 56, packagingPendingCount: 2, readyToPublishCount: 1 });
    const by = Object.fromEntries(s.map((x) => [x.id, x.count]));
    assert.deepEqual(by, { procurement: 2, chat_payments: 1, deliveries: 8, receiving: 3, raw_inventory: 7, recipe_library: 56, production: 5, preservation: 6, quality: 4, packaging: 2, history_reports: 9, finished_goods: 1 });
  });
  it('points to the furthest-along section that has work waiting', () => {
    const s = buildSections({ qcPending: 1, awaitingReceiving: 1 }, { readyToPublishCount: 1 });
    assert.equal(nextActionSection(s)?.id, 'finished_goods');
  });
});

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

describe('old seven-step workflow is removed (not hidden)', () => {
  const root = join(__dirname, '..');
  it('old workflow files no longer exist', () => {
    for (const f of ['app/manufacturer/(tabs)/newWorkflow.tsx', 'services/newManufacturerWorkflowRules.ts', 'services/newManufacturerWorkflowService.ts', 'components/manufacturer/newWorkflowStepChrome.tsx']) {
      assert.equal(existsSync(join(root, f)), false, f);
    }
  });
  it('no manufacturer screen still mentions the seven-step flow or its step banners', () => {
    const files = [...readdirSync(join(root, 'app/manufacturer')).filter((n) => n.endsWith('.tsx')).map((n) => join('app/manufacturer', n)), 'app/manufacturer/(tabs)/index.tsx', 'components/common/TopBar.tsx'];
    for (const f of files) {
      const t = readFileSync(join(root, f), 'utf8');
      assert.doesNotMatch(t, /7-Step|7 Workflow|STEP \d OF 7|NewWorkflowStep|newManufacturerWorkflow/i, f);
    }
  });
});
