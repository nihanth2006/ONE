import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkMoq, parseMoqInput } from './newMarketplaceMoqRules';

describe('marketplace MOQ', () => {
  it('blank = no minimum; valid numbers pass; bad input is refused, never rounded', () => {
    assert.deepEqual(parseMoqInput(''), { ok: true, value: null });
    assert.deepEqual(parseMoqInput(' 25 '), { ok: true, value: 25 });
    assert.deepEqual(parseMoqInput('12.5'), { ok: true, value: 12.5 });
    for (const bad of ['0', '-3', '1.2345', 'abc', '1e3']) assert.equal(parseMoqInput(bad).ok, false, bad);
  });
  it('requests below the minimum are refused with a clear reason; at or above pass; no MOQ passes', () => {
    assert.match(checkMoq(10, 50, 'Red Chilli')!, /Minimum order quantity for Red Chilli is 50 kg; you requested 10 kg/);
    assert.equal(checkMoq(50, 50), null);
    assert.equal(checkMoq(5, null), null);
  });
});
