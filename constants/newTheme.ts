/**
 * PicklePro — Glossy White & Orange palette (compatibility layer).
 *
 * Token NAMES are unchanged so the existing screens keep compiling; every VALUE now resolves to the
 * single glossy theme in ./newGlossyTheme: white + orange (#FF7900) + neutrals. The legacy
 * emerald / blue / purple / gold names are therefore aliases of orange, white or neutral values.
 * See newGlossyTheme.ts for the contrast measurements.
 */
import { Glossy } from './newGlossyTheme';

export const PRIMARY_MINT = Glossy.orangeTint;
export const PRIMARY_FOREST = Glossy.orange;
export const PRIMARY_CREAM = Glossy.white;
export const PRIMARY_LIGHT_MINT = Glossy.orangeSoft;

/** Headers are white glass with an orange accent (no dark/green header bars). */
export const FOREST_GREEN_HEADER = Glossy.white;
export const FOREST_GREEN_HEADER_DARK = Glossy.surface;
export const HEADER_BORDER_GOLD = Glossy.border;
export const HEADER_GOLD_ACCENT = Glossy.orange;

export const FreshMintTheme = {
  mint: PRIMARY_MINT,
  forest: Glossy.text,
  cream: PRIMARY_CREAM,
  lightMint: PRIMARY_LIGHT_MINT,

  forestDark: Glossy.orangeHover,
  forestMid: Glossy.orange,
  forestSoftText: Glossy.textSecondary,
  forestMutedText: Glossy.textSecondary,
  mintDeep: Glossy.orange,
  mintBorder: Glossy.orangeBorder,
  lightMintBorder: Glossy.border,
  creamSurface: Glossy.white,
  cardWhite: Glossy.white,
  forestShadow: Glossy.shadow,
  forestShadowStrong: Glossy.glow,
} as const;

export const BrandPalette = {
  // Brand
  emerald: Glossy.orange,
  blue: Glossy.orange,
  purple: Glossy.orange,
  white: Glossy.white,
  warmCream: Glossy.white,
  darkText: Glossy.text,

  // Compatibility token names
  mint: PRIMARY_MINT,
  forest: Glossy.orange,
  cream: Glossy.white,
  lightMint: PRIMARY_LIGHT_MINT,
  forestDark: Glossy.orangeHover,
  forestMid: Glossy.orange,

  // Orange scale (was emerald)
  emeraldDark: Glossy.orangeHover,
  emeraldDeep: Glossy.orangeText,
  emeraldSoft: Glossy.orangeSoft,
  emeraldTint: Glossy.orangeTint,
  emeraldBorder: Glossy.orangeBorder,
  borderEmerald: Glossy.orangeBorder,

  // Orange scale (was blue)
  blueDark: Glossy.orangeHover,
  blueDeep: Glossy.orangeText,
  blueSoft: Glossy.orangeSoft,
  blueTint: Glossy.orangeTint,
  blueBorder: Glossy.orangeBorder,
  borderBlue: Glossy.orangeBorder,

  // Orange scale (was purple)
  purpleDark: Glossy.orangeHover,
  purpleDeep: Glossy.orangeText,
  purpleSoft: Glossy.orangeSoft,
  purpleTint: Glossy.orangeTint,
  purpleBorder: Glossy.orangeBorder,
  borderPurple: Glossy.orangeBorder,

  // Neutral surfaces & typography
  canvasBg: Glossy.white,
  surfaceMuted: Glossy.surface,
  creamDeep: Glossy.surface,
  creamBorder: Glossy.border,
  borderCream: Glossy.border,
  textDark: Glossy.text,
  textSecondary: Glossy.textSecondary,
  textMuted: Glossy.textSecondary,
  textOnColor: Glossy.white,
  textOnColorSoft: 'rgba(255, 255, 255, 0.92)',
  textOnColorMuted: 'rgba(255, 255, 255, 0.82)',
  border: Glossy.border,
  borderLight: Glossy.surface,
  borderMedium: Glossy.border,

  // Semantic: no red/yellow brand colours. Warnings are orange; errors are charcoal on a neutral
  // surface with a strong border. Every status also carries a text label and an icon.
  warning: Glossy.orangeHover,
  amberText: Glossy.orangeText,
  amberBg: Glossy.orangeSoft,
  amberBorder: Glossy.orangeBorder,
  danger: Glossy.text,
  dangerDark: Glossy.text,
  dangerBg: Glossy.surface,
  dangerSoft: Glossy.surface,
  dangerBorder: Glossy.textSecondary,
} as const;

export const ZoneGradients = {
  forestHeader: [Glossy.white, Glossy.white] as const,
  mintHighlight: [Glossy.orangeSoft, Glossy.orangeTint] as const,
  creamSurface: [Glossy.white, Glossy.surface] as const,

  emeraldTop: [Glossy.white, Glossy.white] as const,
  blueMiddle: [Glossy.orange, Glossy.orangeHover] as const,
  purpleBottom: [Glossy.orange, Glossy.orangeHover] as const,
  verticalBackdrop: ['#FFFFFF', '#FFFFFF', '#FFFBF7', '#FFF4EA', '#FFFFFF'] as const,
  mangoPromo: [Glossy.orange, Glossy.orangeHover] as const,
} as const;
