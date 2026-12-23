import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "@/theme/newThemedReactNative";
import { Image } from "expo-image";
import { getBrandJarImage } from "@/constants/newBrandAssets";

interface Props {
  product: { id?: string | null; name?: string | null; image?: string | null };
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Renders the ORIGINAL uploaded jar photograph for one of the six catalogue products: centred, never cropped,
 * never stretched (contentFit="contain"). A blurred copy of the same photograph fills any letterbox area so the
 * frame never shows a mismatching colour. Returns null when the product is not one of the six.
 */
export default function NewBrandJarPhoto({ product, style, testID }: Props) {
  const src = getBrandJarImage(product);
  if (!src) return null;
  return (
    <View style={[styles.frame, style]} testID={testID ?? "brand-jar-photo"}>
      <Image source={src as any} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={28} />
      <Image source={src as any} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={`${product.name ?? "Pickle"} jar`} />
    </View>
  );
}

export function hasBrandJarPhoto(product: { id?: string | null; name?: string | null; image?: string | null }): boolean {
  return Boolean(getBrandJarImage(product));
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", backgroundColor: "#F1FBEA" },
});
