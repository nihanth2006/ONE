import { Platform, StyleSheet } from 'react-native';

/**
 * Customer styles (legacy 'royal' names) — values now follow the single Glossy White & Orange theme.
 */
export const CustomerRoyalPalette = {
  // Primary palette (legacy names; values are the glossy white & orange theme)
  deepEmerald: '#FF7900',
  royalForest: '#FF7900',
  richLeaf: '#FF7900',
  royalGold: '#FF7900',
  brightGold: '#FFE4CC',
  warmCream: '#FFFFFF',
  ivoryWhite: '#FFFFFF',
  darkText: '#17232D',

  // Borders & accents
  goldBorder: '#EAEAEA',
  goldBorderLight: 'rgba(255, 121, 0, 0.35)',
  goldBorderSubtle: 'rgba(234, 234, 234, 0.9)',
  goldBorderRich: '#FF7900',
  goldHighlight: '#F8F9FA',
  goldGlow: 'rgba(255, 121, 0, 0.28)',

  // Badges & actions (no blue / purple / red / green)
  notificationPurple: '#FF7900',
  cartBlue: '#FF7900',
  dangerRed: '#17232D',
  dangerRedBg: '#F8F9FA',
  dangerRedBorder: '#FF7900',
  successGreen: '#FF7900',
  successGreenBg: '#F8F9FA',
  amberWarning: '#FF7900',
  amberBg: '#F8F9FA',
  textMuted: '#FF7900',
  textSecondary: '#FF7900',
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
        boxShadow: '0 4px 16px rgba(255, 121, 0, 0.08), 0 1px 3px rgba(255, 121, 0, 0.15)',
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
        boxShadow: '0 8px 24px rgba(255, 121, 0, 0.22), inset 0 1px 1px rgba(255, 121, 0, 0.35)',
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
