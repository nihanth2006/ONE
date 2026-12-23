import React from 'react';
import { StyleProp, View, ViewStyle } from '@/theme/newThemedReactNative';
import { BrandPalette } from '@/constants/newTheme';
import { NewGlossyBackground } from './newGlossyBackground';

export interface BurgundyCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function BurgundyCanvas({ children, style }: BurgundyCanvasProps) {
  return (
    <View style={[{ flex: 1, backgroundColor: BrandPalette.canvasBg }, style]}>
      <NewGlossyBackground />
      {children}
    </View>
  );
}
