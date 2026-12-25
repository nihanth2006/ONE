import React from "react";
import { StyleProp, ViewStyle } from "@/theme/newThemedReactNative";
import { Image } from "expo-image";
import { BrandAssets, getBrandLogoSource } from "@/constants/newBrandAssets";

interface NewBrandLogoProps {
  /** Rendered height in px; width follows the native 2000x667 ratio so the logo is never stretched. */
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/** The exact uploaded MA INTI PACHALLU logo (never redrawn or retyped). */
export default function NewBrandLogo({ height = 36, style }: NewBrandLogoProps) {
  const width = Math.round((height * BrandAssets.logoSize.width) / BrandAssets.logoSize.height);
  return (
    <Image
      source={getBrandLogoSource() as any}
      style={[{ width, height }, style as any]}
      contentFit="contain"
      accessibilityLabel="Ma Inti Pachallu logo"
      testID="brand-logo"
    />
  );
}
export { NewBrandLogo };
