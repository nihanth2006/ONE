import test from "node:test";
import assert from "node:assert/strict";
import {
  BRAND_JAR_BY_PRODUCT_ID,
  jarKeyForImageUri,
  jarKeyForProductId,
  jarKeyForProductName,
  resolveJarKey,
} from "./newBrandProductImageRules";

const BASE = "https://evinazsokefuaxxgrmob.supabase.co/storage/v1/object/public/product-images/products/";

test("six real product ids map to six distinct jars", () => {
  assert.equal(Object.keys(BRAND_JAR_BY_PRODUCT_ID).length, 6);
  assert.equal(new Set(Object.values(BRAND_JAR_BY_PRODUCT_ID)).size, 6);
});

test("storage image urls of the six products resolve to the correct jar", () => {
  assert.equal(jarKeyForImageUri(BASE + "mango-thokku.png"), "mangoThokku");
  assert.equal(jarKeyForImageUri(BASE + "sweet-mango.png"), "sweetMango");
  assert.equal(jarKeyForImageUri(BASE + "magaya.png?v=2"), "magaya");
  assert.equal(jarKeyForImageUri(BASE + "chicken.png"), "chicken");
  assert.equal(jarKeyForImageUri(BASE + "andhra-avakaya.png"), "andhraAvakaya");
  assert.equal(jarKeyForImageUri(BASE + "gongura.png"), "gongura");
  assert.equal(jarKeyForImageUri("/assets/picklepro/chicken.png"), "chicken");
});

test("other products are never given a jar they do not own", () => {
  assert.equal(jarKeyForImageUri(BASE + "boneless-chicken.png"), undefined);
  assert.equal(jarKeyForImageUri(BASE + "gongura-chicken.png"), undefined);
  assert.equal(jarKeyForImageUri(BASE + "green-mango-thokku.png"), undefined);
  assert.equal(jarKeyForProductId("prod-gongura-mango"), undefined);
  assert.equal(jarKeyForProductName("Boneless Chicken Pickle"), undefined);
  assert.equal(jarKeyForImageUri(""), undefined);
  assert.equal(jarKeyForImageUri(undefined), undefined);
});

test("resolveJarKey prefers id, then name, then image", () => {
  assert.equal(resolveJarKey({ id: "prod-magaya" }), "magaya");
  assert.equal(resolveJarKey({ name: "Gongura Pickle" }), "gongura");
  assert.equal(resolveJarKey({ image: BASE + "sweet-mango.png" }), "sweetMango");
  assert.equal(resolveJarKey({ id: "prod-chicken", name: "Gongura Pickle" }), "chicken");
});
