/**
 * Themed drop-in for 'react-native'. Metro redirects every app-source import of 'react-native' here (metro.config.js),
 * so all screens, cards, forms, modals and navigation bars follow the global light / dark mode without being edited.
 * Light mode renders the original component untouched. Dark mode maps the light-palette colours (see
 * services/newThemeColorMapping.ts) at render time. Only components whose mode changes re-render (no remount,
 * navigation and form state are kept).
 */
import React from 'react';
import * as RN from 'react-native';
import { InsideTextProvider, OnAccentProvider, useInsideText, useOnAccent, useThemeMapping } from '@/theme/newNoTheme';
import { DarkTheme, LightTheme } from '@/constants/newThemePalette';
import {
  isAccentSurface,
  mapColor,
  mapStyleProp,
  onAccentColor,
  paintsOpaqueBackground,
  type ColorRole,
} from '@/services/newThemeColorMapping';

export * from 'react-native';

type AnyProps = Record<string, any>;

/**
 * Wraps a React Native component so its colours follow the active theme (light OR dark).
 *  - style props are translated from the app's legacy brand colours to the theme tokens,
 *  - colour props (placeholder, spinner, tint ...) likewise,
 *  - a container that paints its own opaque background tells its descendants whether it is a bright-accent
 *    surface (dark-mode buttons), so white labels / icons on it flip to the dark on-accent colour.
 * The provider is rendered whenever the SOURCE style has an opaque background (independent of the mode) so that
 * switching light <-> dark never changes the element tree: no remount, form state and navigation are kept.
 */
function themed(
  Base: any,
  styleProps: string[],
  colorProps: string[] = [],
  name = 'Themed',
  opts: { container?: boolean; colorRole?: ColorRole } = {}
) {
  const colorRole: ColorRole = opts.colorRole ?? 'text';
  const C = React.forwardRef<any, AnyProps>((props, ref) => {
    const mode = useThemeMapping();
    const parentOnAccent = useOnAccent();
    if (!mode) return <Base ref={ref} {...props} />;
    const next: AnyProps = { ...props };
    for (const k of styleProps) if (props[k] != null) next[k] = mapStyleProp(props[k], mode, parentOnAccent);
    for (const k of colorProps) {
      const v = props[k];
      const role: ColorRole = k === 'placeholderTextColor' || k === 'titleColor' ? 'text' : colorRole;
      const one = (c: string) => {
        const m = mapColor(c, role, mode);
        return parentOnAccent && role !== 'text' ? onAccentColor(m, mode) : m;
      };
      if (typeof v === 'string') next[k] = one(v);
      else if (Array.isArray(v)) next[k] = v.map((c) => (typeof c === 'string' ? one(c) : c));
    }
    const node = <Base ref={ref} {...next} />;
    if (opts.container && paintsOpaqueBackground(props.style)) {
      return <OnAccentProvider value={isAccentSurface(props.style, mode)}>{node}</OnAccentProvider>;
    }
    return node;
  });
  C.displayName = `${name}(${Base.displayName || Base.name || 'Component'})`;
  return C as any;
}

const LIST_STYLES = ['style', 'contentContainerStyle', 'columnWrapperStyle', 'ListHeaderComponentStyle', 'ListFooterComponentStyle'];

export const View: typeof RN.View = themed(RN.View, ['style'], [], 'Themed', { container: true });
const BaseThemedText: any = themed(RN.Text, ['style']);
/**
 * Text that does not set a colour would render in the platform default (pure black) in both modes. A top-level Text
 * gets the theme's primary text colour as its default; a nested Text keeps inheriting from its parent Text.
 */
export const Text: typeof RN.Text = React.forwardRef<any, AnyProps>((props, ref) => {
  const mode = useThemeMapping();
  const inside = useInsideText();
  if (!mode) return <BaseThemedText ref={ref} {...props} />;
  const base = inside ? props.style : [{ color: mode === 'dark' ? DarkTheme.text : LightTheme.text }, props.style];
  return (
    <InsideTextProvider>
      <BaseThemedText ref={ref} {...props} style={base} />
    </InsideTextProvider>
  );
}) as any;
export const TextInput: typeof RN.TextInput = themed(RN.TextInput, ['style'], ['placeholderTextColor']);
export const Pressable: typeof RN.Pressable = themed(RN.Pressable, ['style'], [], 'Themed', { container: true });
export const TouchableOpacity: typeof RN.TouchableOpacity = themed(RN.TouchableOpacity, ['style'], [], 'Themed', { container: true });
export const TouchableHighlight: typeof RN.TouchableHighlight = themed(RN.TouchableHighlight, ['style'], [], 'Themed', { container: true });
export const ScrollView: typeof RN.ScrollView = themed(RN.ScrollView, ['style', 'contentContainerStyle']);
export const FlatList: typeof RN.FlatList = themed(RN.FlatList, LIST_STYLES);
export const SectionList: typeof RN.SectionList = themed(RN.SectionList, LIST_STYLES);
export const Image: typeof RN.Image = themed(RN.Image, ['style'], ['tintColor'], 'Themed', { colorRole: 'icon' });
export const ImageBackground: typeof RN.ImageBackground = themed(RN.ImageBackground, ['style', 'imageStyle']);
export const KeyboardAvoidingView: typeof RN.KeyboardAvoidingView = themed(RN.KeyboardAvoidingView, ['style', 'contentContainerStyle']);
export const ActivityIndicator: typeof RN.ActivityIndicator = themed(RN.ActivityIndicator, ['style'], ['color'], 'Themed', { colorRole: 'icon' });
export const RefreshControl: typeof RN.RefreshControl = themed(RN.RefreshControl, [], ['tintColor', 'titleColor', 'colors'], 'Themed', { colorRole: 'icon' });

const A = RN.Animated as any;
export const Animated: typeof RN.Animated = {
  ...A,
  View: A.createAnimatedComponent(View),
  Text: A.createAnimatedComponent(Text),
  ScrollView: A.createAnimatedComponent(ScrollView),
  Image: A.createAnimatedComponent(Image),
};
