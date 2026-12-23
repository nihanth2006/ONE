import React from 'react';
import { SafeAreaView as BaseSafeAreaView } from 'react-native-safe-area-context';
import { useDarkMapping } from '@/theme/newNoTheme';
import { mapStylePropForDark } from '@/services/newThemeColorMapping';

export * from 'react-native-safe-area-context';

const Base: any = BaseSafeAreaView;
export const SafeAreaView: typeof BaseSafeAreaView = React.forwardRef<any, any>((props, ref) => {
  const dark = useDarkMapping();
  if (!dark) return <Base ref={ref} {...props} />;
  return <Base ref={ref} {...props} style={mapStylePropForDark(props.style)} />;
}) as any;
