import { Linking, Platform } from "@/theme/newThemedReactNative";
import * as Location from "expo-location";
import {
  DeviceLocation,
  LocationStatus,
  isValidCoordinate,
  mapGeocode,
  statusFromNativePermission,
  statusFromWebGeolocationError,
} from "./newLocationRules";

/**
 * Foreground-only location access (no background tracking). Native uses expo-location; web uses the browser
 * Geolocation API, which shows the browser's own explicit permission prompt. Nothing is hard-coded: if a step fails the
 * result says so (status + error), it never fabricates a position or an address.
 */
export interface LocateResult {
  status: LocationStatus;
  location?: DeviceLocation;
  error?: string;
}

const LOCATE_TIMEOUT_MS = 15000;
const isWeb = Platform.OS === "web";

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/** Current permission without prompting. */
export async function getLocationPermissionStatus(): Promise<LocationStatus> {
  if (isWeb) {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return "unsupported";
    try {
      const perms = (navigator as any).permissions;
      if (!perms?.query) return "undetermined";
      const r = await perms.query({ name: "geolocation" as PermissionName });
      if (r.state === "granted") return "granted";
      if (r.state === "denied") return "blocked";
      return "undetermined";
    } catch {
      return "undetermined";
    }
  }
  try {
    return statusFromNativePermission(await Location.getForegroundPermissionsAsync());
  } catch {
    return "unavailable";
  }
}

async function reverseGeocodeWeb(lat: number, lng: number): Promise<ReturnType<typeof mapGeocode> | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`;
  const res = await withTimeout(fetch(url, { headers: { Accept: "application/json", "Accept-Language": "en" } }), 10000, "Reverse geocode");
  if (!res.ok) return null;
  const j: any = await res.json();
  const a = j?.address;
  if (!a) return null;
  return mapGeocode({
    district: a.suburb || a.neighbourhood || a.city_district || a.quarter,
    street: a.road || a.pedestrian || a.hamlet,
    name: a.amenity || a.building,
    city: a.city || a.town || a.village || a.municipality || a.state_district || a.county,
    region: a.state,
    postalCode: a.postcode,
  });
}

async function reverseGeocodeNative(lat: number, lng: number): Promise<ReturnType<typeof mapGeocode> | null> {
  const list = await withTimeout(Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }), 10000, "Reverse geocode");
  const first = list?.[0];
  return first ? mapGeocode(first as any) : null;
}

async function resolveAddress(lat: number, lng: number, accuracy?: number | null): Promise<LocateResult> {
  if (!isValidCoordinate(lat, lng)) return { status: "unavailable", error: "The device returned an invalid position." };
  let parts: ReturnType<typeof mapGeocode> | null = null;
  try {
    parts = isWeb ? await reverseGeocodeWeb(lat, lng) : await reverseGeocodeNative(lat, lng);
  } catch (e: any) {
    return { status: "unavailable", error: `Position found, but the address lookup failed (${e?.message ?? "unknown error"}).` };
  }
  if (!parts || (!parts.city && !parts.area && !parts.locality)) {
    return { status: "unavailable", error: "Position found, but no address could be resolved for it." };
  }
  return {
    status: "granted",
    location: { latitude: lat, longitude: lng, accuracyMeters: accuracy ?? null, ...parts, fetchedAt: Date.now() },
  };
}

function webPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: LOCATE_TIMEOUT_MS, maximumAge: 60000 });
  });
}

/**
 * Asks for permission if needed (the OS / browser shows its own prompt), then reads one GPS fix and reverse-geocodes it.
 * Set `prompt` to false to only locate when permission is already granted.
 */
export async function locateOnce(opts: { prompt: boolean }): Promise<LocateResult> {
  if (isWeb) {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return { status: "unsupported" };
    if (!opts.prompt && (await getLocationPermissionStatus()) !== "granted") return { status: await getLocationPermissionStatus() };
    try {
      const pos = await webPosition();
      return await resolveAddress(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    } catch (e: any) {
      const code = typeof e?.code === "number" ? e.code : 3;
      return { status: statusFromWebGeolocationError(code), error: e?.message };
    }
  }

  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && opts.prompt && perm.canAskAgain !== false) {
      perm = await Location.requestForegroundPermissionsAsync();
    }
    const permStatus = statusFromNativePermission(perm);
    if (permStatus !== "granted") return { status: permStatus };

    if (!(await Location.hasServicesEnabledAsync())) return { status: "services_off" };

    let pos: Location.LocationObject | null = null;
    try {
      pos = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), LOCATE_TIMEOUT_MS, "GPS fix");
    } catch {
      // Fall back to the OS's real last-known fix (never a made-up one).
      pos = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 }).catch(() => null);
    }
    if (!pos) return { status: "unavailable", error: "No GPS position is available right now." };
    return await resolveAddress(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
  } catch (e: any) {
    return { status: "unavailable", error: e?.message };
  }
}

/** Opens the OS settings page for this app (native only; browsers do not allow this). */
export async function openLocationSettings(): Promise<void> {
  if (isWeb) return;
  try {
    await Linking.openSettings();
  } catch {
    // nothing else we can do
  }
}
