import { ImageSourcePropType } from "@/theme/newThemedReactNative";
import { BrandJarKey, resolveJarKey } from "@/services/newBrandProductImageRules";

/**
 * Official uploaded brand assets. Never redrawn or retyped; always rendered with their native aspect ratio.
 * The require() calls are lazy (inside functions) so pure modules and unit tests can import this file
 * without needing a bundler asset loader. Paths are static, so Metro still bundles every file.
 */
export const BrandAssets = {
  /** Native logo size in px (width x height). */
  logoSize: { width: 2000, height: 667 },
  /** Original jar photographs are square 1254 x 1254. */
  jarAspect: 1,
} as const;

export function getBrandLogoSource(): ImageSourcePropType {
  return require("../assets/newbrand/newBrandLogo.webp");
}

export function getBrandJarSource(key: BrandJarKey): ImageSourcePropType {
  switch (key) {
    case "mangoThokku":
      return require("../assets/newbrand/newJarMangoThokku.webp");
    case "sweetMango":
      return require("../assets/newbrand/newJarSweetMango.webp");
    case "magaya":
      return require("../assets/newbrand/newJarMagaya.webp");
    case "chicken":
      return require("../assets/newbrand/newJarChicken.webp");
    case "andhraAvakaya":
      return require("../assets/newbrand/newJarAndhraAvakaya.webp");
    case "gongura":
      return require("../assets/newbrand/newJarGongura.webp");
  }
}

/** Returns the original jar photograph for a catalogue product, or undefined if it is not one of the six. */
export function getBrandJarImage(hint: { id?: string | null; name?: string | null; image?: string | null }): ImageSourcePropType | undefined {
  const key = resolveJarKey(hint);
  return key ? getBrandJarSource(key) : undefined;
}

/** Offline-screen character: the crying terracotta pickle jar (728 x 661, opaque). */
export const OfflineJarAspect = 728 / 661;
export function getOfflineJarSource(): ImageSourcePropType {
  return require("../assets/newbrand/newOfflineCryingPickleJar.webp");
}

/** The real printed label of each original jar (cropped from the uploaded photograph, never redrawn). */
export function getBrandLabelSource(key: BrandJarKey): ImageSourcePropType {
  switch (key) {
    case "mangoThokku":
      return require("../assets/newbrand/labels/newLabelMangoThokku.webp");
    case "sweetMango":
      return require("../assets/newbrand/labels/newLabelSweetMango.webp");
    case "magaya":
      return require("../assets/newbrand/labels/newLabelMagaya.webp");
    case "chicken":
      return require("../assets/newbrand/labels/newLabelChicken.webp");
    case "andhraAvakaya":
      return require("../assets/newbrand/labels/newLabelAndhraAvakaya.webp");
    case "gongura":
      return require("../assets/newbrand/labels/newLabelGongura.webp");
  }
}

/** The real pickle contents visible above the label in the original photograph. */
export function getBrandContentsSource(key: BrandJarKey): ImageSourcePropType {
  switch (key) {
    case "mangoThokku":
      return require("../assets/newbrand/labels/newContentsMangoThokku.webp");
    case "sweetMango":
      return require("../assets/newbrand/labels/newContentsSweetMango.webp");
    case "magaya":
      return require("../assets/newbrand/labels/newContentsMagaya.webp");
    case "chicken":
      return require("../assets/newbrand/labels/newContentsChicken.webp");
    case "andhraAvakaya":
      return require("../assets/newbrand/labels/newContentsAndhraAvakaya.webp");
    case "gongura":
      return require("../assets/newbrand/labels/newContentsGongura.webp");
  }
}
