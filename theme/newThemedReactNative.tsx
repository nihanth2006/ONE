/**
 * Themed drop-in for 'react-native'. Metro redirects every app-source import of 'react-native' here (metro.config.js),
 * so all screens, cards, forms, modals and navigation bars follow the global light / dark mode without being edited.
 * Light mode renders the original component untouched. Dark mode maps the light-palette colours (see
 * services/newThemeColorMapping.ts) at render time. Only components whose mode changes re-render (no remount,
 * navigation and form state are kept).
 */
import React from 'react';
import * as RN from 'react-native';
import { useDarkMapping } from '@/theme/newNoTheme';
import { mapColorForDark, mapStyleForDark, mapStylePropForDark } from '@/services/newThemeColorMapping';

export * from 'react-native';

type AnyProps = Record<string, any>;

function themed(Base: any, styleProps: string[], colorProps: string[] = [], name = 'Themed') {
  const C = React.forwardRef<any, AnyProps>((props, ref) => {
    const dark = useDarkMapping();
    if (!dark) return <Base ref={ref} {...props} />;
    const next: AnyProps = { ...props };
    for (const k of styleProps) if (props[k] != null) next[k] = mapStylePropForDark(props[k]);
    for (const k of colorProps) {
      const v = props[k];
      if (typeof v === 'string') next[k] = mapColorForDark(v, 'text');
      else if (Array.isArray(v)) next[k] = v.map((c) => (typeof c === 'string' ? mapColorForDark(c, 'text') : c));
    }
    return <Base ref={ref} {...next} />;
  });
  C.displayName = `${name}(${Base.displayName || Base.name || 'Component'})`;
  return C as any;
}

const LIST_STYLES = ['style', 'contentContainerStyle', 'columnWrapperStyle', 'ListHeaderComponentStyle', 'ListFooterComponentStyle'];

export const View: typeof RN.View = themed(RN.View, ['style']);
export const Text: typeof RN.Text = themed(RN.Text, ['style']);
export const TextInput: typeof RN.TextInput = themed(RN.TextInput, ['style'], ['placeholderTextColor']);
export const Pressable: typeof RN.Pressable = themed(RN.Pressable, ['style']);
export const TouchableOpacity: typeof RN.TouchableOpacity = themed(RN.TouchableOpacity, ['style']);
export const TouchableHighlight: typeof RN.TouchableHighlight = themed(RN.TouchableHighlight, ['style']);
export const ScrollView: typeof RN.ScrollView = themed(RN.ScrollView, ['style', 'contentContainerStyle']);
export const FlatList: typeof RN.FlatList = themed(RN.FlatList, LIST_STYLES);
export const SectionList: typeof RN.SectionList = themed(RN.SectionList, LIST_STYLES);
export const Image: typeof RN.Image = themed(RN.Image, ['style'], ['tintColor']);
export const ImageBackground: typeof RN.ImageBackground = themed(RN.ImageBackground, ['style', 'imageStyle']);
export const KeyboardAvoidingView: typeof RN.KeyboardAvoidingView = themed(RN.KeyboardAvoidingView, ['style', 'contentContainerStyle']);
export const ActivityIndicator: typeof RN.ActivityIndicator = themed(RN.ActivityIndicator, ['style'], ['color']);
export const RefreshControl: typeof RN.RefreshControl = themed(RN.RefreshControl, [], ['tintColor', 'titleColor', 'colors']);

const A = RN.Animated as any;
export const Animated: typeof RN.Animated = {
  ...A,
  View: A.createAnimatedComponent(View),
  Text: A.createAnimatedComponent(Text),
  ScrollView: A.createAnimatedComponent(ScrollView),
  Image: A.createAnimatedComponent(Image),
};
