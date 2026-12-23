import React from 'react';
import { Image as BaseImage } from 'expo-image';
import { useIsDark } from '@/store/newThemeStore';
import { mapColorForDark, mapStylePropForDark } from '@/services/newThemeColorMapping';

export * from 'expo-image';

const Base: any = BaseImage;
const Themed: any = React.forwardRef<any, any>((props, ref) => {
  const dark = useIsDark();
  if (!dark) return <Base ref={ref} {...props} />;
  const tint = typeof props.tintColor === 'string' ? mapColorForDark(props.tintColor, 'text') : props.tintColor;
  return <Base ref={ref} {...props} tintColor={tint} style={mapStylePropForDark(props.style)} />;
});
for (const k of Object.getOwnPropertyNames(Base)) {
  if (['length', 'name', 'prototype', 'caller', 'arguments', '$$typeof', 'render', 'displayName'].includes(k)) continue;
  try { Themed[k] = Base[k]; } catch { /* read-only static */ }
}
Themed.displayName = 'ThemedExpoImage';
export const Image: typeof BaseImage = Themed;
