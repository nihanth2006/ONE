/**
 * PicklePro — MA INTI PACHALLU green design language (single source of truth).
 * NOTE: the legacy token names `orange*` are kept so existing screens keep compiling; their VALUES are the brand
 * greens defined in ./newBrandDesign.ts. Do not introduce a second colour family.
 *
 * Brand colours: pure white and vibrant orange ONLY. Everything else is a neutral.
 * White dominates; orange is reserved for actions, active navigation, icons, highlights,
 * badges and tabs. No blue / purple / green / red / yellow brand colours.
 *
 * All older token files (newTheme, newGlassSystem, newCustomerRoyalTheme, theme) are thin
 * aliases of this file so every screen of every module shares ONE theme.
 *
 * Accessibility notes (measured, WCAG 2.x relative luminance):
 *   - #17232D on #FFFFFF  = 15.97:1  (primary text)         AAA
 *   - #64748B on #FFFFFF  =  4.76:1  (secondary text)       AA
 *   - #B84F00 on #FFFFFF  =  5.05:1  (orange TEXT on white) AA  ← use for small orange text
 *   - #B84F00 on #FFF4EA  =  4.66:1  (orange text on soft)  AA
 *   - #17232D on #FF7900  =  6.07:1  (dark label on brand orange) AA
 *   - #FFFFFF on #E56A00  =  3.28:1  (large/bold button label only — passes AA-large)
 *   - #FFFFFF on #FF7900  =  2.63:1  (below 3:1: brand fill for icons/glow; label must be bold ≥14px
 *                                     and sits on the darker gradient end — flagged in the report)
 * Status is therefore never conveyed by colour alone: badges carry a label and an icon.
 */

export const Glossy = {
  // Brand
  white: '#FFFFFF',
  orange: '#087B2E',
  orangeHover: '#075B25', // pressed / hover fill (deep green)
  orangeText: '#075B25', // AA-safe green for small text on white
  orangeSoft: '#F1FBEA', // soft mint wash (selected rows, soft badges)
  orangeTint: '#DDF5D0', // light green (chips, progress tracks)
  orangeBorder: '#BFE3B2', // green-tinted hairline

  // Neutrals
  text: '#173B22',
  textSecondary: '#4F6A57',
  border: '#D5EBCB',
  surface: '#F1FBEA',

  // Glass
  glassBg: 'rgba(255, 255, 255, 0.72)',
  glassBgStrong: 'rgba(255, 255, 255, 0.88)',
  glassBorder: 'rgba(255, 255, 255, 0.85)',
  glassHairline: 'rgba(23, 35, 45, 0.08)',
  glow: 'rgba(8, 123, 46, 0.35)',
  glowSoft: 'rgba(8, 123, 46, 0.18)',
  shadow: 'rgba(7, 91, 37, 0.10)',
} as const;

/** Corner radii: cards 16–22px. */
export const GlossyRadii = { sm: 10, md: 16, lg: 20, xl: 22, pill: 999 } as const;

/** Motion: subtle, 140–260ms, ease. */
export const GlossyMotion = {
  fast: 140,
  base: 180,
  slow: 260,
  easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;

/** Gradients may only use white and orange. */
export const GlossyGradients = {
  canvas: ['#F1FBEA', '#F8FDF4', '#F1FBEA'] as const,
  primaryButton: ['#198C32', '#087B2E'] as const,
  header: ['#FFFFFF', '#FFFFFF'] as const,
  softCard: ['rgba(255,255,255,0.96)', 'rgba(241,251,234,0.85)'] as const,
  activeNav: ['#F1FBEA', '#DDF5D0'] as const,
} as const;

/** Web-only glass + glow styles (React Native Web accepts CSS properties). Undefined on native. */
const isWeb = typeof document !== 'undefined';

export const GlossyWeb = {
  glass: (blurPx = 16): any =>
    isWeb
      ? {
          backdropFilter: `blur(${blurPx}px) saturate(1.1)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(1.1)`,
          boxShadow: '0 6px 24px rgba(7, 91, 37, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          transition: `transform ${GlossyMotion.base}ms ${GlossyMotion.easing}, box-shadow ${GlossyMotion.base}ms ${GlossyMotion.easing}, border-color ${GlossyMotion.base}ms ease`,
        }
      : undefined,
  primaryGlow: (): any =>
    isWeb
      ? {
          boxShadow: '0 6px 18px rgba(8, 123, 46, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
          transition: `transform ${GlossyMotion.fast}ms ${GlossyMotion.easing}, box-shadow ${GlossyMotion.base}ms ease, background-color ${GlossyMotion.base}ms ease`,
        }
      : undefined,
  focusRing: (): any =>
    isWeb
      ? { outlineStyle: 'solid', outlineWidth: 0, boxShadow: '0 0 0 3px rgba(8, 123, 46, 0.22)' }
      : undefined,
} as const;

/** Native shadow equivalents. */
export const GlossyShadow = {
  card: { shadowColor: '#075B25', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.09, shadowRadius: 18, elevation: 3 },
  glow: { shadowColor: '#087B2E', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 14, elevation: 6 },
} as const;
