import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, mapColorForDark, mapColorsArrayForDark, mapStyleForDark, mapStylePropForDark, parseColor } from './newThemeColorMapping';
import { DarkTheme } from '../constants/newThemePalette';

describe('dark-mode colour mapping', () => {
  it('white surfaces become the charcoal-green card, alpha preserved', () => {
    assert.equal(mapColorForDark('#FFFFFF', 'bg'), '#12231a');
    assert.equal(mapColorForDark('#fff', 'bg'), '#12231a');
    assert.equal(mapColorForDark('rgba(255,255,255,0.9)', 'bg'), 'rgba(18, 35, 26, 0.9)');
  });
  it('frosted white glass (0.4-0.7) becomes dark glass; faint overlays, white text and faint borders are untouched', () => {
    assert.equal(mapColorForDark('rgba(255, 255, 255, 0.62)', 'bg'), 'rgba(18, 35, 26, 0.85)');
    assert.equal(mapColorForDark('rgba(255,255,255,0.18)', 'bg'), 'rgba(255,255,255,0.18)');
    assert.equal(mapColorForDark('#FFFFFF', 'text'), '#FFFFFF');
    assert.equal(mapColorForDark('rgba(255,255,255,0.25)', 'border'), 'rgba(255,255,255,0.25)');
  });
  it('mint / light-green surfaces become near-black forest tones', () => {
    for (const c of ['#F1FBEA', '#F8FDF4', '#E8F7DE', '#DDF5D0', '#D5EBCB']) {
      const m = parseColor(mapColorForDark(c, 'bg'))!;
      assert.ok(m.r < 50 && m.g < 70 && m.b < 50, `${c} -> ${JSON.stringify(m)}`);
    }
  });
  it('brand fills and dark fills stay (buttons, badges, hero cards)', () => {
    for (const c of ['#087B2E', '#075B25', '#198C32', '#0E8330', '#B3261E']) assert.equal(mapColorForDark(c, 'bg'), c);
  });
  it('dark text becomes soft mint; secondary text and deep green lighten', () => {
    assert.equal(mapColorForDark('#173B22', 'text').toLowerCase(), DarkTheme.text.toLowerCase());
    assert.equal(mapColorForDark('#4F6A57', 'text').toLowerCase(), DarkTheme.textSecondary.toLowerCase());
    assert.equal(mapColorForDark('#075B25', 'text'), '#7BE08F');
    assert.equal(mapColorForDark('#000000', 'text')[0], '#');
    assert.ok(contrastRatio(mapColorForDark('#000000', 'text'), DarkTheme.card) > 12);
  });
  it('opaque white outlines become the subtle green border', () => {
    assert.equal(mapColorForDark('#FFFFFF', 'border').toLowerCase(), DarkTheme.border.toLowerCase());
    assert.equal(mapColorForDark('rgba(255,255,255,0.9)', 'border').toLowerCase(), DarkTheme.border.toLowerCase());
  });
  it('light borders become subtle green borders', () => {
    const m = parseColor(mapColorForDark('#D5EBCB', 'border'))!;
    assert.ok(m.g > m.r && m.g < 100);
  });
  it('real text/background pairs keep WCAG AA (4.5:1) in dark mode', () => {
    const pairs: Array<[string, string]> = [
      ['#173B22', '#FFFFFF'], ['#173B22', '#F1FBEA'], ['#4F6A57', '#FFFFFF'], ['#4F6A57', '#F1FBEA'],
      ['#075B25', '#DDF5D0'], ['#075B25', '#FFFFFF'], ['#087B2E', '#FFFFFF'], ['#B3261E', '#FDECEA'], ['#8A5A00', '#FFF4D6'],
    ];
    for (const [fg, bg] of pairs) {
      const r = contrastRatio(mapColorForDark(fg, 'text'), mapColorForDark(bg, 'bg'));
      assert.ok(r >= 4.5, `${fg} on ${bg} = ${r.toFixed(2)}`);
    }
  });
  it('maps style objects, arrays and press functions; keeps identity when nothing changes', () => {
    const plain = { padding: 4, backgroundColor: '#087B2E', color: '#FFFFFF' };
    assert.equal(mapStyleForDark(plain), plain);
    const card = { backgroundColor: '#FFFFFF', borderColor: '#D5EBCB', color: '#173B22', margin: 2 };
    const m: any = mapStyleForDark(card);
    assert.equal(m.backgroundColor, '#12231a');
    assert.equal(m.margin, 2);
    assert.equal(card.backgroundColor, '#FFFFFF'); // source untouched
    const arr: any = mapStyleForDark([null, false, card, [{ color: '#173B22' }]]);
    assert.equal(arr[2].backgroundColor, '#12231a');
    assert.equal(arr[3][0].color.toLowerCase(), '#eaf7e4');
    const fn: any = mapStylePropForDark((s: { pressed: boolean }) => (s.pressed ? card : null));
    assert.equal(fn({ pressed: true }).backgroundColor, '#12231a');
    assert.equal(fn({ pressed: false }), null);
  });
  it('dark text stays dark on a fill that stays light (amber badge), but not on a green fill', () => {
    const amber: any = mapStyleForDark({ backgroundColor: '#F5B301', color: '#4A2F00' });
    assert.equal(amber.backgroundColor, '#F5B301');
    assert.equal(amber.color, '#4A2F00');
    assert.ok(contrastRatio(amber.color, amber.backgroundColor) >= 4.5);
    const pastel: any = mapStyleForDark({ backgroundColor: '#EBD29A', color: '#4A2F00' });
    assert.notEqual(pastel.backgroundColor, '#EBD29A'); // pastel surfaces darken, so their text lightens with them
    assert.ok(contrastRatio(pastel.color, pastel.backgroundColor) >= 4.5);
  });
  it('maps gradient colour arrays and ignores unknown values', () => {
    assert.deepEqual(mapColorsArrayForDark(['#087B2E', '#FFFFFF'] as const), ['#087B2E', '#12231a']);
    assert.equal(mapColorForDark('transparent', 'bg'), 'transparent');
    assert.equal(mapColorForDark('PlatformColor', 'bg'), 'PlatformColor');
  });
});
