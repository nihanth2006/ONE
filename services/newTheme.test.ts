import test from 'node:test';
import assert from 'node:assert/strict';
import { BrandPalette, FreshMintTheme, PRIMARY_CREAM, PRIMARY_FOREST, PRIMARY_LIGHT_MINT, PRIMARY_MINT, ZoneGradients } from '../constants/newTheme';
import { Glossy } from '../constants/newGlossyTheme';
import { BrandColors, BrandGradients, BrandLayout } from '../constants/newBrandDesign';

function hexToRgb(hex: string): [number, number, number] {
  const num = parseInt(hex.replace('#', ''), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}
function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(fg: string, bg: string): number {
  const [a, b] = [relativeLuminance(fg), relativeLuminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
function hue(hex: string): { h: number; s: number } {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const l = (max + min) / 2;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: ((h * 60) + 360) % 360, s };
}

test('brand design tokens match the specification', () => {
  assert.equal(BrandColors.deepGreen, '#075B25');
  assert.equal(BrandColors.brandGreen, '#087B2E');
  assert.equal(BrandColors.freshGreen, '#198C32');
  assert.equal(BrandColors.lightGreen, '#DDF5D0');
  assert.equal(BrandColors.softMint, '#F1FBEA');
  assert.equal(BrandColors.white, '#FFFFFF');
  assert.equal(BrandColors.darkText, '#173B22');
  assert.deepEqual([...BrandGradients.header], ['#075B25', '#087B2E', '#198C32']);
  assert.equal(BrandLayout.navAnimationMs >= 250 && BrandLayout.navAnimationMs <= 350, true);
});

test('legacy token names resolve to the brand greens', () => {
  assert.equal(Glossy.white, '#FFFFFF');
  assert.equal(Glossy.orange, '#087B2E');
  assert.equal(Glossy.orangeHover, '#075B25');
  assert.equal(Glossy.orangeTint, '#DDF5D0');
  assert.equal(Glossy.orangeSoft, '#F1FBEA');
  assert.equal(Glossy.text, '#173B22');
  assert.equal(BrandPalette.emerald, '#087B2E');
  assert.equal(BrandPalette.darkText, '#173B22');
  assert.equal(BrandPalette.canvasBg, '#F1FBEA');
  assert.equal(PRIMARY_CREAM, '#FFFFFF');
  assert.equal(PRIMARY_FOREST, '#087B2E');
  assert.equal(PRIMARY_MINT, '#DDF5D0');
  assert.equal(PRIMARY_LIGHT_MINT, '#F1FBEA');
});

test('no purple, blue or orange brand colours remain in the palette or gradients', () => {
  const statusOnly = new Set(['warning', 'amberText', 'amberBg', 'amberBorder', 'danger', 'dangerDark', 'dangerBg', 'dangerSoft', 'dangerBorder']);
  const entries = [
    ...Object.entries(BrandPalette).filter(([k]) => !statusOnly.has(k)),
    ...Object.entries(FreshMintTheme),
    ...Object.entries(ZoneGradients).flatMap(([, v]) => v.map((c) => ['gradient', c] as [string, string])),
  ].filter(([, v]) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v as string)) as [string, string][];
  assert.ok(entries.length > 40);
  for (const [name, c] of entries) {
    const { h, s } = hue(c);
    const neutral = s < 0.2;
    const greenFamily = h >= 90 && h <= 150;
    assert.ok(neutral || greenFamily, `${name}=${c} is neither neutral nor green (hue ${h.toFixed(0)}, sat ${s.toFixed(2)})`);
  }
});

test('status colours exist only as real business status tokens (red / amber)', () => {
  assert.equal(BrandPalette.danger, '#B3261E');
  assert.equal(BrandPalette.amberText, '#8A5A00');
  assert.ok(contrastRatio(BrandPalette.danger, BrandPalette.dangerBg) >= 4.5);
  assert.ok(contrastRatio(BrandPalette.amberText, BrandPalette.amberBg) >= 4.5);
});

test('text and button contrast meets WCAG AA (measured)', () => {
  assert.ok(contrastRatio(Glossy.text, Glossy.white) >= 7, 'dark text on white');
  assert.ok(contrastRatio(Glossy.text, '#F1FBEA') >= 7, 'dark text on soft mint');
  assert.ok(contrastRatio(Glossy.textSecondary, Glossy.white) >= 4.5, 'secondary text');
  assert.ok(contrastRatio(Glossy.textSecondary, '#F1FBEA') >= 4.5, 'secondary text on mint');
  assert.ok(contrastRatio('#FFFFFF', BrandColors.brandGreen) >= 4.5, 'white label on brand green button');
  assert.ok(contrastRatio('#FFFFFF', BrandColors.deepGreen) >= 7, 'white on deep green header');
  assert.ok(contrastRatio('#FFFFFF', BrandColors.freshGreen) >= 3.8, 'white on fresh green header end (large/bold text)');
  assert.ok(contrastRatio(BrandColors.brandGreen, BrandColors.lightGreen) >= 3.5, 'active icon on light green');
  assert.ok(contrastRatio(FreshMintTheme.forestMutedText, Glossy.white) >= 4.5);
});
