import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLASS_GRADIENTS,
  GLASS_PALETTE,
  UltraGlass,
} from '../constants/newGlassSystem';
import {
  BrandPalette,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
} from '../constants/newTheme';

test('GLASS_PALETTE anchors to the white & orange tokens', () => {
  assert.equal(GLASS_PALETTE.mint, PRIMARY_MINT);
  assert.equal(GLASS_PALETTE.forest, PRIMARY_FOREST);
  assert.equal(GLASS_PALETTE.cream, PRIMARY_CREAM);
  assert.equal(GLASS_PALETTE.lightMint, PRIMARY_LIGHT_MINT);
  assert.equal(GLASS_PALETTE.darkForestGlassBg, BrandPalette.emerald);
  assert.equal(PRIMARY_CREAM, '#FFFFFF');
});

test('GLASS_GRADIENTS use only white and the brand greens', () => {
  assert.equal(GLASS_GRADIENTS.primaryButton[0], '#0E8330');
  assert.equal(GLASS_GRADIENTS.primaryButton[1], '#087B2E');
  assert.equal(GLASS_GRADIENTS.darkForestHeader[0], '#FFFFFF');
  assert.equal(GLASS_GRADIENTS.ambientCanvas[0], '#F1FBEA');
  const all = [
    ...GLASS_GRADIENTS.primaryButton, ...GLASS_GRADIENTS.activeNavPill, ...GLASS_GRADIENTS.ambientCanvas,
    ...GLASS_GRADIENTS.darkForestHeader, ...GLASS_GRADIENTS.purpleCapsule,
  ];
  for (const c of all) assert.match(c, /^#(FFFFFF|F1FBEA|F8FDF4|E8F7DE|DDF5D0|087B2E|198C32|0E8330|075B25)$/i, `unexpected gradient colour ${c}`);
});

test('UltraGlass factory helpers are callable for every frosted surface tier', () => {
  assert.equal(typeof UltraGlass.card, 'function');
  assert.equal(typeof UltraGlass.elevated, 'function');
  assert.equal(typeof UltraGlass.darkForest, 'function');
  assert.equal(typeof UltraGlass.capsule, 'function');
  assert.equal(typeof UltraGlass.activeNavPill, 'function');
  assert.equal(typeof UltraGlass.input, 'function');
  assert.equal(typeof UltraGlass.buttonPrimary, 'function');
  assert.equal(typeof UltraGlass.buttonSecondary, 'function');
  assert.equal(typeof UltraGlass.pill, 'function');
  assert.equal(typeof UltraGlass.avatarGlow, 'function');
});
