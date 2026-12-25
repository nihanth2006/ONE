import React from 'react';
import { Image as BaseImage } from 'expo-image';
import { useThemeMapping } from '@/theme/newNoTheme';
import { mapColor, mapStyleProp } from '@/services/newThemeColorMapping';

export * from 'expo-image';

const Base: any = BaseImage;
const Themed: any = React.forwardRef<any, any>((props, ref) => {
  const mode = useThemeMapping();
  if (!mode) return <Base ref={ref} {...props} />;
  const tint = typeof props.tintColor === 'string' ? mapColor(props.tintColor, 'icon', mode) : props.tintColor;
  return <Base ref={ref} {...props} tintColor={tint} style={mapStyleProp(props.style, mode)} />;
});
for (const k of Object.getOwnPropertyNames(Base)) {
  if (['length', 'name', 'prototype', 'caller', 'arguments', '$$typeof', 'render', 'displayName'].includes(k)) continue;
  try { Themed[k] = Base[k]; } catch { /* read-only static */ }
}
Themed.displayName = 'ThemedExpoImage';
export const Image: typeof BaseImage = Themed;
