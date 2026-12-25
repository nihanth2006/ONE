/**
 * MA INTI PACHALLU — brand design tokens (single source of truth for the green design language).
 * Every role (customer, manufacturer, supplier, admin, shop owner) uses these tokens through
 * newGlossyTheme (legacy aliases), BrandHeader and the floating navigation.
 */
export const BrandColors = {
  deepGreen: '#075B25',
  brandGreen: '#087B2E',
  freshGreen: '#198C32',
  lightGreen: '#DDF5D0',
  softMint: '#F1FBEA',
  white: '#FFFFFF',
  darkText: '#173B22',
  mutedText: '#5B7262',
  greenBorder: '#BFE3B2',
  greenHairline: 'rgba(8, 123, 46, 0.16)',
  // Real business status colours: use ONLY to communicate an actual status.
  statusRed: '#B3261E',
  statusRedBg: '#FDECEA',
  statusAmber: '#8A5A00',
  statusAmberBg: '#FFF4D6',
} as const;

export const BrandGradients = {
  header: ['#075B25', '#087B2E', '#198C32'] as const,
  primaryButton: ['#0E8330', '#087B2E'] as const,
  canvas: ['#F1FBEA', '#F8FDF4', '#F1FBEA'] as const,
} as const;

export const BrandSpacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const BrandRadii = { sm: 10, md: 14, lg: 18, xl: 22, pill: 999 } as const;
export const BrandIconSizes = { sm: 16, md: 20, lg: 24, nav: 24 } as const;

export const BrandShadows = {
  card: { shadowColor: '#075B25', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 14, elevation: 3 },
  floating: { shadowColor: '#075B25', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.22, shadowRadius: 18, elevation: 10 },
} as const;

/** Layout constants shared by the header and the floating navigation. */
export const BrandLayout = {
  headerContentHeight: 64, // below the status bar / safe-area inset
  headerWaveHeight: 26,
  headerWaveHeightSmall: 18,
  logoAspect: 2000 / 667, // the official logo asset is 2000 x 667 and is never stretched
  navPillHeight: 56,
  navButtonSize: 56,
  navIconSize: 24,
  navBottomGap: 16,
  navRightGap: 16,
  navAnimationMs: 300,
  contentBottomPadding: 112, // keeps content clear of the collapsed button and the expanded pill
} as const;
