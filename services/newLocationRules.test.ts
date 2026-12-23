import test from "node:test";
import assert from "node:assert/strict";
import {
  DeviceLocation,
  fullLocationLine,
  gpsMayReplaceSelection,
  isValidCoordinate,
  mapGeocode,
  resolveDeliverySelection,
  shortLocationLabel,
  statusFromNativePermission,
  statusFromWebGeolocationError,
  statusMessage,
} from "./newLocationRules";

const dev: DeviceLocation = { latitude: 17.4, longitude: 78.4, area: "Madhapur", locality: "Road 5", city: "Hyderabad", postcode: "500081", fetchedAt: 1 };

test("geocode mapping never invents missing parts", () => {
  const m = mapGeocode({ district: "Madhapur", city: "Hyderabad", postalCode: "500081", street: "Road 5", name: "12" });
  assert.deepEqual([m.area, m.locality, m.city, m.postcode], ["Madhapur", "Road 5", "Hyderabad", "500081"]);
  const sparse = mapGeocode({ city: "Guntur" });
  assert.deepEqual([sparse.area, sparse.locality, sparse.city, sparse.postcode], ["", "", "Guntur", ""]);
  assert.equal(mapGeocode({ subregion: "Krishna" }).city, "Krishna");
});

test("labels use only the parts that exist", () => {
  assert.equal(shortLocationLabel(dev), "Madhapur, Hyderabad");
  assert.equal(shortLocationLabel({ area: "", locality: "", city: "Guntur" }), "Guntur");
  assert.equal(shortLocationLabel(null), "");
  assert.equal(fullLocationLine(dev), "Road 5, Madhapur, Hyderabad 500081");
});

test("permission and error mapping", () => {
  assert.equal(statusFromNativePermission({ status: "granted", granted: true }), "granted");
  assert.equal(statusFromNativePermission({ status: "undetermined", granted: false, canAskAgain: true }), "undetermined");
  assert.equal(statusFromNativePermission({ status: "denied", granted: false, canAskAgain: true }), "denied");
  assert.equal(statusFromNativePermission({ status: "denied", granted: false, canAskAgain: false }), "blocked");
  assert.equal(statusFromWebGeolocationError(1), "blocked");
  assert.equal(statusFromWebGeolocationError(2), "services_off");
  assert.equal(statusFromWebGeolocationError(3), "unavailable");
});

test("a manual saved-address choice is never replaced by GPS", () => {
  const saved = [{ id: "a1", label: "Home", line1: "Plot 1", line2: "Guntur 522001" }];
  const sel = resolveDeliverySelection({ source: "saved", savedAddressId: "a1", savedAddresses: saved, device: dev });
  assert.equal(sel?.source, "saved");
  assert.equal(sel?.title, "Home");
  assert.equal(gpsMayReplaceSelection("saved"), false);
  assert.equal(gpsMayReplaceSelection("gps"), true);
  // deleted saved address falls back to GPS instead of showing a stale choice
  const gone = resolveDeliverySelection({ source: "saved", savedAddressId: "zz", savedAddresses: saved, device: dev });
  assert.equal(gone?.source, "gps");
  assert.equal(resolveDeliverySelection({ source: "gps", savedAddresses: [], device: null }), null);
});

test("coordinates are validated, zero-island and NaN rejected", () => {
  assert.equal(isValidCoordinate(17.38, 78.48), true);
  assert.equal(isValidCoordinate(0, 0), false);
  assert.equal(isValidCoordinate(NaN, 78), false);
  assert.equal(isValidCoordinate(91, 10), false);
  assert.equal(isValidCoordinate("17" as any, 78), false);
});

test("every failure status explains itself and never claims success", () => {
  for (const s of ["denied", "blocked", "services_off", "unavailable", "unsupported"] as const) {
    const m = statusMessage(s);
    assert.ok(m.title.length > 5 && m.body.length > 20, s);
  }
  assert.equal(statusMessage("blocked").canOpenSettings, true);
  assert.equal(statusMessage("services_off").canOpenSettings, true);
  assert.equal(statusMessage("granted").title, "");
});
