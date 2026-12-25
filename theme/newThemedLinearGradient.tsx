import React from 'react';
import { LinearGradient as BaseGradient } from 'expo-linear-gradient';
import { OnAccentProvider, useThemeMapping } from '@/theme/newNoTheme';
import { isAccentGradient, mapGradientColors, mapStyleProp } from '@/services/newThemeColorMapping';

export * from 'expo-linear-gradient';

/** Gradients are themed in both modes: header ramps, canvas washes and accent button gradients (see the mapping). */
export const LinearGradient: typeof BaseGradient = React.forwardRef<any, any>((props, ref) => {
  const mode = useThemeMapping();
  const Base: any = BaseGradient;
  if (!mode) return <Base ref={ref} {...props} />;
  const colors = Array.isArray(props.colors) ? mapGradientColors(props.colors, mode) : props.colors;
  const accent = Array.isArray(props.colors) && isAccentGradient(props.colors, mode);
  return (
    <OnAccentProvider value={accent}>
      <Base ref={ref} {...props} colors={colors} style={mapStyleProp(props.style, mode)} />
    </OnAccentProvider>
  );
}) as any;
