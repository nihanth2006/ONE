import React from 'react';
import { SafeAreaView as BaseSafeAreaView } from 'react-native-safe-area-context';
import { useThemeMapping } from '@/theme/newNoTheme';
import { mapStyleProp } from '@/services/newThemeColorMapping';

export * from 'react-native-safe-area-context';

const Base: any = BaseSafeAreaView;
export const SafeAreaView: typeof BaseSafeAreaView = React.forwardRef<any, any>((props, ref) => {
  const mode = useThemeMapping();
  if (!mode) return <Base ref={ref} {...props} />;
  return <Base ref={ref} {...props} style={mapStyleProp(props.style, mode)} />;
}) as any;
