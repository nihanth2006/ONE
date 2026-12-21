import {
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
} from './newTheme';
import { Glossy, GlossyGradients } from './newGlossyTheme';

/**
 * Glossy White & Orange glass system: frosted semi-transparent white cards with backdrop blur,
 * thin translucent borders, soft shadows and an orange glow on primary actions.
 * Gradients use only white and orange.
 */
export const GLASS_PALETTE = {
  mint: PRIMARY_MINT,
  forest: PRIMARY_FOREST,
  cream: PRIMARY_CREAM,
  lightMint: PRIMARY_LIGHT_MINT,

  lightGlassBg: Glossy.glassBg,
  elevatedGlassBg: Glossy.glassBgStrong,
  subtleGlassBg: 'rgba(255, 255, 255, 0.62)',
  inputGlassBg: 'rgba(255, 255, 255, 0.96)',
  darkForestGlassBg: Glossy.orange,
  navCapsuleGlassBg: Glossy.glassBgStrong,

  reflectiveWhiteBorder: Glossy.glassBorder,
  reflectiveWhiteSoft: 'rgba(255, 255, 255, 0.70)',
  luminousMintBorder: Glossy.border,
  luminousMintRim: 'rgba(234, 234, 234, 0.85)',

  mintHalo: Glossy.glow,
  forestDepth: Glossy.shadow,
} as const;

export const GLASS_GRADIENTS = {
  lightCard: ['rgba(255, 255, 255, 0.92)', 'rgba(255, 255, 255, 0.84)', 'rgba(255, 244, 234, 0.70)'] as const,
  elevatedCard: ['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.88)', 'rgba(255, 244, 234, 0.74)'] as const,
  darkForestHeader: GlossyGradients.header,
  primaryButton: GlossyGradients.primaryButton,
  darkForestButton: GlossyGradients.primaryButton,
  secondaryButton: ['rgba(255, 255, 255, 0.98)', 'rgba(255, 255, 255, 0.94)'] as const,
  activeNavPill: GlossyGradients.activeNav,
  purpleCapsule: GlossyGradients.primaryButton,
  ambientCanvas: GlossyGradients.canvas,
} as const;

const isWeb = typeof document !== 'undefined';

export const UltraGlass = {
  card: (blurPx = 14) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 4px 16px rgba(23, 35, 45, 0.06)',
          transition: 'transform 160ms ease, box-shadow 180ms ease, border-color 180ms ease',
        } as any)
      : undefined,

  elevated: (blurPx = 16) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 8px 24px rgba(23, 35, 45, 0.08)',
          transition: 'transform 160ms ease, box-shadow 180ms ease, border-color 180ms ease',
        } as any)
      : undefined,

  darkForest: (_blurPx = 14) =>
    isWeb
      ? ({
          boxShadow: '0 4px 14px rgba(255, 121, 0, 0.22)',
          transition: 'transform 160ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  capsule: (_blurPx = 18) =>
    isWeb
      ? ({
          boxShadow: '0 10px 26px rgba(23, 35, 45, 0.12)',
        } as any)
      : undefined,

  activeNavPill: () =>
    isWeb
      ? ({
          boxShadow: '0 2px 8px rgba(23, 35, 45, 0.10)',
        } as any)
      : undefined,

  input: (blurPx = 12) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 2px 10px rgba(23, 35, 45, 0.05)',
          transition: 'border-color 160ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  buttonPrimary: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          boxShadow: '0 6px 18px rgba(255, 121, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
          transition: 'transform 140ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  buttonSecondary: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          boxShadow: '0 2px 8px rgba(23, 35, 45, 0.06)',
          transition: 'transform 140ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  pill: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        } as any)
      : undefined,

  avatarGlow: (_size?: number) =>
    isWeb
      ? ({
          boxShadow:
            '0 0 0 2px #FFFFFF, 0 0 22px rgba(255, 121, 0, 0.45), 0 4px 12px rgba(23, 35, 45, 0.14)',
        } as any)
      : undefined,
} as const;

let glassStylesInjected = false;

export function injectNewGlassStyles(): void {
  if (!isWeb || glassStylesInjected || typeof document === 'undefined') return;
  glassStylesInjected = true;
}
