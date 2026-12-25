import React, { useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "@/theme/newThemedReactNative";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NewBrandLogo from "@/components/brand/newBrandLogo";
import NewFlowingGreenHeader from "@/components/brand/newFlowingGreenHeader";
import { BrandColors, BrandGradients, BrandShadows } from "@/constants/newBrandDesign";
import { useNewLocationStore } from "@/store/newLocationStore";
import { fullLocationLine, statusMessage } from "@/services/newLocationRules";
import { openLocationSettings } from "@/services/newLocationService";

const REASONS: Array<{ icon: keyof typeof Ionicons.glyphMap; title: string; body: string }> = [
  { icon: "bicycle-outline", title: "Delivery area", body: "See whether we deliver to you and the right delivery windows." },
  { icon: "leaf-outline", title: "Fresh stock nearby", body: "Show your area, locality, city and PIN code on the Home screen." },
  { icon: "lock-closed-outline", title: "Only while the app is open", body: "No background tracking. You can change this any time in settings." },
];

export default function NewLocationPermissionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestAndLocate, locating, status, device, error } = useNewLocationStore();
  const [attempted, setAttempted] = useState(false);

  const goHome = () => router.replace("/customer/(tabs)" as any);

  const onAllow = async () => {
    setAttempted(true);
    const s = await requestAndLocate();
    if (s === "granted") goHome();
  };

  const failed = attempted && !locating && status !== "granted" && status !== "locating";
  const msg = statusMessage(status);

  return (
    <View style={styles.root} testID="location-permission-screen">
      <NewFlowingGreenHeader>
        <NewBrandLogo height={34} />
      </NewFlowingGreenHeader>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <LinearGradient colors={BrandGradients.header} style={styles.pinCircle}>
            <Ionicons name="location" size={46} color="#FFFFFF" />
          </LinearGradient>
          <Text style={styles.title}>Where should we deliver?</Text>
          <Text style={styles.subtitle}>Allow location access so we can show your delivery area. We ask once, and you stay in control.</Text>
        </View>

        <View style={styles.card}>
          {REASONS.map((r) => (
            <View key={r.title} style={styles.reasonRow}>
              <View style={styles.reasonIcon}>
                <Ionicons name={r.icon} size={20} color={BrandColors.brandGreen} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reasonTitle}>{r.title}</Text>
                <Text style={styles.reasonBody}>{r.body}</Text>
              </View>
            </View>
          ))}
        </View>

        {failed && msg.title ? (
          <View style={styles.warn} testID="location-permission-error">
            <Text style={styles.warnTitle}>{msg.title}</Text>
            <Text style={styles.warnBody}>{msg.body}</Text>
            {error ? <Text style={styles.warnMeta}>{error}</Text> : null}
            {msg.canOpenSettings && Platform.OS !== "web" ? (
              <Pressable onPress={() => void openLocationSettings()} style={styles.linkBtn}>
                <Text style={styles.linkBtnText}>Open settings</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {status === "granted" && device ? <Text style={styles.okLine}>Found: {fullLocationLine(device)}</Text> : null}

        <Pressable onPress={onAllow} disabled={locating} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.92 }, locating && { opacity: 0.7 }]} accessibilityRole="button" testID="location-allow-btn">
          <LinearGradient colors={BrandGradients.primaryButton} style={styles.primaryFill}>
            {locating ? <ActivityIndicator color="#FFF" /> : <Ionicons name="navigate" size={18} color="#FFF" />}
            <Text style={styles.primaryText}>{failed ? "Try again" : "Allow location access"}</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={goHome} style={styles.secondary} accessibilityRole="button" testID="location-manual-btn">
          <Text style={styles.secondaryText}>Choose an address manually</Text>
        </Pressable>
        <Pressable onPress={goHome} style={styles.skip} accessibilityRole="button">
          <Text style={styles.skipText}>Not now</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BrandColors.softMint },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 16, width: "100%", maxWidth: 520, alignSelf: "center" },
  hero: { alignItems: "center", gap: 10, paddingTop: 6 },
  pinCircle: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center", ...BrandShadows.floating },
  title: { fontSize: 24, fontWeight: "800", color: BrandColors.darkText, textAlign: "center" },
  subtitle: { fontSize: 14, color: BrandColors.mutedText, textAlign: "center", lineHeight: 20, paddingHorizontal: 6 },
  card: { backgroundColor: "#FFF", borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: BrandColors.greenBorder, ...BrandShadows.card },
  reasonRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  reasonIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: BrandColors.lightGreen, alignItems: "center", justifyContent: "center" },
  reasonTitle: { fontSize: 14, fontWeight: "800", color: BrandColors.darkText },
  reasonBody: { fontSize: 12.5, color: BrandColors.mutedText, marginTop: 2, lineHeight: 17 },
  warn: { backgroundColor: BrandColors.statusRedBg, borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: "#F2B8B5" },
  warnTitle: { fontSize: 14, fontWeight: "800", color: BrandColors.statusRed },
  warnBody: { fontSize: 13, color: BrandColors.darkText, lineHeight: 18 },
  warnMeta: { fontSize: 11, color: BrandColors.mutedText },
  linkBtn: { alignSelf: "flex-start", marginTop: 6 },
  linkBtnText: { color: BrandColors.deepGreen, fontWeight: "800" },
  okLine: { textAlign: "center", color: BrandColors.deepGreen, fontWeight: "700" },
  primary: { borderRadius: 28, overflow: "hidden", ...BrandShadows.floating },
  primaryFill: { height: 54, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFF", fontSize: 16, fontWeight: "800" },
  secondary: { height: 50, borderRadius: 26, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: BrandColors.brandGreen, backgroundColor: "#FFF" },
  secondaryText: { color: BrandColors.deepGreen, fontSize: 15, fontWeight: "800" },
  skip: { alignItems: "center", paddingVertical: 8 },
  skipText: { color: BrandColors.mutedText, fontWeight: "700" },
});
