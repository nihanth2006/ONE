import { Platform, StyleSheet } from '@/theme/newThemedReactNative';

/**
 * Customer styles (legacy 'royal' names) — values now follow the single Glossy White & Orange theme.
 */
export const CustomerRoyalPalette = {
  // Primary palette (legacy names; values are the glossy white & orange theme)
  deepEmerald: '#087B2E',
  royalForest: '#087B2E',
  richLeaf: '#087B2E',
  royalGold: '#087B2E',
  brightGold: '#DDF5D0',
  warmCream: '#FFFFFF',
  ivoryWhite: '#FFFFFF',
  darkText: '#173B22',

  // Borders & accents
  goldBorder: '#D5EBCB',
  goldBorderLight: 'rgba(8, 123, 46, 0.35)',
  goldBorderSubtle: 'rgba(234, 234, 234, 0.9)',
  goldBorderRich: '#087B2E',
  goldHighlight: '#F1FBEA',
  goldGlow: 'rgba(8, 123, 46, 0.28)',

  // Badges & actions (no blue / purple / red / green)
  notificationPurple: '#087B2E',
  cartBlue: '#087B2E',
  dangerRed: '#173B22',
  dangerRedBg: '#F1FBEA',
  dangerRedBorder: '#087B2E',
  successGreen: '#087B2E',
  successGreenBg: '#F1FBEA',
  amberWarning: '#087B2E',
  amberBg: '#F1FBEA',
  textMuted: '#4F6A57',
  textSecondary: '#4F6A57',
} as const;

export const CustomerRoyalStyles = StyleSheet.create({
  // Solid Ivory / Warm Cream Card with Royal Gold Outline
  cardIvory: {
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    ...Platform.select({
      web: {
        boxShadow: '0 4px 16px rgba(8, 123, 46, 0.08), 0 1px 3px rgba(8, 123, 46, 0.15)',
      } as any,
      default: {
        shadowColor: CustomerRoyalPalette.royalForest,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 3,
      },
    }),
  },

  // Deep Forest Green Card with Royal Gold Outline
  cardForest: {
    backgroundColor: CustomerRoyalPalette.royalForest,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    ...Platform.select({
      web: {
        boxShadow: '0 8px 24px rgba(8, 123, 46, 0.22), inset 0 1px 1px rgba(8, 123, 46, 0.35)',
      } as any,
      default: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 14,
        elevation: 5,
      },
    }),
  },

  // Leaf Badge for section titles: 🌿 TEXT 🌿
  leafBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.royalForest,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
    alignSelf: 'flex-start',
  },
  leafBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 0.8,
    color: CustomerRoyalPalette.brightGold,
  },

  // Gold Pill Action Button (e.g., "All 56 ➔", "Explore ➔")
  goldPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.brightGold,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  goldPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: CustomerRoyalPalette.darkText,
  },

  // Green Emerald Pill Button (e.g., "Shop Mango ➔")
  greenPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.deepEmerald,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  greenPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
    color: '#FFFFFF',
  },

  // Cream Pill Button (e.g., "🎯 Taste Matcher")
  creamPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.warmCream,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  creamPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
    color: CustomerRoyalPalette.darkText,
  },

  // Search Bar Shell
  searchBar: {
    height: 48,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  // Round Search Go Button
  searchGoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: CustomerRoyalPalette.deepEmerald,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
