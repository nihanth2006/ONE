# MA INTI PACHALLU: complete app colour theme update

Colour only. No layout, typography, navigation, images, animation, business logic, Supabase schema/RLS/Edge Functions, auth or permissions were touched.

## Palette (exact values you supplied)

| Token | Light | Dark |
|---|---|---|
| Main background | `#FFFFFF` | `#0B0F0C` |
| Secondary background | `#FFF8E6` | `#12281A` |
| Cards | `#E6F6E9` | `#1F3F2A` |
| Card shadows | `#DBF1DE` | `#061008` |
| Primary buttons / selected | `#148A3A` | `#22C55E` |
| Primary text | `#0D0D0D` | `#F5F5F5` |
| Secondary text | `#444444` | `#C5CEC7` |
| Borders / dividers | `#E5E5E0` | `#31543A` |
| Highlights | `#FFF8E6` | `#FFF8E6` |

Single source: `constants/newThemePalette.ts` (`LightTheme`, `DarkTheme`, `HeaderGradients`).

## How it is applied (one system, every role)

The 280+ screens are written against the app's legacy brand colours. Rather than hand-edit hundreds of files (and risk drift), the existing themed wrappers (`theme/newThemed*.tsx`, installed by `metro.config.js` for every `react-native` import) now translate each legacy colour to the token **in both modes**, at render time, through `services/newThemeColorMapping.ts`. Roles are mapped separately: background, text, icon, border, shadow, gradient. Alpha is preserved. Status colours (red / amber) and product photos / jars (`NewNoTheme`) are left as authored in light mode.

- Page white, mint surfaces to white; white cards to light green; soft chips and tracks to cream; action greens to the fresh green; text to black / dark grey; borders to soft neutral; shadows to the soft-green shadow.
- Dark: page to deep black-green; soft surfaces to dark green; cards to card green; action greens to bright green; text to soft white / muted grey; borders to muted green; shadows to subtle dark.
- **On-accent text:** white on `#22C55E` is only about 2:1, so labels and icons inside a bright-green button flip to `#0B0F0C` (about 9:1) in dark mode only.
- **Banners / hero cards** (large padded rounded blocks) become card green in dark mode instead of a huge bright-green slab.
- **Default text** with no colour set now uses the theme text colour (it used to be pure black in dark mode on a few screens).
- Header / hero gradients use the mode ramp. Light: `#0F6B2D`, `#148A3A`, `#1C9A47`. Dark: `#0B0F0C`, `#12281A`, `#1F3F2A`.
- Web document background, `color-scheme` and `theme-color` meta, the theme transition veil and navigator stack backgrounds use the same tokens.

## Colours I had to derive (not in your table), please confirm

- `#0F7A32`: green **text** on white / cream / light-green (`#148A3A` text on white is 4.44:1, below AA 4.5:1). Icons and fills use the exact `#148A3A`.
- `#0F6B2D` and `#1C9A47`: deep and light ends of the light-mode header / hero gradient (a flat `#148A3A` has no depth and white titles need at least 6:1).
- Light-mode card shadow: your `#DBF1DE` is a very pale green, so on a white page the shadow is subtle by design (the existing opacities are kept).
- The reference image did not arrive with the message, so only the tables above were used.

## Files modified

`constants/newThemePalette.ts`, `services/newThemeColorMapping.ts`, `services/newThemeColorMapping.test.ts`, `theme/newNoTheme.tsx`, `theme/newThemedReactNative.tsx`, `theme/newThemedLinearGradient.tsx`, `theme/newThemedVectorIcons.tsx`, `theme/newThemedExpoImage.tsx`, `theme/newThemedSafeAreaContext.tsx`, `theme/newUseThemedColor.ts`, `store/newThemeStore.ts`, `components/brand/newThemeTransitionVeil.tsx`, this report.

No screen file was edited. Reusable components (headers, cards, buttons, inputs, chips, modals, tabs, badges) pick the tokens up through the wrappers.

## Remaining hardcoded colours (by design, translated at render time)

Legacy brand hex still present in `app/` + `components/` source (count of occurrences): `#087B2E` 275, `#FFFFFF` 264, `#075B25` 220, `#F1FBEA` 210, `#173B22` 199, `#4F6A57` 102, `#BFE3B2` 97, `#D5EBCB` 81, `#DDF5D0` 48. Plus one-offs: `#9A2A12` 13 (rust, error / warning), `#0E6626` 10, `#E7E1D2` 7, `#ECEFEA` 6, `#D4AF37` 6 (gold accent, kept). These are not shown to the user: the wrappers replace them with the tokens. They would show unchanged only where a colour bypasses the wrappers (native navigator chrome, third-party components, SVG `fill` props, `StatusBar`, or content inside `NewNoTheme`). Cleaning the source literals to token imports is possible but is a large mechanical change with no visual benefit.

## Verification (what was and was not done)

- Unit tests: `services/newThemeColorMapping.test.ts` 32 tests pass (exact token values, light + dark mapping, shadows, gradients, on-accent flip, banner rule, WCAG 4.5:1 on 13 real text / surface pairs per mode). Full suite 683 tests: 682 pass; 1 pre-existing failure (`services/newTasteMatcher.test.ts` imports `bun:test`). `tsc`: 0 errors.
- Browser render check (Playwright, 390 px, light and dark, screenshots viewed) with **mocked / empty** Supabase responses, so this checks colour and layout, not data:
  - Customer: Explore, Cart, Profile (Home redirects to the location-permission screen in this harness).
  - Manufacturer: Home, More, Inventory, Recipes.
  - Shop Owner: Home, Marketplace, Stock, More.
  - Super Admin: Approvals, Analytics, Supplier approvals.
  - Supplier: **only the Verification Status screen** could be rendered; the harness could not get past the approval gate, so the Supplier home, orders, deliveries and hub screens were **not** visually checked. They use the same shared components and wrappers.
- Not checked: widths other than 390 px, screens with real populated data (tables, charts, status badges with live rows), modals and dropdowns opened by interaction, the native iOS / Android apps (web only).
