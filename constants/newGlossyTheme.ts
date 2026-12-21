/**
 * PicklePro — Glossy White & Orange Glassmorphism (single source of truth).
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
  orange: '#FF7900',
  orangeHover: '#E56A00', // pressed / hover fill; also ≥3:1 for icons on white
  orangeText: '#B84F00', // AA-safe orange for small text on white
  orangeSoft: '#FFF4EA', // very light orange wash (selected rows, soft badges)
  orangeTint: '#FFE4CC', // light orange (chips, progress tracks)
  orangeBorder: '#FFD0A6', // orange-tinted hairline

  // Neutrals
  text: '#17232D',
  textSecondary: '#64748B',
  border: '#EAEAEA',
  surface: '#F8F9FA',

  // Glass
  glassBg: 'rgba(255, 255, 255, 0.72)',
  glassBgStrong: 'rgba(255, 255, 255, 0.88)',
  glassBorder: 'rgba(255, 255, 255, 0.85)',
  glassHairline: 'rgba(23, 35, 45, 0.08)',
  glow: 'rgba(255, 121, 0, 0.35)',
  glowSoft: 'rgba(255, 121, 0, 0.18)',
  shadow: 'rgba(23, 35, 45, 0.08)',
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
  canvas: ['#FFFFFF', '#FFFBF7', '#FFF4EA'] as const,
  primaryButton: ['#FF7900', '#E56A00'] as const,
  header: ['#FFFFFF', '#FFFFFF'] as const,
  softCard: ['rgba(255,255,255,0.92)', 'rgba(255,244,234,0.78)'] as const,
  activeNav: ['#FFF4EA', '#FFE4CC'] as const,
} as const;

/** Web-only glass + glow styles (React Native Web accepts CSS properties). Undefined on native. */
const isWeb = typeof document !== 'undefined';

export const GlossyWeb = {
  glass: (blurPx = 16): any =>
    isWeb
      ? {
          backdropFilter: `blur(${blurPx}px) saturate(1.1)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(1.1)`,
          boxShadow: '0 6px 24px rgba(23, 35, 45, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          transition: `transform ${GlossyMotion.base}ms ${GlossyMotion.easing}, box-shadow ${GlossyMotion.base}ms ${GlossyMotion.easing}, border-color ${GlossyMotion.base}ms ease`,
        }
      : undefined,
  primaryGlow: (): any =>
    isWeb
      ? {
          boxShadow: '0 6px 18px rgba(255, 121, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
          transition: `transform ${GlossyMotion.fast}ms ${GlossyMotion.easing}, box-shadow ${GlossyMotion.base}ms ease, background-color ${GlossyMotion.base}ms ease`,
        }
      : undefined,
  focusRing: (): any =>
    isWeb
      ? { outlineStyle: 'solid', outlineWidth: 0, boxShadow: '0 0 0 3px rgba(255, 121, 0, 0.22)' }
      : undefined,
} as const;

/** Native shadow equivalents. */
export const GlossyShadow = {
  card: { shadowColor: '#17232D', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.07, shadowRadius: 18, elevation: 3 },
  glow: { shadowColor: '#FF7900', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 14, elevation: 6 },
} as const;
