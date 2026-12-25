import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computePackingPlan, formatGramsAsKg, parseJarCount, parseKgToGrams } from './newJarPackagingRules';

describe('jar packaging arithmetic (integer grams)', () => {
  it('30 kg alternatives are separate plans', () => {
    assert.equal(computePackingPlan('30', { '1000': '30' }).remainingGrams, 0);
    assert.equal(computePackingPlan('30', { '500': '60' }).remainingGrams, 0);
    assert.equal(computePackingPlan('30', { '100': '300' }).remainingGrams, 0);
    // "10 x 1 kg" alone leaves 20 kg unpacked (alternatives are not combined)
    assert.equal(computePackingPlan('30', { '1000': '10' }).remainingGrams, 20000);
  });
  it('mixed sizes are summed: 10x100g + 4x250g + 2x500g + 1x1kg = 4.000 kg', () => {
    const p = computePackingPlan('9', { '100': '10', '250': '4', '500': '2', '1000': '1' });
    assert.equal(p.packedGrams, 4000);
    assert.equal(formatGramsAsKg(p.packedGrams), '4.000');
    assert.equal(formatGramsAsKg(p.remainingGrams!), '5.000');
    assert.equal(p.totalJars, 17);
  });
  it('no floating point drift: 3 x 100 g is exactly 0.300 kg; 333 x 100 g is 33.300 kg', () => {
    assert.equal(formatGramsAsKg(computePackingPlan('1', { '100': '3' }).packedGrams), '0.300');
    assert.equal(formatGramsAsKg(computePackingPlan('50', { '100': '333' }).packedGrams), '33.300');
  });
  it('packed cannot exceed finished', () => {
    const p = computePackingPlan('9', { '1000': '10' });
    assert.equal(p.ok, false);
    assert.match(p.errors.join(' '), /exceeds the finished quantity by 1\.000 kg/);
  });
  it('whole-number jars only, no negatives, no decimals, no text', () => {
    assert.equal(parseJarCount('2.5', '500 g').ok, false);
    assert.equal(parseJarCount('-1', '500 g').ok, false);
    assert.equal(parseJarCount('two', '500 g').ok, false);
    assert.deepEqual(parseJarCount('', '500 g'), { ok: true, value: 0 });
  });
  it('finished kg: up to 3 decimals, never rounded', () => {
    assert.deepEqual(parseKgToGrams('9.125'), { ok: true, grams: 9125 });
    assert.deepEqual(parseKgToGrams('9.5'), { ok: true, grams: 9500 });
    const bad = parseKgToGrams('8.9999');
    assert.equal(bad.ok, false);
    assert.equal(parseKgToGrams('0').ok, false);
    assert.equal(parseKgToGrams('').ok, false);
  });
  it('respects the produced-minus-wastage cap', () => {
    const p = computePackingPlan('9.5', { '1000': '5' }, 9000);
    assert.equal(p.ok, false);
    assert.match(p.errors.join(' '), /cannot exceed produced minus wastage \(9\.000 kg\)/);
  });
  it('requires at least one jar', () => {
    const p = computePackingPlan('9', {});
    assert.equal(p.ok, false);
    assert.match(p.errors[0], /at least one jar/);
  });
});
