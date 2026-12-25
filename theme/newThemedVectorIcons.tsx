/** Themed '@expo/vector-icons': icons without an explicit colour default to black (the theme's text colour; light in dark mode). */
import React from 'react';
import * as V from '@expo/vector-icons';
import { useOnAccent, useThemeMapping } from '@/theme/newNoTheme';
import { mapColor, mapStyle, onAccentColor } from '@/services/newThemeColorMapping';

export * from '@expo/vector-icons';

function themeIcon(Icon: any) {
  const T = React.forwardRef<any, Record<string, any>>((props, ref) => {
    const mode = useThemeMapping();
    const onAccent = useOnAccent();
    if (!mode) return <Icon ref={ref} {...props} />;
    let color = mapColor(typeof props.color === 'string' ? props.color : '#000000', 'icon', mode);
    if (onAccent) color = onAccentColor(color, mode);
    return <Icon ref={ref} {...props} color={color} style={mapStyle(props.style, mode, onAccent)} />;
  });
  for (const k of Object.getOwnPropertyNames(Icon)) {
    if (['length', 'name', 'prototype', 'caller', 'arguments', '$$typeof', 'render', 'displayName'].includes(k)) continue;
    try { (T as any)[k] = Icon[k]; } catch { /* read-only static */ }
  }
  T.displayName = `Themed(${Icon.displayName || Icon.name || 'Icon'})`;
  return T as any;
}

const all = V as unknown as Record<string, any>;
export const Ionicons: typeof V.Ionicons = themeIcon(all.Ionicons);
export const MaterialIcons: typeof V.MaterialIcons = themeIcon(all.MaterialIcons);
export const MaterialCommunityIcons: typeof V.MaterialCommunityIcons = themeIcon(all.MaterialCommunityIcons);
export const FontAwesome: typeof V.FontAwesome = themeIcon(all.FontAwesome);
export const FontAwesome5: typeof V.FontAwesome5 = themeIcon(all.FontAwesome5);
export const Feather: typeof V.Feather = themeIcon(all.Feather);
export const AntDesign: typeof V.AntDesign = themeIcon(all.AntDesign);
export const Entypo: typeof V.Entypo = themeIcon(all.Entypo);
export const Octicons: typeof V.Octicons = themeIcon(all.Octicons);
export const SimpleLineIcons: typeof V.SimpleLineIcons = themeIcon(all.SimpleLineIcons);
