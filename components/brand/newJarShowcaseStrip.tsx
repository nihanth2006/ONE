import React from "react";
import { StyleSheet, Text, View } from "@/theme/newThemedReactNative";
import { Image } from "expo-image";
import { BrandColors, BrandShadows } from "@/constants/newBrandDesign";
import { BrandJarKey } from "@/services/newBrandProductImageRules";
import { getBrandJarSource } from "@/constants/newBrandAssets";

const ORDER: Array<{ key: BrandJarKey; label: string }> = [
  { key: "mangoThokku", label: "Mango Thokku" },
  { key: "sweetMango", label: "Sweet Mango" },
  { key: "magaya", label: "Magaya" },
  { key: "chicken", label: "Chicken" },
  { key: "andhraAvakaya", label: "Avakaya" },
  { key: "gongura", label: "Gongura" },
];

/** Decorative row of the six original jar photographs (no data, no fake numbers). */
export default function NewJarShowcaseStrip({ caption = "Our signature pickles" }: { caption?: string }) {
  return (
    <View style={styles.wrap} testID="jar-showcase-strip">
      <Text style={styles.caption}>{caption}</Text>
      <View style={styles.row}>
        {ORDER.map((j) => (
          <View key={j.key} style={styles.item}>
            <Image source={getBrandJarSource(j.key) as any} style={styles.thumb} contentFit="cover" accessibilityLabel={`${j.label} jar`} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: "#FFFFFF", borderRadius: 18, borderWidth: 1, borderColor: BrandColors.greenBorder, padding: 10, gap: 8, ...BrandShadows.card },
  caption: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6, color: BrandColors.deepGreen, textTransform: "uppercase" },
  row: { flexDirection: "row", gap: 6 },
  item: { flex: 1, aspectRatio: 1, borderRadius: 12, overflow: "hidden", backgroundColor: BrandColors.softMint },
  thumb: { width: "100%", height: "100%" },
});
