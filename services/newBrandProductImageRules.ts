/**
 * Pure rules mapping the six original product jar photographs to the real catalogue products.
 * No react-native / asset imports here so this file is unit-testable. The actual image modules live in
 * constants/newBrandAssets.ts.
 */
export type BrandJarKey =
  | "mangoThokku"
  | "sweetMango"
  | "magaya"
  | "chicken"
  | "andhraAvakaya"
  | "gongura";

/** Real customer_products ids (verified against the live catalogue). */
export const BRAND_JAR_BY_PRODUCT_ID: Readonly<Record<string, BrandJarKey>> = {
  "prod-mango-thokku": "mangoThokku",
  "prod-sweet-mango": "sweetMango",
  "prod-magaya": "magaya",
  "prod-chicken": "chicken",
  "prod-avakaya": "andhraAvakaya",
  "prod-gongura": "gongura",
};

/** Exact product names (lower-case) used when only a name is known. */
export const BRAND_JAR_BY_NAME: Readonly<Record<string, BrandJarKey>> = {
  "mango thokku": "mangoThokku",
  "sweet mango pickle": "sweetMango",
  "magaya pickle": "magaya",
  "chicken pickle": "chicken",
  "andhra avakaya": "andhraAvakaya",
  "gongura pickle": "gongura",
};

const FILE_SLUG_TO_JAR: Readonly<Record<string, BrandJarKey>> = {
  "mango-thokku": "mangoThokku",
  "sweet-mango": "sweetMango",
  magaya: "magaya",
  chicken: "chicken",
  "andhra-avakaya": "andhraAvakaya",
  gongura: "gongura",
};

/** Catalogue image URLs end in /products/<slug>.png (storage) or /assets/picklepro/<slug>.png (legacy). */
const IMAGE_URI_PATTERN = /\/(?:products|assets\/picklepro)\/([a-z-]+)\.png$/i;

export function jarKeyForProductId(productId?: string | null): BrandJarKey | undefined {
  if (!productId) return undefined;
  return BRAND_JAR_BY_PRODUCT_ID[productId];
}

export function jarKeyForProductName(name?: string | null): BrandJarKey | undefined {
  if (!name) return undefined;
  return BRAND_JAR_BY_NAME[name.trim().toLowerCase()];
}

export function jarKeyForImageUri(uri?: string | null): BrandJarKey | undefined {
  if (!uri) return undefined;
  const clean = uri.split("?")[0].split("#")[0];
  const m = IMAGE_URI_PATTERN.exec(clean);
  if (!m) return undefined;
  return FILE_SLUG_TO_JAR[m[1].toLowerCase()];
}

/** Best match using every hint available (id first, then name, then the stored image URL). */
export function resolveJarKey(hint: { id?: string | null; name?: string | null; image?: string | null }): BrandJarKey | undefined {
  return jarKeyForProductId(hint.id) ?? jarKeyForProductName(hint.name) ?? jarKeyForImageUri(hint.image);
}
