import React from 'react';
import { LinearGradient as BaseGradient } from 'expo-linear-gradient';
import { useIsDark } from '@/store/newThemeStore';
import { mapColorsArrayForDark, mapStylePropForDark } from '@/services/newThemeColorMapping';

export * from 'expo-linear-gradient';

export const LinearGradient: typeof BaseGradient = React.forwardRef<any, any>((props, ref) => {
  const dark = useIsDark();
  const Base: any = BaseGradient;
  if (!dark) return <Base ref={ref} {...props} />;
  return <Base ref={ref} {...props} colors={mapColorsArrayForDark(props.colors)} style={mapStylePropForDark(props.style)} />;
}) as any;
