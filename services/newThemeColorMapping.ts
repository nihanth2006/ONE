/**
 * Pure colour mapping used by the global theme system (no React / React Native imports so it is unit-testable).
 *
 * The screens are written against the app's LEGACY brand colours (mint page, white cards, #087B2E green, #173B22
 * text ...). At render time the themed wrappers translate every legacy colour to the central tokens in
 * constants/newThemePalette.ts, for BOTH modes:
 *
 *   light : page white, cards light green, secondary cream, fresh-green actions, black / dark-grey text
 *   dark  : page deep black-green, surfaces dark green, cards card-green, bright-green actions, soft-white text
 *
 * Only exact legacy brand colours are translated (alpha is preserved). Status colours (red / amber), photos and
 * anything already outside the brand family are left alone in light mode; in dark mode other light surfaces are
 * darkened by lightness so they stay readable.
 */
import { DarkTheme, LightTheme, type ThemeMode } from '@/constants/newThemePalette';

type RGBA = { r: number; g: number; b: number; a: number };
export type ColorRole = 'bg' | 'text' | 'border' | 'icon' | 'shadow';

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' };

export function parseColor(input: string): RGBA | null {
  if (typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (!s || s === 'transparent') return null;
  if (NAMED[s]) s = NAMED[s];
  if (s[0] === '#') {
    const h = s.slice(1);
    if (h.length === 3 || h.length === 4) {
      const [r, g, b, a] = h.split('').map((c) => parseInt(c + c, 16));
      return { r, g, b, a: a === undefined ? 1 : a / 255 };
    }
    if (h.length === 6 || h.length === 8) {
      const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
      const out = { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
      return [out.r, out.g, out.b, out.a].some(Number.isNaN) ? null : out;
    }
    return null;
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    if (p.length >= 3 && p.slice(0, 3).every((v) => !Number.isNaN(v))) {
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 && !Number.isNaN(p[3]) ? p[3] : 1 };
    }
  }
  return null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
function format(r: number, g: number, b: number, a: number): string {
  if (a >= 0.999) return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(a * 1000) / 1000})`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hexKey = (c: RGBA) => `${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;

/** Re-emit a token colour with the alpha of the colour it replaces. */
function withAlpha(token: string, a: number): string {
  const t = parseColor(token)!;
  return format(t.r, t.g, t.b, a);
}

// ---------------------------------------------------------------------------------------------------------------
// Legacy brand families (exact RGB match, alpha ignored)
// ---------------------------------------------------------------------------------------------------------------
type Family =
  | 'white'
  | 'pageTint' // mint page backgrounds
  | 'neutralTint' // pale grey-green surfaces
  | 'softGreen' // chips, tracks, light-green fills and hairlines
  | 'borderGreen' // light-green outlines
  | 'midGreen' // brand action green
  | 'deepGreen' // brand deep green (hero, header, pressed)
  | 'textDark'
  | 'textMid'
  | 'black';

const FAMILY: Record<string, Family> = {
  ffffff: 'white',
  f1fbea: 'pageTint', f8fdf4: 'pageTint', fffdf4: 'pageTint', f4fbf0: 'pageTint',
  eef3ea: 'neutralTint', f2f7f3: 'neutralTint', ecefea: 'neutralTint', f5f7f4: 'neutralTint', e7e1d2: 'neutralTint',
  ddf5d0: 'softGreen', e8f7de: 'softGreen', e8f5e9: 'softGreen', cdefd6: 'softGreen', d5ebcb: 'softGreen',
  bfe3b2: 'borderGreen',
  '087b2e': 'midGreen', '0e8330': 'midGreen', '198c32': 'midGreen', '0e6626': 'midGreen', '1f9d4b': 'midGreen', '0b7a2c': 'midGreen',
  '075b25': 'deepGreen', '064d20': 'deepGreen',
  '173b22': 'textDark',
  '4f6a57': 'textMid', '5b7262': 'textMid', '3f4d43': 'textMid',
  '000000': 'black', '111111': 'black', '17232d': 'black',
};

/** RGB triples of the brand colours that appear as translucent tints (shadows, hairlines, glows). */
const BRAND_TINT_ALPHA_LIMIT = 0.6;

function familyOf(c: RGBA): Family | null {
  return FAMILY[hexKey(c)] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// LIGHT mode: legacy brand colour -> LightTheme token
// ---------------------------------------------------------------------------------------------------------------
function mapLight(c: RGBA, role: ColorRole): string | null {
  const fam = familyOf(c);
  if (!fam) return null;
  const L = LightTheme;
  const faint = c.a < BRAND_TINT_ALPHA_LIMIT;
  switch (role) {
    case 'bg':
      switch (fam) {
        case 'white': return c.a < 0.4 ? null : withAlpha(L.card, c.a);
        case 'pageTint': return withAlpha(L.page, c.a);
        case 'neutralTint': return withAlpha(L.pageAlt, c.a);
        case 'softGreen': return withAlpha(L.highlight, c.a);
        case 'borderGreen': return withAlpha(L.cardShadow, c.a);
        case 'midGreen': return withAlpha(L.accent, c.a);
        case 'deepGreen': return withAlpha(L.accentDeep, c.a);
        default: return null;
      }
    case 'text':
      switch (fam) {
        case 'textDark': case 'black': return withAlpha(L.text, c.a);
        case 'textMid': return withAlpha(L.textSecondary, c.a);
        case 'midGreen': return withAlpha(L.accentText, c.a);
        case 'deepGreen': return withAlpha(L.accentDeep, c.a);
        default: return null;
      }
    case 'icon':
      switch (fam) {
        case 'textDark': case 'black': return withAlpha(L.text, c.a);
        case 'textMid': return withAlpha(L.textSecondary, c.a);
        case 'midGreen': return withAlpha(L.accent, c.a);
        case 'deepGreen': return withAlpha(L.accentDeep, c.a);
        default: return null;
      }
    case 'border':
      switch (fam) {
        case 'softGreen': case 'borderGreen': case 'neutralTint': case 'pageTint': return L.border;
        case 'midGreen': case 'deepGreen': return faint ? L.border : L.accent;
        case 'textDark': return faint ? L.border : L.text;
        case 'textMid': return faint ? L.border : L.textSecondary;
        default: return null; // white glass outlines and black hairlines stay as authored
      }
    case 'shadow':
      switch (fam) {
        case 'textDark': case 'midGreen': case 'deepGreen': case 'softGreen': case 'borderGreen': return L.cardShadow;
        default: return null; // neutral black elevation shadows stay as authored
      }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// DARK mode: legacy brand colour -> DarkTheme token (+ lightness-based fallback for other light colours)
// ---------------------------------------------------------------------------------------------------------------
function mapDarkBrand(c: RGBA, role: ColorRole): string | null {
  const fam = familyOf(c);
  if (!fam) return null;
  const D = DarkTheme;
  const faint = c.a < BRAND_TINT_ALPHA_LIMIT;
  switch (role) {
    case 'bg':
      switch (fam) {
        case 'white': return c.a < 0.4 ? null : withAlpha(D.card, c.a < 0.7 ? 0.85 : c.a);
        case 'pageTint': case 'neutralTint': return withAlpha(D.page, c.a);
        case 'softGreen': case 'borderGreen': return withAlpha(D.pageAlt, c.a);
        case 'midGreen': case 'deepGreen': return withAlpha(D.accent, c.a);
        default: return null;
      }
    case 'text': case 'icon':
      switch (fam) {
        case 'textDark': case 'black': return withAlpha(D.text, c.a);
        case 'textMid': return withAlpha(D.textSecondary, c.a);
        case 'midGreen': case 'deepGreen': return withAlpha(D.accent, c.a);
        default: return null;
      }
    case 'border':
      switch (fam) {
        case 'white': return c.a >= 0.6 ? D.border : null;
        case 'softGreen': case 'borderGreen': case 'neutralTint': case 'pageTint': return D.border;
        case 'midGreen': case 'deepGreen': return faint ? D.border : D.accent;
        case 'textDark': case 'textMid': return faint ? D.border : D.textSecondary;
        default: return null;
      }
    case 'shadow':
      return fam === 'white' ? null : D.cardShadow; // white inset highlights stay; brand and black shadows go subtle dark
  }
}

/** Lightness-based fallback so non-brand light surfaces (status tints, pastels) stay readable in dark mode. */
function mapDarkFallback(c: RGBA, role: ColorRole): string | null {
  const [h, s, l] = rgbToHsl(c.r, c.g, c.b);
  const isWhite = c.r >= 250 && c.g >= 250 && c.b >= 250;
  if (role === 'bg') {
    if (isWhite) return null;
    if (l < 0.68) return null; // mid-tone and dark fills (badges, hero cards)
    const nl = 0.045 + (1 - l) * 0.45;
    const [r, g, b] = hslToRgb(h, Math.min(s, 0.55) * 0.85, nl);
    return format(r, g, b, c.a);
  }
  if (role === 'border') {
    if (isWhite) return null;
    if (l < 0.7) return null;
    const [r, g, b] = hslToRgb(h, Math.min(s, 0.5), 0.12 + (1 - l) * 0.6);
    return format(r, g, b, c.a);
  }
  if (role === 'shadow') return null;
  // text / icon
  if (l >= 0.5) return null;
  const nl = clamp(0.95 - l * 0.75, 0.6, 0.94);
  const [r, g, b] = hslToRgb(h, s * 0.85, nl);
  return format(r, g, b, c.a);
}

const cache = new Map<string, string>();

/** Map one legacy colour to its themed equivalent for the given mode and role. Unknown formats pass through. */
export function mapColor(color: string, role: ColorRole, mode: ThemeMode): string {
  const key = mode + '|' + role + '|' + color;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const out = compute(color, role, mode);
  if (cache.size > 6000) cache.clear();
  cache.set(key, out);
  return out;
}

function compute(color: string, role: ColorRole, mode: ThemeMode): string {
  const c = parseColor(color);
  if (!c || c.a === 0) return color;
  if (mode === 'light') return mapLight(c, role) ?? color;
  return mapDarkBrand(c, role) ?? mapDarkFallback(c, role) ?? color;
}

/** Dark-mode shorthand kept for existing callers. */
export function mapColorForDark(color: string, role: ColorRole): string {
  return mapColor(color, role, 'dark');
}

/** True when a (mapped) colour is the theme's primary accent fill. */
export function isAccentFill(color: unknown, mode: ThemeMode): boolean {
  if (typeof color !== 'string') return false;
  const c = parseColor(color);
  if (!c || c.a < 0.9) return false;
  const accent = parseColor(mode === 'dark' ? DarkTheme.accent : LightTheme.accent)!;
  return hexKey(c) === hexKey(accent);
}

/**
 * Text and icons that are white / near-white sit on the bright dark-mode accent: they flip to the dark on-accent
 * colour (white on #22C55E is only 2:1, dark on it is 9:1). Light mode keeps white on the fresh green (4.4:1+ bold).
 */
export function onAccentColor(color: string, mode: ThemeMode): string {
  if (mode !== 'dark') return color;
  const c = parseColor(color);
  if (!c || c.a < 0.5) return color;
  return relativeLuminance(color) > 0.7 ? DarkTheme.onAccent : color;
}

// ---------------------------------------------------------------------------------------------------------------
// Style objects
// ---------------------------------------------------------------------------------------------------------------
const BG_KEYS = new Set(['backgroundColor']);
const TEXT_KEYS = new Set(['color', 'textDecorationColor']);
const ICON_KEYS = new Set(['tintColor']);
const SHADOW_KEYS = new Set(['shadowColor', 'textShadowColor']);
const BORDER_KEYS = new Set([
  'borderColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor',
  'borderStartColor', 'borderEndColor', 'borderBlockColor', 'borderBlockStartColor', 'borderBlockEndColor', 'outlineColor',
]);

const COLOR_IN_STRING = /rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}\b/g;

/** CSS box-shadow strings (web): map every colour inside as a shadow colour. */
export function mapShadowString(value: string, mode: ThemeMode): string {
  return value.replace(COLOR_IN_STRING, (m) => mapColor(m, 'shadow', mode));
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0);

/** A full-screen root (flex: 1 / absolute fill, no radius) painted white is the PAGE, not a card. */
function isPageSurface(obj: Record<string, unknown>): boolean {
  if (obj.borderRadius || obj.borderTopLeftRadius || obj.borderWidth) return false;
  if (obj.flex === 1 && obj.position !== 'absolute') return true;
  if (obj.position === 'absolute' && obj.top === 0 && obj.left === 0 && obj.right === 0 && obj.bottom === 0) return true;
  return false;
}

/** A big rounded block painted deep green is a hero / banner card (not a chip, step dot or button). */
function isBannerSurface(obj: Record<string, unknown>, fam: Family): boolean {
  if (obj.height !== undefined || obj.minHeight !== undefined) return false;
  // The action green is also the button colour, so only an all-sides padded, clearly rounded block counts as a banner.
  if (fam === 'midGreen') return num(obj.borderRadius) >= 18 && num(obj.padding) >= 14;
  const pad = Math.max(num(obj.padding), num(obj.paddingVertical), num(obj.paddingTop));
  return num(obj.borderRadius) >= 16 && pad >= 14;
}

type StyleCache = WeakMap<object, object>;
const styleCaches: Record<string, StyleCache> = {
  'light|0': new WeakMap(), 'light|1': new WeakMap(), 'dark|0': new WeakMap(), 'dark|1': new WeakMap(),
};

function mapStyleObject(obj: Record<string, unknown>, mode: ThemeMode, onAccent: boolean): Record<string, unknown> {
  const wc = styleCaches[`${mode}|${onAccent ? 1 : 0}`];
  const cached = wc.get(obj);
  if (cached) return cached as Record<string, unknown>;
  let out: Record<string, unknown> | null = null;
  const set = (k: string, v: unknown) => {
    if (!out) out = { ...obj };
    out[k] = v;
  };

  // --- background --------------------------------------------------------------------------------------------
  let mappedBg: string | null = null;
  const bgv = obj.backgroundColor;
  if (typeof bgv === 'string') {
    const parsed = parseColor(bgv);
    let m = mapColor(bgv, 'bg', mode);
    if (parsed && parsed.a >= 0.9) {
      const fam = familyOf(parsed);
      if (fam === 'white' && isPageSurface(obj)) m = withAlpha(mode === 'dark' ? DarkTheme.page : LightTheme.page, parsed.a);
      if (mode === 'dark' && (fam === 'deepGreen' || fam === 'midGreen') && isBannerSurface(obj, fam)) m = DarkTheme.card;
    }
    mappedBg = m;
    if (m !== bgv) set('backgroundColor', m);
  }
  const textOnAccent = onAccent || isAccentFill(mappedBg, mode);

  // Dark text that sits on a fill that stays light / mid-tone in dark mode (amber badges, yellow chips) must stay dark.
  let keepTextDark = false;
  if (mode === 'dark' && typeof bgv === 'string') {
    const pc = parseColor(bgv);
    if (pc && pc.a >= 0.9 && mappedBg === bgv && relativeLuminance(bgv) > 0.25) keepTextDark = true;
  }

  for (const k in obj) {
    const v = obj[k];
    if (typeof v !== 'string') continue;
    if (k === 'boxShadow') {
      const mapped = mapShadowString(v, mode);
      if (mapped !== v) set(k, mapped);
      continue;
    }
    let role: ColorRole | null = null;
    if (TEXT_KEYS.has(k)) role = 'text';
    else if (BORDER_KEYS.has(k)) role = 'border';
    else if (ICON_KEYS.has(k)) role = 'icon';
    else if (SHADOW_KEYS.has(k)) role = 'shadow';
    if (!role) continue;
    if ((role === 'text' || role === 'icon') && keepTextDark) continue;
    let mapped = mapColor(v, role, mode);
    if ((role === 'text' || role === 'icon') && textOnAccent) mapped = onAccentColor(mapped, mode);
    if (mapped !== v) set(k, mapped);
  }
  const result = out ?? obj;
  wc.set(obj, result);
  return result;
}

/** Map any React Native style value (object, nested arrays, falsy, registered ids) for the given mode. */
export function mapStyle<T>(style: T, mode: ThemeMode, onAccent = false): T {
  if (!style || typeof style !== 'object') return style;
  if (Array.isArray(style)) {
    let changed = false;
    const next = style.map((s) => {
      const m = mapStyle(s, mode, onAccent);
      if (m !== s) changed = true;
      return m;
    });
    return (changed ? next : style) as unknown as T;
  }
  return mapStyleObject(style as Record<string, unknown>, mode, onAccent) as unknown as T;
}

/** Style prop that may be a function of the press state (Pressable). */
export function mapStyleProp<T>(style: T, mode: ThemeMode, onAccent = false): T {
  if (typeof style === 'function') {
    const fn = style as unknown as (s: unknown) => unknown;
    return ((state: unknown) => mapStyle(fn(state), mode, onAccent)) as unknown as T;
  }
  return mapStyle(style, mode, onAccent);
}

export function mapStyleForDark<T>(style: T): T {
  return mapStyle(style, 'dark');
}
export function mapStylePropForDark<T>(style: T): T {
  return mapStyleProp(style, 'dark');
}

/** Flattened `backgroundColor` of a style (object, array or press function evaluated unpressed), or undefined. */
export function backgroundOf(style: unknown): string | undefined {
  if (typeof style === 'function') {
    try {
      return backgroundOf((style as (s: unknown) => unknown)({ pressed: false, hovered: false, focused: false }));
    } catch {
      return undefined;
    }
  }
  if (!style || typeof style !== 'object') return undefined;
  if (Array.isArray(style)) {
    let found: string | undefined;
    for (const s of style) {
      const b = backgroundOf(s);
      if (b !== undefined) found = b;
    }
    return found;
  }
  const v = (style as Record<string, unknown>).backgroundColor;
  return typeof v === 'string' ? v : undefined;
}

/** Whether an element's source style paints an opaque legacy background (so it decides its own text colours). */
export function paintsOpaqueBackground(style: unknown): boolean {
  const bg = backgroundOf(style);
  if (!bg) return false;
  const c = parseColor(bg);
  return Boolean(c && c.a >= 0.9);
}

/**
 * Whether the element (with its flattened style) is an accent-filled surface in this mode: white text on it must flip
 * in dark mode.
 */
export function isAccentSurface(style: unknown, mode: ThemeMode): boolean {
  if (mode !== 'dark') return false;
  const flat = flattenStyle(style);
  const bg = flat?.backgroundColor;
  if (typeof bg !== 'string') return false;
  const mapped = mapStyleObject(flat as Record<string, unknown>, mode, false).backgroundColor;
  return isAccentFill(mapped, mode);
}

function flattenStyle(style: unknown): Record<string, unknown> | null {
  if (typeof style === 'function') {
    try {
      return flattenStyle((style as (s: unknown) => unknown)({ pressed: false, hovered: false, focused: false }));
    } catch {
      return null;
    }
  }
  if (!style || typeof style !== 'object') return null;
  if (Array.isArray(style)) {
    const merged: Record<string, unknown> = {};
    let any = false;
    for (const s of style) {
      const f = flattenStyle(s);
      if (f) {
        Object.assign(merged, f);
        any = true;
      }
    }
    return any ? merged : null;
  }
  return style as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------------
// Gradients
// ---------------------------------------------------------------------------------------------------------------
/**
 * - canvas gradients (only white / mint stops) become one flat page colour,
 * - header / hero gradients (contain the deep brand green) become the theme's header ramp,
 * - everything else (button gradients, soft cards) is mapped stop by stop.
 */
export function mapGradientColors<T extends readonly string[]>(colors: T, mode: ThemeMode): T {
  const parsed = colors.map((c) => (typeof c === 'string' ? parseColor(c) : null));
  const fams = parsed.map((p) => (p ? familyOf(p) : null));
  const allCanvas = fams.length > 0 && fams.every((f) => f === 'white' || f === 'pageTint');
  if (allCanvas) {
    const page = mode === 'dark' ? DarkTheme.page : LightTheme.page;
    return colors.map((c, i) => withAlpha(page, parsed[i]?.a ?? 1)) as unknown as T;
  }
  const isHeaderRamp =
    fams.some((f) => f === 'deepGreen') && fams.every((f) => f === 'deepGreen' || f === 'midGreen');
  if (isHeaderRamp) {
    const ramp = mode === 'dark'
      ? [DarkTheme.page, DarkTheme.pageAlt, DarkTheme.card]
      : [LightTheme.accentDeep, LightTheme.accent, LightTheme.accentLight];
    const n = colors.length;
    return colors.map((_, i) => ramp[n === 1 ? 0 : Math.round((i / (n - 1)) * (ramp.length - 1))]) as unknown as T;
  }
  return colors.map((c) => (typeof c === 'string' ? mapColor(c, 'bg', mode) : c)) as unknown as T;
}

export function mapColorsArrayForDark<T extends readonly string[]>(colors: T): T {
  return mapGradientColors(colors, 'dark');
}

/** A gradient whose mapped stops are all the accent (primary button gradients) is an accent surface. */
export function isAccentGradient(colors: readonly string[], mode: ThemeMode): boolean {
  if (mode !== 'dark' || colors.length === 0) return false;
  return mapGradientColors(colors, mode).every((c) => isAccentFill(c, mode));
}

export function relativeLuminance(color: string): number {
  const c = parseColor(color);
  if (!c) return 0;
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a), lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
