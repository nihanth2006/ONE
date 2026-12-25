import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getJarBubbles, getJarChunkLayout } from './newJarChunkLayout';
import { EXACT_56_PICKLE_NAMES } from './exploreCarouselEngine';

describe('per-product jar contents', () => {
  it('is deterministic for a product and bounded inside the jar', () => {
    const a = getJarChunkLayout('prod-magaya');
    const b = getJarChunkLayout('prod-magaya');
    assert.deepEqual(a, b);
    assert.equal(a.length, 20);
    for (const c of a) {
      assert.ok(c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1);
      assert.ok(c.w > 0 && c.h > 0);
    }
    assert.deepEqual(getJarBubbles('prod-magaya'), getJarBubbles('prod-magaya'));
  });
  it('gives each of the 56 products its own arrangement', () => {
    const sigs = new Set(EXACT_56_PICKLE_NAMES.map((n) => JSON.stringify(getJarChunkLayout(n))));
    assert.equal(sigs.size, EXACT_56_PICKLE_NAMES.length);
    assert.equal(EXACT_56_PICKLE_NAMES.length, 56);
  });
});
