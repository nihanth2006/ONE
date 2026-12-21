import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BrandPalette,
  FreshMintTheme,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
  ZoneGradients,
} from '../constants/newTheme';
import { Glossy } from '../constants/newGlossyTheme';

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

test('Glossy White & Orange brand tokens match the specification', () => {
  assert.equal(Glossy.white, '#FFFFFF');
  assert.equal(Glossy.orange, '#FF7900');
  assert.equal(Glossy.text, '#17232D');
  assert.equal(Glossy.textSecondary, '#64748B');
  assert.equal(Glossy.border, '#EAEAEA');
  assert.equal(Glossy.surface, '#F8F9FA');
  assert.equal(BrandPalette.emerald, '#FF7900');
  assert.equal(BrandPalette.darkText, '#17232D');
  assert.equal(BrandPalette.canvasBg, '#FFFFFF');
  assert.equal(PRIMARY_CREAM, '#FFFFFF');
  assert.equal(PRIMARY_FOREST, '#FF7900');
  assert.equal(PRIMARY_MINT, Glossy.orangeTint);
  assert.equal(PRIMARY_LIGHT_MINT, Glossy.orangeSoft);
});

test('every hex token in BrandPalette and ZoneGradients is white, a neutral, or orange-family (no blue/purple/green/red/yellow)', () => {
  const colours = [
    ...Object.values(BrandPalette), ...Object.values(FreshMintTheme),
    ...Object.values(ZoneGradients).flat(),
  ].filter((v): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v));
  assert.ok(colours.length > 40);
  for (const c of colours) {
    const { h, s } = hue(c);
    // The four neutrals named by the spec are slate-tinted but are text/border/surface colours, not brand hues.
    const specNeutral = ['#17232D', '#64748B', '#EAEAEA', '#F8F9FA'].includes(c.toUpperCase());
    const neutral = s < 0.2 || specNeutral;
    const orangeFamily = h >= 20 && h <= 35; // #FF7900 is ~28.5°
    assert.ok(neutral || orangeFamily, `${c} is neither neutral nor orange-family (hue ${h.toFixed(0)}, sat ${s.toFixed(2)})`);
  }
});

test('ZoneGradients contain only white and orange tones', () => {
  for (const c of Object.values(ZoneGradients).flat()) {
    assert.match(c, /^#(FFFFFF|FFFBF7|FFF4EA|FFE4CC|F8F9FA|FF7900|E56A00)$/i, `unexpected ${c}`);
  }
});

test('Primary text meets AAA; orange TEXT and secondary text meet AA', () => {
  assert.ok(contrastRatio(Glossy.text, Glossy.white) >= 7);
  assert.ok(contrastRatio(Glossy.text, Glossy.orangeSoft) >= 7);
  assert.ok(contrastRatio(Glossy.textSecondary, Glossy.white) >= 4.5);
  assert.ok(contrastRatio(Glossy.orangeText, Glossy.white) >= 4.5);
  assert.ok(contrastRatio(Glossy.orangeText, Glossy.orangeSoft) >= 4.5);
  assert.ok(contrastRatio(Glossy.text, Glossy.orange) >= 4.5, 'dark label on brand orange');
  assert.ok(contrastRatio(FreshMintTheme.forestMutedText, Glossy.white) >= 4.5);
});

test('Known limit (documented, not hidden): white on brand orange is below WCAG AA for body text', () => {
  const onBrand = contrastRatio('#FFFFFF', Glossy.orange);
  const onHover = contrastRatio('#FFFFFF', Glossy.orangeHover);
  assert.ok(onBrand < 3, `white on #FF7900 measured ${onBrand.toFixed(2)}:1`);
  assert.ok(onHover >= 3, `white on #E56A00 measured ${onHover.toFixed(2)}:1 (AA for large/bold text)`);
});
