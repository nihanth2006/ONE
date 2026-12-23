/**
 * Pure colour mapping used by the global theme system (no React / React Native imports so it is unit-testable).
 * The app's screens are written against the light palette. In dark mode every colour is re-mapped at render time:
 *   - light surfaces      -> charcoal-green cards / near-black forest pages
 *   - dark text and icons -> soft mint
 *   - light borders       -> subtle green borders
 *   - mid-tone and dark brand fills (buttons, badges, hero cards) and white text/icons are left untouched.
 */
import { DarkTheme } from '@/constants/newThemePalette';

type RGBA = { r: number; g: number; b: number; a: number };
export type ColorRole = 'bg' | 'text' | 'border';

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
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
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

/** Exact brand text tokens -> tuned dark equivalents. */
const TEXT_TABLE: Record<string, string> = {
  '#173b22': DarkTheme.text,
  '#4f6a57': DarkTheme.textSecondary,
  '#075b25': '#7BE08F',
  '#087b2e': DarkTheme.accent,
  '#0e8330': DarkTheme.accent,
  '#198c32': '#74DB8F',
};

const cache = new Map<string, string>();

/** Map one light-palette colour to its dark-mode equivalent for the given role. Unknown formats pass through. */
export function mapColorForDark(color: string, role: ColorRole): string {
  const key = role + '|' + color;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const out = compute(color, role);
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}

function compute(color: string, role: ColorRole): string {
  const c = parseColor(color);
  if (!c || c.a === 0) return color;
  const [h, s, l] = rgbToHsl(c.r, c.g, c.b);
  const isWhite = c.r >= 250 && c.g >= 250 && c.b >= 250;

  if (role === 'bg') {
    if (isWhite) {
      if (c.a < 0.4) return color; // faint white glass over green hero cards / headers stays as is
      // frosted-glass surfaces (0.4-0.7 white) become dark glass; keep them mostly opaque so text stays readable
      const card = parseColor(DarkTheme.card)!;
      return format(card.r, card.g, card.b, c.a < 0.7 ? 0.85 : c.a);
    }
    if (l < 0.68) return color; // mid-tone and dark fills (brand buttons, badges, hero cards)
    const nl = 0.045 + (1 - l) * 0.45;
    const [r, g, b] = hslToRgb(h, Math.min(s, 0.55) * 0.85, nl);
    return format(r, g, b, c.a);
  }

  if (role === 'border') {
    // Opaque-ish white outlines (cards, rows, avatar rings) become the subtle green border; faint glass outlines stay.
    if (isWhite) return c.a >= 0.6 ? DarkTheme.border : color;
    if (l < 0.7) return color;
    const [r, g, b] = hslToRgb(h, Math.min(s, 0.5), 0.12 + (1 - l) * 0.6);
    return format(r, g, b, c.a);
  }

  // text / icon
  if (l >= 0.5) return color;
  if (c.a >= 0.999) {
    const t = TEXT_TABLE[color.trim().toLowerCase()];
    if (t) return t;
  }
  const nl = clamp(0.95 - l * 0.75, 0.6, 0.94);
  const [r, g, b] = hslToRgb(h, s * 0.85, nl);
  return format(r, g, b, c.a);
}

const BG_KEYS = new Set(['backgroundColor']);
const TEXT_KEYS = new Set(['color', 'tintColor', 'textDecorationColor']);
const BORDER_KEYS = new Set([
  'borderColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor',
  'borderStartColor', 'borderEndColor', 'borderBlockColor', 'borderBlockStartColor', 'borderBlockEndColor',
]);

const styleCache = new WeakMap<object, object>();

function mapStyleObject(obj: Record<string, unknown>): Record<string, unknown> {
  const cached = styleCache.get(obj);
  if (cached) return cached as Record<string, unknown>;
  let out: Record<string, unknown> | null = null;
  // Dark text that sits on a fill which stays light / mid-tone in dark mode (amber badges, yellow chips) must stay dark.
  const bgv = obj.backgroundColor;
  let keepTextDark = false;
  if (typeof bgv === 'string') {
    const pc = parseColor(bgv);
    if (pc && pc.a >= 0.9 && mapColorForDark(bgv, 'bg') === bgv && relativeLuminance(bgv) > 0.25) keepTextDark = true;
  }
  for (const k in obj) {
    const v = obj[k];
    if (typeof v !== 'string') continue;
    const role: ColorRole | null = BG_KEYS.has(k) ? 'bg' : TEXT_KEYS.has(k) ? 'text' : BORDER_KEYS.has(k) ? 'border' : null;
    if (!role) continue;
    if (role === 'text' && keepTextDark) continue;
    const mapped = mapColorForDark(v, role);
    if (mapped !== v) {
      if (!out) out = { ...obj };
      out[k] = mapped;
    }
  }
  const result = out ?? obj;
  styleCache.set(obj, result);
  return result;
}

/** Map any React Native style value (object, nested arrays, falsy, registered ids) for dark mode. */
export function mapStyleForDark<T>(style: T): T {
  if (!style || typeof style !== 'object') return style;
  if (Array.isArray(style)) {
    let changed = false;
    const next = style.map((s) => {
      const m = mapStyleForDark(s);
      if (m !== s) changed = true;
      return m;
    });
    return (changed ? next : style) as unknown as T;
  }
  return mapStyleObject(style as Record<string, unknown>) as unknown as T;
}

/** Style prop that may be a function of the press state (Pressable). */
export function mapStylePropForDark<T>(style: T): T {
  if (typeof style === 'function') {
    const fn = style as unknown as (s: unknown) => unknown;
    return ((state: unknown) => mapStyleForDark(fn(state))) as unknown as T;
  }
  return mapStyleForDark(style);
}

export function mapColorsArrayForDark<T extends readonly string[]>(colors: T): T {
  return colors.map((c) => (typeof c === 'string' ? mapColorForDark(c, 'bg') : c)) as unknown as T;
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
