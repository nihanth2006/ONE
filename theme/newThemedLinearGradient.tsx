import React from 'react';
import { LinearGradient as BaseGradient } from 'expo-linear-gradient';
import { useDarkMapping } from '@/theme/newNoTheme';
import { mapColorsArrayForDark, mapStylePropForDark } from '@/services/newThemeColorMapping';

export * from 'expo-linear-gradient';

export const LinearGradient: typeof BaseGradient = React.forwardRef<any, any>((props, ref) => {
  const dark = useDarkMapping();
  const Base: any = BaseGradient;
  if (!dark) return <Base ref={ref} {...props} />;
  return <Base ref={ref} {...props} colors={mapColorsArrayForDark(props.colors)} style={mapStylePropForDark(props.style)} />;
}) as any;
