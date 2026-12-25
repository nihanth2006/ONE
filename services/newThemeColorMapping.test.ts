import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  contrastRatio,
  isAccentGradient,
  isAccentSurface,
  mapColor,
  mapColorForDark,
  mapColorsArrayForDark,
  mapGradientColors,
  mapShadowString,
  mapStyle,
  mapStyleForDark,
  mapStyleProp,
  onAccentColor,
  paintsOpaqueBackground,
  parseColor,
} from './newThemeColorMapping';
import { DarkTheme, HeaderGradients, LightTheme } from '../constants/newThemePalette';

const lc = (s: string) => s.toLowerCase();

describe('palette tokens are exactly the requested colours', () => {
  it('light', () => {
    assert.equal(LightTheme.page, '#FFFFFF');
    assert.equal(LightTheme.pageAlt, '#FFF8E6');
    assert.equal(LightTheme.accent, '#148A3A');
    assert.equal(LightTheme.text, '#0D0D0D');
    assert.equal(LightTheme.textSecondary, '#444444');
    assert.equal(LightTheme.card, '#E6F6E9');
    assert.equal(LightTheme.cardShadow, '#DBF1DE');
    assert.equal(LightTheme.border, '#E5E5E0');
    assert.equal(LightTheme.highlight, '#FFF8E6');
  });
  it('dark', () => {
    assert.equal(DarkTheme.page, '#0B0F0C');
    assert.equal(DarkTheme.pageAlt, '#12281A');
    assert.equal(DarkTheme.card, '#1F3F2A');
    assert.equal(DarkTheme.accent, '#22C55E');
    assert.equal(DarkTheme.text, '#F5F5F5');
    assert.equal(DarkTheme.textSecondary, '#C5CEC7');
    assert.equal(DarkTheme.highlight, '#FFF8E6');
    assert.equal(DarkTheme.border, '#31543A');
    assert.equal(DarkTheme.cardShadow, '#061008');
  });
});

describe('light-mode mapping (legacy brand colour -> light token)', () => {
  it('page, cards, secondary surfaces', () => {
    assert.equal(lc(mapColor('#F1FBEA', 'bg', 'light')), '#ffffff'); // mint page -> white
    assert.equal(lc(mapColor('#FFFFFF', 'bg', 'light')), lc(LightTheme.card)); // white card -> light green
    assert.equal(lc(mapColor('#DDF5D0', 'bg', 'light')), lc(LightTheme.pageAlt)); // soft chip -> cream
    assert.equal(lc(mapColor('#D5EBCB', 'bg', 'light')), lc(LightTheme.pageAlt));
  });
  it('actions: every brand green fill becomes the fresh green; deep green becomes the derived deep green', () => {
    for (const c of ['#087B2E', '#0E8330', '#198C32', '#0E6626']) assert.equal(lc(mapColor(c, 'bg', 'light')), lc(LightTheme.accent), c);
    assert.equal(lc(mapColor('#075B25', 'bg', 'light')), lc(LightTheme.accentDeep));
  });
  it('text becomes black / dark grey; green text stays green but AA-safe', () => {
    assert.equal(lc(mapColor('#173B22', 'text', 'light')), lc(LightTheme.text));
    assert.equal(lc(mapColor('#4F6A57', 'text', 'light')), lc(LightTheme.textSecondary));
    assert.equal(lc(mapColor('#087B2E', 'text', 'light')), lc(LightTheme.accentText));
    assert.equal(lc(mapColor('#087B2E', 'icon', 'light')), lc(LightTheme.accent)); // icons use the exact fresh green
  });
  it('borders become the soft neutral; strong green outlines the fresh green; white glass outlines stay', () => {
    assert.equal(mapColor('#D5EBCB', 'border', 'light'), LightTheme.border);
    assert.equal(mapColor('#BFE3B2', 'border', 'light'), LightTheme.border);
    assert.equal(mapColor('rgba(8, 123, 46, 0.16)', 'border', 'light'), LightTheme.border);
    assert.equal(mapColor('#087B2E', 'border', 'light'), LightTheme.accent);
    assert.equal(mapColor('rgba(255,255,255,0.85)', 'border', 'light'), 'rgba(255,255,255,0.85)');
  });
  it('green shadows become the soft green; neutral black shadows stay', () => {
    assert.equal(mapColor('#173B22', 'shadow', 'light'), LightTheme.cardShadow);
    assert.equal(mapColor('#087B2E', 'shadow', 'light'), LightTheme.cardShadow);
    assert.equal(mapColor('#000', 'shadow', 'light'), '#000');
  });
  it('translucent glass keeps its alpha; faint white overlays are untouched', () => {
    assert.equal(mapColor('rgba(255,255,255,0.72)', 'bg', 'light'), 'rgba(230, 246, 233, 0.72)');
    assert.equal(mapColor('rgba(255,255,255,0.18)', 'bg', 'light'), 'rgba(255,255,255,0.18)');
    assert.equal(mapColor('#FFFFFF', 'text', 'light'), '#FFFFFF'); // white label on a green fill stays white
  });
  it('status colours and unknown values pass through unchanged in light mode', () => {
    for (const c of ['#B3261E', '#8A5A00', '#FDECEA', '#FFF4D6', 'transparent', 'PlatformColor']) {
      assert.equal(mapColor(c, 'bg', 'light'), c);
      assert.equal(mapColor(c, 'text', 'light'), c);
    }
  });
  it('a full-screen white root is the page, a white card is a card', () => {
    assert.equal(lc((mapStyle({ flex: 1, backgroundColor: '#FFFFFF' }, 'light') as any).backgroundColor), '#ffffff');
    assert.equal(lc((mapStyle({ backgroundColor: '#FFFFFF', borderRadius: 16 }, 'light') as any).backgroundColor), lc(LightTheme.card));
    assert.equal(lc((mapStyle({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF' }, 'light') as any).backgroundColor), '#ffffff');
  });
});

describe('dark-mode mapping (legacy brand colour -> dark token)', () => {
  it('page, cards, secondary surfaces', () => {
    assert.equal(lc(mapColorForDark('#F1FBEA', 'bg')), lc(DarkTheme.page));
    assert.equal(lc(mapColorForDark('#FFFFFF', 'bg')), lc(DarkTheme.card));
    assert.equal(lc(mapColorForDark('#fff', 'bg')), lc(DarkTheme.card));
    for (const c of ['#DDF5D0', '#D5EBCB', '#E8F7DE']) assert.equal(lc(mapColorForDark(c, 'bg')), lc(DarkTheme.pageAlt), c);
    assert.equal(mapColorForDark('rgba(255,255,255,0.9)', 'bg'), 'rgba(31, 63, 42, 0.9)');
  });
  it('frosted glass becomes dark glass; faint overlays, white text and faint borders are untouched', () => {
    assert.equal(mapColorForDark('rgba(255, 255, 255, 0.62)', 'bg'), 'rgba(31, 63, 42, 0.85)');
    assert.equal(mapColorForDark('rgba(255,255,255,0.18)', 'bg'), 'rgba(255,255,255,0.18)');
    assert.equal(mapColorForDark('#FFFFFF', 'text'), '#FFFFFF');
    assert.equal(mapColorForDark('rgba(255,255,255,0.25)', 'border'), 'rgba(255,255,255,0.25)');
  });
  it('brand green fills become the bright accent', () => {
    for (const c of ['#087B2E', '#075B25', '#198C32', '#0E8330']) assert.equal(lc(mapColorForDark(c, 'bg')), lc(DarkTheme.accent), c);
  });
  it('text becomes soft white / muted grey; green text becomes the accent', () => {
    assert.equal(lc(mapColorForDark('#173B22', 'text')), lc(DarkTheme.text));
    assert.equal(lc(mapColorForDark('#4F6A57', 'text')), lc(DarkTheme.textSecondary));
    assert.equal(lc(mapColorForDark('#075B25', 'text')), lc(DarkTheme.accent));
    assert.equal(lc(mapColorForDark('#000000', 'text')), lc(DarkTheme.text));
  });
  it('borders become the muted green; strong outlines the accent', () => {
    assert.equal(mapColorForDark('#D5EBCB', 'border'), DarkTheme.border);
    assert.equal(mapColorForDark('#FFFFFF', 'border'), DarkTheme.border);
    assert.equal(mapColorForDark('rgba(255,255,255,0.9)', 'border'), DarkTheme.border);
    assert.equal(mapColorForDark('#087B2E', 'border'), DarkTheme.accent);
  });
  it('shadows become the subtle dark shadow, but white inset highlights are kept', () => {
    assert.equal(mapColor('#173B22', 'shadow', 'dark'), DarkTheme.cardShadow);
    assert.equal(mapColor('#000', 'shadow', 'dark'), DarkTheme.cardShadow);
    assert.equal(
      mapShadowString('0 6px 18px rgba(8, 123, 46, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35)', 'dark'),
      `0 6px 18px ${DarkTheme.cardShadow}, inset 0 1px 0 rgba(255, 255, 255, 0.35)`
    );
    assert.equal(mapShadowString('0 4px 16px rgba(7, 91, 37, 0.06)', 'light'), `0 4px 16px ${LightTheme.cardShadow}`);
  });
  it('status tints (not brand colours) are darkened by lightness so they stay readable', () => {
    const red = parseColor(mapColorForDark('#FDECEA', 'bg'))!;
    assert.ok(red.r < 60 && red.g < 40);
    assert.ok(contrastRatio(mapColorForDark('#B3261E', 'text'), mapColorForDark('#FDECEA', 'bg')) >= 4.5);
    assert.ok(contrastRatio(mapColorForDark('#8A5A00', 'text'), mapColorForDark('#FFF4D6', 'bg')) >= 4.5);
  });
});

describe('contrast (WCAG AA 4.5:1) on every real legacy text / surface pair', () => {
  const pairs: Array<[string, 'text' | 'icon', string]> = [
    ['#173B22', 'text', '#FFFFFF'], ['#173B22', 'text', '#F1FBEA'], ['#173B22', 'text', '#DDF5D0'], ['#173B22', 'text', '#D5EBCB'],
    ['#4F6A57', 'text', '#FFFFFF'], ['#4F6A57', 'text', '#F1FBEA'], ['#4F6A57', 'text', '#DDF5D0'],
    ['#087B2E', 'text', '#FFFFFF'], ['#087B2E', 'text', '#F1FBEA'], ['#087B2E', 'text', '#DDF5D0'],
    ['#075B25', 'text', '#FFFFFF'], ['#075B25', 'text', '#F1FBEA'], ['#075B25', 'text', '#DDF5D0'],
  ];
  for (const mode of ['light', 'dark'] as const) {
    it(`${mode} mode`, () => {
      for (const [fg, role, bg] of pairs) {
        const r = contrastRatio(mapColor(fg, role, mode), mapColor(bg, 'bg', mode));
        assert.ok(r >= 4.5, `${mode}: ${fg} on ${bg} = ${r.toFixed(2)}`);
      }
    });
  }
  it('white label on the light fresh-green button is large-text safe; dark label on the dark accent is AAA', () => {
    assert.ok(contrastRatio('#FFFFFF', LightTheme.accent) >= 4.4);
    assert.ok(contrastRatio(DarkTheme.onAccent, DarkTheme.accent) >= 7);
    assert.ok(contrastRatio(LightTheme.text, LightTheme.card) >= 15);
    assert.ok(contrastRatio(DarkTheme.text, DarkTheme.card) >= 9);
    assert.ok(contrastRatio(DarkTheme.textSecondary, DarkTheme.card) >= 7);
    assert.ok(contrastRatio('#FFFFFF', LightTheme.accentDeep) >= 6);
  });
});

describe('on-accent text (dark mode only)', () => {
  it('white label inside an accent-filled style flips to the dark on-accent colour', () => {
    const s: any = mapStyle({ backgroundColor: '#087B2E', color: '#FFFFFF' }, 'dark');
    assert.equal(lc(s.backgroundColor), lc(DarkTheme.accent));
    assert.equal(s.color, DarkTheme.onAccent);
    assert.equal((mapStyle({ backgroundColor: '#087B2E', color: '#FFFFFF' }, 'light') as any).color, '#FFFFFF');
  });
  it('text styled inside an accent container flips via the onAccent flag; dark text and light mode are untouched', () => {
    assert.equal((mapStyle({ color: '#FFFFFF' }, 'dark', true) as any).color, DarkTheme.onAccent);
    assert.equal((mapStyle({ color: '#F1FBEA' }, 'dark', true) as any).color, DarkTheme.onAccent);
    assert.equal((mapStyle({ color: '#FFFFFF' }, 'dark', false) as any).color, '#FFFFFF');
    assert.equal((mapStyle({ color: '#FFFFFF' }, 'light', true) as any).color, '#FFFFFF');
    assert.equal(onAccentColor('#FFFFFF', 'dark'), DarkTheme.onAccent);
    assert.equal(onAccentColor('#FFFFFF', 'light'), '#FFFFFF');
  });
  it('surface detection (objects, arrays, unpressed press-function styles)', () => {
    assert.equal(isAccentSurface({ backgroundColor: '#087B2E' }, 'dark'), true);
    assert.equal(isAccentSurface([{ padding: 2 }, { backgroundColor: '#075B25', borderRadius: 99, paddingHorizontal: 8 }], 'dark'), true);
    assert.equal(isAccentSurface(({ pressed }: { pressed: boolean }) => ({ backgroundColor: pressed ? '#075B25' : '#087B2E' }), 'dark'), true);
    assert.equal(isAccentSurface({ backgroundColor: '#FFFFFF' }, 'dark'), false);
    assert.equal(isAccentSurface({ backgroundColor: '#087B2E' }, 'light'), false);
    assert.equal(paintsOpaqueBackground({ backgroundColor: '#087B2E' }), true);
    assert.equal(paintsOpaqueBackground({ backgroundColor: 'rgba(255,255,255,0.2)' }), false);
    assert.equal(paintsOpaqueBackground({ padding: 1 }), false);
  });
  it('a hero / banner (big rounded deep-green block) becomes card green in dark mode, a chip becomes the accent', () => {
    const hero: any = mapStyle({ backgroundColor: '#075B25', borderRadius: 22, padding: 18 }, 'dark');
    assert.equal(lc(hero.backgroundColor), lc(DarkTheme.card));
    const chip: any = mapStyle({ backgroundColor: '#075B25', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }, 'dark');
    assert.equal(lc(chip.backgroundColor), lc(DarkTheme.accent));
    const button: any = mapStyle({ backgroundColor: '#075B25', borderRadius: 14, height: 54, padding: 14 }, 'dark');
    assert.equal(lc(button.backgroundColor), lc(DarkTheme.accent));
    assert.equal(lc((mapStyle({ backgroundColor: '#075B25', borderRadius: 22, padding: 18 }, 'light') as any).backgroundColor), lc(LightTheme.accentDeep));
  });
});

describe('gradients', () => {
  it('header / hero gradients use the mode ramp', () => {
    assert.deepEqual(mapGradientColors(['#075B25', '#087B2E', '#198C32'] as const, 'light'), [...HeaderGradients.light]);
    assert.deepEqual(mapGradientColors(['#075B25', '#087B2E', '#198C32'] as const, 'dark'), [...HeaderGradients.dark]);
    assert.deepEqual(mapGradientColors(['#075B25', '#087B2E'] as const, 'light'), [LightTheme.accentDeep, LightTheme.accentLight]);
  });
  it('page washes of white / mint become one flat page colour; alpha is kept', () => {
    assert.deepEqual(mapGradientColors(['#FFFFFF', '#FFFFFF', '#F8FDF4', '#F1FBEA', '#FFFFFF'] as const, 'light'), Array(5).fill('#ffffff'));
    assert.deepEqual(mapGradientColors(['#F1FBEA', '#F8FDF4'] as const, 'dark'), ['#0b0f0c', '#0b0f0c']);
    assert.deepEqual(mapGradientColors(['rgba(255,255,255,0.5)', '#F1FBEA'] as const, 'light'), ['rgba(255, 255, 255, 0.5)', '#ffffff']);
  });
  it('primary button gradients become the accent (and are accent surfaces in dark mode)', () => {
    assert.deepEqual(mapGradientColors(['#0E8330', '#087B2E'] as const, 'light').map(lc), [lc(LightTheme.accent), lc(LightTheme.accent)]);
    assert.deepEqual(mapColorsArrayForDark(['#0E8330', '#087B2E'] as const).map(lc), [lc(DarkTheme.accent), lc(DarkTheme.accent)]);
    assert.equal(isAccentGradient(['#0E8330', '#087B2E'], 'dark'), true);
    assert.equal(isAccentGradient(['#075B25', '#087B2E', '#198C32'], 'dark'), false);
    assert.equal(isAccentGradient(['#0E8330', '#087B2E'], 'light'), false);
  });
});

describe('style objects', () => {
  it('maps objects, arrays and press functions in both modes; keeps identity when nothing changes', () => {
    const plain = { padding: 4, color: '#B3261E' };
    assert.equal(mapStyle(plain, 'light'), plain);
    assert.equal(mapStyleForDark(plain) !== undefined, true);
    const card = { backgroundColor: '#FFFFFF', borderColor: '#D5EBCB', color: '#173B22', margin: 2, borderRadius: 12 };
    const light: any = mapStyle(card, 'light');
    assert.equal(lc(light.backgroundColor), lc(LightTheme.card));
    assert.equal(light.borderColor, LightTheme.border);
    assert.equal(lc(light.color), lc(LightTheme.text));
    assert.equal(light.margin, 2);
    const dark: any = mapStyle(card, 'dark');
    assert.equal(lc(dark.backgroundColor), lc(DarkTheme.card));
    assert.equal(dark.borderColor, DarkTheme.border);
    assert.equal(lc(dark.color), lc(DarkTheme.text));
    assert.equal(card.backgroundColor, '#FFFFFF'); // source untouched
    const arr: any = mapStyle([null, false, card, [{ color: '#173B22' }]], 'dark');
    assert.equal(lc(arr[2].backgroundColor), lc(DarkTheme.card));
    assert.equal(lc(arr[3][0].color), lc(DarkTheme.text));
    const fn: any = mapStyleProp((s: { pressed: boolean }) => (s.pressed ? card : null), 'light');
    assert.equal(lc(fn({ pressed: true }).backgroundColor), lc(LightTheme.card));
    assert.equal(fn({ pressed: false }), null);
  });
  it('maps native and web shadows', () => {
    const l: any = mapStyle({ shadowColor: '#173B22', shadowOpacity: 0.1, boxShadow: '0 4px 16px rgba(7, 91, 37, 0.06)' }, 'light');
    assert.equal(l.shadowColor, LightTheme.cardShadow);
    assert.equal(l.shadowOpacity, 0.1);
    assert.equal(l.boxShadow, `0 4px 16px ${LightTheme.cardShadow}`);
    const d: any = mapStyle({ shadowColor: '#087B2E' }, 'dark');
    assert.equal(d.shadowColor, DarkTheme.cardShadow);
  });
  it('dark text stays dark on a fill that stays light (amber badge) in dark mode', () => {
    const amber: any = mapStyle({ backgroundColor: '#F5B301', color: '#4A2F00' }, 'dark');
    assert.equal(amber.backgroundColor, '#F5B301');
    assert.equal(amber.color, '#4A2F00');
    assert.ok(contrastRatio(amber.color, amber.backgroundColor) >= 4.5);
  });
  it('status badge pairs keep contrast in light mode (unchanged colours)', () => {
    assert.ok(contrastRatio('#B3261E', '#FDECEA') >= 4.5);
    assert.ok(contrastRatio('#8A5A00', '#FFF4D6') >= 4.5);
  });
});

describe('banner detection for the action green', () => {
  it('a big padded rounded block in action green becomes card green in dark mode; a button stays accent', () => {
    const banner: any = mapStyle({ backgroundColor: '#087B2E', borderRadius: 20, padding: 14, flexDirection: 'row' }, 'dark');
    assert.equal(lc(banner.backgroundColor), lc(DarkTheme.card));
    const button: any = mapStyle({ backgroundColor: '#087B2E', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20 }, 'dark');
    assert.equal(lc(button.backgroundColor), lc(DarkTheme.accent));
    const tall: any = mapStyle({ backgroundColor: '#087B2E', borderRadius: 24, padding: 16, minHeight: 56 }, 'dark');
    assert.equal(lc(tall.backgroundColor), lc(DarkTheme.accent));
    assert.equal(lc((mapStyle({ backgroundColor: '#087B2E', borderRadius: 20, padding: 14 }, 'light') as any).backgroundColor), lc(LightTheme.accent));
  });
});
