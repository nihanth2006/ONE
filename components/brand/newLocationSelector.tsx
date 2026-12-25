import React, { useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "@/theme/newThemedReactNative";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { BrandColors, BrandShadows } from "@/constants/newBrandDesign";
import { useAppStore } from "@/store/useAppStore";
import { useNewLocationStore } from "@/store/newLocationStore";
import { fullLocationLine, resolveDeliverySelection, shortLocationLabel, statusMessage } from "@/services/newLocationRules";
import { openLocationSettings } from "@/services/newLocationService";

/** The label shown on the Home header for the customer's current delivery location (real data only). */
export function useDeliveryLocationLabel() {
  const addresses = useAppStore((s) => s.addresses);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const { device, source, savedAddressId, status, locating } = useNewLocationStore();
  const sel = resolveDeliverySelection({ source, savedAddressId, savedAddresses: addresses, device });
  const fallbackSaved = !sel && selectedAddress ? selectedAddress : "";
  return {
    short: sel ? sel.title.split(",")[0].trim() : fallbackSaved ? fallbackSaved.split(",")[0].trim() : "",
    full: sel ? sel.subtitle : fallbackSaved,
    source: sel?.source ?? (fallbackSaved ? "saved" : "gps"),
    status,
    locating,
    hasLocation: Boolean(sel || fallbackSaved),
  };
}

interface ChipProps {
  onPress: () => void;
}

/** Compact pill for the green header. */
export function NewLocationChip({ onPress }: ChipProps) {
  const loc = useDeliveryLocationLabel();
  const label = loc.locating && !loc.hasLocation ? "Locating…" : loc.short || "Set location";
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Change delivery location" testID="location-chip">
      {loc.locating ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="location" size={13} color="#FFFFFF" />}
      <Text style={styles.chipText} numberOfLines={1}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={12} color="#FFFFFF" />
    </Pressable>
  );
}

interface SheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Bottom sheet: GPS details + refresh, status help, and the customer's saved addresses. */
export function NewLocationSheet({ visible, onClose }: SheetProps) {
  const router = useRouter();
  const addresses = useAppStore((s) => s.addresses);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const setDefaultAddress = useAppStore((s) => s.setDefaultAddress);
  const addAddress = useAppStore((s) => s.addAddress);
  const showToast = useAppStore((s) => s.showToast);
  const { device, status, error, locating, source, savedAddressId, requestAndLocate, refresh, chooseSaved, chooseGps } = useNewLocationStore();
  const [saving, setSaving] = useState(false);
  const msg = statusMessage(status);
  const needsPrompt = status === "undetermined" || status === "unknown" || status === "denied";

  const saveCurrentAsAddress = () => {
    if (!device || saving) return;
    setSaving(true);
    addAddress({
      label: "Other",
      line1: [device.locality, device.area].filter(Boolean).join(", ") || device.city,
      line2: [device.city, device.postcode].filter(Boolean).join(" "),
      isDefault: false,
    });
    showToast("Saved to your addresses. You can pick it for checkout below.");
    setSaving(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()} testID="location-sheet">
          <View style={styles.grab} />
          <Text style={styles.sheetTitle}>Delivery location</Text>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
            {/* GPS block */}
            <View style={[styles.card, source === "gps" && device ? styles.cardActive : null]}>
              <View style={styles.rowTop}>
                <View style={styles.iconBubble}>
                  <Ionicons name="navigate" size={18} color={BrandColors.brandGreen} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Current location (GPS)</Text>
                  {device ? (
                    <>
                      <Text style={styles.cardBody}>{fullLocationLine(device)}</Text>
                      <Text style={styles.cardMeta}>
                        Area: {device.area || "—"} · Locality: {device.locality || "—"} · City: {device.city || "—"} · PIN: {device.postcode || "—"}
                      </Text>
                    </>
                  ) : locating ? (
                    <Text style={styles.cardBody}>Finding your location…</Text>
                  ) : msg.title ? (
                    <>
                      <Text style={styles.warnTitle}>{msg.title}</Text>
                      <Text style={styles.cardBody}>{msg.body}</Text>
                      {error ? <Text style={styles.cardMeta}>{error}</Text> : null}
                    </>
                  ) : (
                    <Text style={styles.cardBody}>Allow location access to see your delivery area.</Text>
                  )}
                </View>
              </View>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => (needsPrompt ? requestAndLocate() : refresh())}
                  disabled={locating}
                  style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.9 }, locating && { opacity: 0.6 }]}
                  accessibilityLabel={needsPrompt ? "Allow location access" : "Refresh location"}
                  testID="location-refresh-btn"
                >
                  {locating ? <ActivityIndicator size="small" color="#FFF" /> : <Ionicons name={needsPrompt ? "location" : "refresh"} size={16} color="#FFF" />}
                  <Text style={styles.btnPrimaryText}>{needsPrompt ? "Allow location" : "Refresh"}</Text>
                </Pressable>
                {device && source !== "gps" ? (
                  <Pressable onPress={chooseGps} style={styles.btnGhost} testID="location-use-gps-btn">
                    <Text style={styles.btnGhostText}>Show on Home</Text>
                  </Pressable>
                ) : null}
                {msg.canOpenSettings && Platform.OS !== "web" ? (
                  <Pressable onPress={() => void openLocationSettings()} style={styles.btnGhost}>
                    <Text style={styles.btnGhostText}>Open settings</Text>
                  </Pressable>
                ) : null}
                {device ? (
                  <Pressable onPress={saveCurrentAsAddress} style={styles.btnGhost} testID="location-save-btn">
                    <Text style={styles.btnGhostText}>Save as address</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.note}>Used only while the app is open. Choosing GPS here never changes the address used at checkout.</Text>
            </View>

            {/* Saved addresses */}
            <Text style={styles.sectionLabel}>Saved addresses (used at checkout)</Text>
            {addresses.length === 0 ? (
              <Text style={styles.cardBody}>You have no saved addresses yet.</Text>
            ) : (
              addresses.map((a) => {
                const full = `${a.line1}, ${a.line2}`;
                const active = source === "saved" && savedAddressId === a.id;
                const isCheckout = selectedAddress === full || a.isDefault;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      setDefaultAddress(a.id);
                      chooseSaved(a.id);
                      onClose();
                    }}
                    style={({ pressed }) => [styles.card, active && styles.cardActive, pressed && { opacity: 0.9 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${a.label} address`}
                    testID={`location-saved-${a.id}`}
                  >
                    <View style={styles.rowTop}>
                      <View style={styles.iconBubble}>
                        <Ionicons name={a.label.toLowerCase() === "home" ? "home" : "location"} size={18} color={BrandColors.brandGreen} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{a.label}{isCheckout ? "  ·  checkout address" : ""}</Text>
                        <Text style={styles.cardBody}>{full}</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
            <Pressable
              onPress={() => {
                onClose();
                router.push("/customer/addresses");
              }}
              style={styles.addRow}
              accessibilityRole="button"
              testID="location-manage-addresses"
            >
              <Ionicons name="add-circle-outline" size={20} color={BrandColors.brandGreen} />
              <Text style={styles.addRowText}>Add or manage addresses</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: 150,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 16,
    backgroundColor: BrandColors.brandGreen,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  chipText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700", flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(7, 91, 37, 0.45)", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "86%",
    backgroundColor: BrandColors.softMint,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },
  grab: { alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: BrandColors.greenBorder, marginBottom: 10 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: BrandColors.darkText, marginBottom: 10 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BrandColors.greenBorder, gap: 10, ...BrandShadows.card },
  cardActive: { borderColor: BrandColors.brandGreen, borderWidth: 2 },
  rowTop: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  iconBubble: { width: 36, height: 36, borderRadius: 18, backgroundColor: BrandColors.lightGreen, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 14, fontWeight: "800", color: BrandColors.darkText },
  warnTitle: { fontSize: 14, fontWeight: "800", color: BrandColors.statusRed },
  cardBody: { fontSize: 13, color: BrandColors.darkText, marginTop: 2, lineHeight: 18 },
  cardMeta: { fontSize: 11, color: BrandColors.mutedText, marginTop: 4, lineHeight: 15 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btnPrimary: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: BrandColors.brandGreen, borderRadius: 20, paddingHorizontal: 16, height: 38 },
  btnPrimaryText: { color: "#FFF", fontWeight: "800", fontSize: 13 },
  btnGhost: { borderRadius: 20, paddingHorizontal: 14, height: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: BrandColors.brandGreen, backgroundColor: "#FFF" },
  btnGhostText: { color: BrandColors.deepGreen, fontWeight: "700", fontSize: 13 },
  note: { fontSize: 11, color: BrandColors.mutedText },
  sectionLabel: { fontSize: 12, fontWeight: "800", color: BrandColors.deepGreen, letterSpacing: 0.4, textTransform: "uppercase", marginTop: 4 },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 4 },
  addRowText: { color: BrandColors.deepGreen, fontWeight: "800", fontSize: 14 },
});
