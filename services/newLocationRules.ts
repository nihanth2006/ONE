/**
 * Pure rules for the real-location flow (no expo / react-native imports, so unit-testable).
 * Nothing here invents a coordinate or an address: every value comes from the device GPS / geocoder or from the
 * customer's own saved addresses.
 */
export type LocationStatus =
  | "unknown" // not checked yet
  | "undetermined" // permission never asked
  | "locating"
  | "granted" // permission granted and a fix was reverse-geocoded
  | "denied" // user said no (can ask again)
  | "blocked" // user said no and the OS will not ask again (open Settings)
  | "services_off" // device location services (GPS) switched off
  | "unavailable" // permission ok but no fix / geocoder failed
  | "unsupported"; // platform has no geolocation

export interface DeviceLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  area: string; // neighbourhood / district
  locality: string; // street / name
  city: string;
  postcode: string;
  region?: string;
  fetchedAt: number; // epoch ms
}

export interface RawGeocode {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  subregion?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

const clean = (v?: string | null) => (v ?? "").toString().trim();

/** Maps a raw reverse-geocode result to area / locality / city / postcode without inventing missing parts. */
export function mapGeocode(raw: RawGeocode): Pick<DeviceLocation, "area" | "locality" | "city" | "postcode" | "region"> {
  const name = clean(raw.name);
  const street = clean(raw.street);
  const district = clean(raw.district);
  const subregion = clean(raw.subregion);
  const city = clean(raw.city) || subregion;
  const area = district || (subregion && subregion !== city ? subregion : "");
  // "name" is often just the street number; prefer a descriptive locality.
  const locality = street && name && !street.includes(name) && !/^\d+[a-z]?$/i.test(name) ? `${name}, ${street}` : street || (/^\d+[a-z]?$/i.test(name) ? "" : name);
  return { area, locality, city, postcode: clean(raw.postalCode), region: clean(raw.region) || undefined };
}

/** Header chip text: the most specific two parts that exist. Never fabricates a place. */
export function shortLocationLabel(loc?: Pick<DeviceLocation, "area" | "locality" | "city"> | null): string {
  if (!loc) return "";
  const parts = [loc.area || loc.locality, loc.city].filter(Boolean);
  return Array.from(new Set(parts)).join(", ");
}

/** Full line for the selector sheet: locality, area, city postcode. */
export function fullLocationLine(loc?: DeviceLocation | null): string {
  if (!loc) return "";
  const head = [loc.locality, loc.area].filter(Boolean);
  const tail = [loc.city, loc.postcode].filter(Boolean).join(" ");
  return Array.from(new Set([...head, tail].filter(Boolean))).join(", ");
}

/** Browser Geolocation API error codes: 1 permission denied, 2 position unavailable, 3 timeout. */
export function statusFromWebGeolocationError(code: number): LocationStatus {
  if (code === 1) return "blocked"; // browsers do not re-prompt after a block; the user must change site settings
  if (code === 2) return "services_off";
  return "unavailable";
}

/** Native permission response → status. */
export function statusFromNativePermission(p: { status: string; granted?: boolean; canAskAgain?: boolean }): LocationStatus {
  if (p.granted || p.status === "granted") return "granted";
  if (p.status === "undetermined") return "undetermined";
  return p.canAskAgain === false ? "blocked" : "denied";
}

export type DeliverySource = "gps" | "saved";

export interface DeliverySelectionInput {
  /** What the customer explicitly chose last. A saved-address choice is never replaced by a later GPS fix. */
  source: DeliverySource;
  savedAddressId?: string | null;
  savedAddresses: Array<{ id: string; label: string; line1: string; line2?: string }>;
  device?: DeviceLocation | null;
}

export interface DeliverySelection {
  source: DeliverySource;
  title: string;
  subtitle: string;
  savedAddressId?: string;
}

/**
 * Decides what the Home header shows. GPS is only shown when the customer has chosen GPS (or has chosen nothing and no
 * saved address exists). A manual (saved) choice always wins and is only changed by the customer.
 */
export function resolveDeliverySelection(i: DeliverySelectionInput): DeliverySelection | null {
  const saved = i.savedAddressId ? i.savedAddresses.find((a) => a.id === i.savedAddressId) : undefined;
  if (i.source === "saved" && saved) {
    return { source: "saved", title: saved.label, subtitle: [saved.line1, saved.line2].filter(Boolean).join(", "), savedAddressId: saved.id };
  }
  if (i.device) {
    return { source: "gps", title: shortLocationLine(i.device), subtitle: fullLocationLine(i.device) };
  }
  return null;
}

function shortLocationLine(d: DeviceLocation) {
  return shortLocationLabel(d) || "Current location";
}

/** True when a fresh GPS fix must not touch the user's saved-address choice. */
export function gpsMayReplaceSelection(source: DeliverySource): boolean {
  return source === "gps";
}

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

/** User-facing copy for each non-granted status (never claims success). */
export function statusMessage(status: LocationStatus): { title: string; body: string; canRetry: boolean; canOpenSettings: boolean } {
  switch (status) {
    case "denied":
      return { title: "Location permission denied", body: "Choose one of your saved addresses, or allow location access to see your delivery area.", canRetry: true, canOpenSettings: false };
    case "blocked":
      return { title: "Location access is blocked", body: "Allow location for PicklePro in your device or browser settings, then tap Refresh. You can also pick a saved address.", canRetry: true, canOpenSettings: true };
    case "services_off":
      return { title: "Location services are off", body: "Turn on Location (GPS) in your device settings, then tap Refresh. You can also pick a saved address.", canRetry: true, canOpenSettings: true };
    case "unavailable":
      return { title: "Could not get your location", body: "We could not read a GPS position right now. Try again, or pick a saved address.", canRetry: true, canOpenSettings: false };
    case "unsupported":
      return { title: "Location is not supported here", body: "This device cannot provide a location. Please pick a saved address.", canRetry: false, canOpenSettings: false };
    default:
      return { title: "", body: "", canRetry: false, canOpenSettings: false };
  }
}
