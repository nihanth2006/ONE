import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DeliverySource, DeviceLocation, LocationStatus } from "@/services/newLocationRules";
import { getLocationPermissionStatus, locateOnce } from "@/services/newLocationService";

interface NewLocationState {
  status: LocationStatus;
  device: DeviceLocation | null;
  error: string | null;
  locating: boolean;
  /** Session flag: the permission screen was already shown, so we never nag twice per launch. */
  permissionPromptSeen: boolean;
  /** What the customer explicitly chose for the Home header. Persisted so a manual choice survives restarts. */
  source: DeliverySource;
  savedAddressId: string | null;

  /** Checks permission without prompting and, when already granted, reads a fresh fix. */
  init: () => Promise<LocationStatus>;
  /** Prompts (OS / browser dialog) if needed and reads a fix. Triggered only by an explicit user action. */
  requestAndLocate: () => Promise<LocationStatus>;
  refresh: () => Promise<LocationStatus>;
  markPromptSeen: () => void;
  chooseSaved: (addressId: string) => void;
  chooseGps: () => void;
  reset: () => void;
}

const empty = { status: "unknown" as LocationStatus, device: null, error: null, locating: false, permissionPromptSeen: false };

export const useNewLocationStore = create<NewLocationState>()(
  persist(
    (set, get) => ({
      ...empty,
      source: "gps",
      savedAddressId: null,

      init: async () => {
        const perm = await getLocationPermissionStatus();
        if (perm !== "granted") {
          set({ status: perm, device: null, error: null });
          return perm;
        }
        return get().refresh();
      },

      requestAndLocate: async () => {
        set({ locating: true, status: "locating", error: null });
        const r = await locateOnce({ prompt: true });
        // GPS never changes `source` / `savedAddressId`: a manual choice is only changed by the customer.
        set({ locating: false, status: r.status, device: r.location ?? null, error: r.error ?? null });
        return r.status;
      },

      refresh: async () => {
        set({ locating: true, error: null });
        const r = await locateOnce({ prompt: false });
        set({ locating: false, status: r.status, device: r.location ?? null, error: r.error ?? null });
        return r.status;
      },

      markPromptSeen: () => set({ permissionPromptSeen: true }),
      chooseSaved: (addressId) => set({ source: "saved", savedAddressId: addressId }),
      chooseGps: () => set({ source: "gps", savedAddressId: null }),
      reset: () => set({ ...empty, source: "gps", savedAddressId: null }),
    }),
    {
      name: "picklepro-location-choice-v1",
      storage: createJSONStorage(() => AsyncStorage),
      // Only the customer's explicit choice is stored. Coordinates and the resolved address are never persisted.
      partialize: (s) => ({ source: s.source, savedAddressId: s.savedAddressId }),
    }
  )
);
