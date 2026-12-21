import type {
  CustomerProduct,
  ProductTasteAttributeValues,
  ProductTasteAttributes,
  ProductSizeOption,
  TasteProfile,
  TasteIngredient,
} from '@/types';

const HEAT_RANK: Record<TasteProfile['heatLevel'], number> = {
  Mild: 0,
  Medium: 1,
  Spicy: 2,
  'Extra spicy': 3,
};

const TANG_RANK: Record<ProductTasteAttributeValues['tanginess'], number> = {
  Mild: 0,
  Balanced: 1,
  Sharp: 2,
};

const TASTE_WEIGHTS = {
  spice: 25,
  tanginess: 20,
  oil: 15,
  ingredients: 25,
  garlic: 15,
} as const;

export interface TasteRecommendation {
  product: CustomerProduct;
  matchPercentage: number;
  reasons: string[];
  selectedSize: ProductSizeOption;
  preferredSizeAvailable: boolean;
  isAvailable: boolean;
  usesDerivedAttributes: boolean;
}

export interface TasteExcludedReasons {
  garlicExcluded: number;
  missingPrice: number;
  unverifiableGarlic: number;
}

export interface TasteRecommendationResults {
  recommendations: TasteRecommendation[];
  preferredSizeAvailable: boolean;
  hasPerfectTasteMatch: boolean;
  isCloseMatchFallback: boolean;
  consideredCount: number;
  eligibleCount: number;
  excludedCount: number;
  outOfStockCount: number;
  derivedProfileCount: number;
  excludedReasons: TasteExcludedReasons;
}

const ALLOWED_INGREDIENTS: TasteIngredient[] = [
  'Mango',
  'Gongura',
  'Lemon',
  'Amla',
  'Chilli',
  'Tomato',
];

const ALLOWED_HEAT_LEVELS: TasteProfile['heatLevel'][] = [
  'Mild',
  'Medium',
  'Spicy',
  'Extra spicy',
];

const ALLOWED_TANGINESS_OPTIONS: TasteProfile['tanginess'][] = [
  'Mildly tangy',
  'Balanced',
  'Sharp & sour',
];

const ALLOWED_OIL_OPTIONS: TasteProfile['oilBase'][] = [
  'Sesame oil',
  'Groundnut oil',
  'Mustard oil',
];

const ALLOWED_GARLIC_OPTIONS: TasteProfile['garlicPreference'][] = [
  'With garlic',
  'No garlic / Jain',
];

const ALLOWED_JAR_SIZES: TasteProfile['jarSize'][] = ['250 g', '500 g', '1 kg'];

export function validateTasteProfile(
  profile: Partial<TasteProfile> | null | undefined
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!profile) {
    return {
      ok: false,
      missing: ['heatLevel', 'tanginess', 'oilBase', 'favouriteBase', 'garlicPreference', 'jarSize'],
    };
  }
  if (!ALLOWED_HEAT_LEVELS.includes(profile.heatLevel as TasteProfile['heatLevel'])) {
    missing.push('heatLevel');
  }
  if (!ALLOWED_TANGINESS_OPTIONS.includes(profile.tanginess as TasteProfile['tanginess'])) {
    missing.push('tanginess');
  }
  if (!ALLOWED_OIL_OPTIONS.includes(profile.oilBase as TasteProfile['oilBase'])) {
    missing.push('oilBase');
  }
  const bases = Array.isArray(profile.favouriteBase) ? profile.favouriteBase : [];
  if (
    bases.length === 0 ||
    !bases.every((base) => ALLOWED_INGREDIENTS.includes(base as TasteIngredient))
  ) {
    missing.push('favouriteBase');
  }
  if (!ALLOWED_GARLIC_OPTIONS.includes(profile.garlicPreference as TasteProfile['garlicPreference'])) {
    missing.push('garlicPreference');
  }
  if (!ALLOWED_JAR_SIZES.includes(profile.jarSize as TasteProfile['jarSize'])) {
    missing.push('jarSize');
  }
  return { ok: missing.length === 0, missing };
}

function canonicalIngredient(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (['chilli', 'chili', 'green chilli', 'red chilli'].includes(normalized)) return 'chilli';
  if (['amla', 'gooseberry'].includes(normalized)) return 'amla';
  if (['lemon', 'lime', 'citron'].includes(normalized)) return 'citrus';
  if (normalized === 'ripe mango') return 'mango';
  return normalized;
}

function profileIngredients(profile: TasteProfile): string[] {
  return [...new Set(profile.favouriteBase.map(canonicalIngredient))];
}

function attributeIngredients(attributes: Partial<ProductTasteAttributeValues>): string[] {
  const heroes = Array.isArray(attributes.heroIngredients) ? attributes.heroIngredients : [];
  return [...new Set(heroes.map(canonicalIngredient).filter(Boolean))];
}

function sizeInGrams(label: string): number | undefined {
  const normalized = label.toLowerCase().replace(/\s/g, '');
  if (normalized === '1kg' || normalized === '1000g') return 1000;
  const grams = normalized.match(/^(\d+(?:\.\d+)?)(g|kg)$/);
  if (!grams) return undefined;
  return Number(grams[1]) * (grams[2] === 'kg' ? 1000 : 1);
}

function productSizes(product: CustomerProduct): ProductSizeOption[] {
  if (Array.isArray(product.sizes) && product.sizes.length > 0) {
    const validSizes = product.sizes.filter(
      (size) =>
        size &&
        typeof size.label === 'string' &&
        size.label.trim().length > 0 &&
        typeof size.price === 'number' &&
        Number.isFinite(size.price) &&
        size.price > 0
    );
    if (validSizes.length > 0) return validSizes;
  }
  if (typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0) {
    const label = product.weightLabel?.trim() || '500 g';
    const grams = sizeInGrams(label) ?? 500;
    return [{ label, grams, price: product.price }];
  }
  return [];
}

function matchingSize(
  sizes: ProductSizeOption[],
  preferredLabel: TasteProfile['jarSize']
): ProductSizeOption | undefined {
  const preferredGrams = sizeInGrams(preferredLabel);
  return sizes.find(
    (size) =>
      size.label.trim().toLowerCase() === preferredLabel.toLowerCase() ||
      (preferredGrams !== undefined && size.grams === preferredGrams)
  );
}

function closestSize(
  sizes: ProductSizeOption[],
  preferredLabel: TasteProfile['jarSize']
): ProductSizeOption | undefined {
  if (sizes.length === 0) return undefined;
  const preferredGrams = sizeInGrams(preferredLabel);
  if (preferredGrams === undefined) return sizes[0];
  return [...sizes].sort(
    (first, second) =>
      Math.abs(first.grams - preferredGrams) - Math.abs(second.grams - preferredGrams)
  )[0];
}

export function isProductTasteAttributes(value: unknown): value is ProductTasteAttributes {
  const parsed = parseProductTasteAttributeValues(value);
  if (!parsed || !value || typeof value !== 'object') return false;
  const attributes = value as Record<string, unknown>;
  return ['suggested', 'verified'].includes(String(attributes.verificationStatus));
}

export function parseProductTasteAttributes(value: unknown): ProductTasteAttributes | undefined {
  const parsed = parseProductTasteAttributeValues(value);
  if (!parsed || !value || typeof value !== 'object') return undefined;
  const attributes = value as Record<string, unknown>;
  if (!['suggested', 'verified'].includes(String(attributes.verificationStatus))) return undefined;
  return {
    ...parsed,
    verificationStatus: attributes.verificationStatus as ProductTasteAttributes['verificationStatus'],
    verifiedAt: typeof attributes.verifiedAt === 'string' ? attributes.verifiedAt : undefined,
  };
}

export function parseProductTasteAttributeValues(
  value: unknown
): ProductTasteAttributeValues | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const attributes = value as Record<string, unknown>;
  if (
    !['Mild', 'Medium', 'Spicy', 'Extra spicy'].includes(String(attributes.spiceLevel)) ||
    !['Mild', 'Balanced', 'Sharp'].includes(String(attributes.tanginess)) ||
    !['Sesame', 'Groundnut', 'Mustard'].includes(String(attributes.oilBase)) ||
    !Array.isArray(attributes.heroIngredients) ||
    !attributes.heroIngredients.every((ingredient) => typeof ingredient === 'string') ||
    typeof attributes.containsGarlic !== 'boolean'
  ) {
    return undefined;
  }
  return {
    spiceLevel: attributes.spiceLevel as ProductTasteAttributeValues['spiceLevel'],
    tanginess: attributes.tanginess as ProductTasteAttributeValues['tanginess'],
    oilBase: attributes.oilBase as ProductTasteAttributeValues['oilBase'],
    heroIngredients: attributes.heroIngredients as string[],
    containsGarlic: attributes.containsGarlic,
  };
}

export function parseTasteProfile(value: unknown): TasteProfile | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const profile = value as Record<string, unknown>;
  const favouriteBases = Array.isArray(profile.favouriteBase)
    ? profile.favouriteBase
    : profile.favouriteBase !== undefined
      ? [profile.favouriteBase]
      : [];
  const candidate: Partial<TasteProfile> = {
    heatLevel: profile.heatLevel as TasteProfile['heatLevel'],
    tanginess: profile.tanginess as TasteProfile['tanginess'],
    oilBase: profile.oilBase as TasteProfile['oilBase'],
    favouriteBase: favouriteBases as TasteProfile['favouriteBase'],
    garlicPreference: profile.garlicPreference as TasteProfile['garlicPreference'],
    jarSize: profile.jarSize as TasteProfile['jarSize'],
  };
  if (!validateTasteProfile(candidate).ok) {
    return undefined;
  }
  return candidate as TasteProfile;
}

function mapCatalogTangyLevel(
  tangyLevel: CustomerProduct['tangyLevel'] | undefined
): ProductTasteAttributeValues['tanginess'] | undefined {
  if (tangyLevel === 'Low') return 'Mild';
  if (tangyLevel === 'Balanced') return 'Balanced';
  if (tangyLevel === 'Tangy') return 'Sharp';
  return undefined;
}

function extractOilBaseFromText(text: string): ProductTasteAttributeValues['oilBase'] | undefined {
  const lower = text.toLowerCase();
  if (/\bsesame\b|\bgingelly\b|\btil oil\b/.test(lower)) return 'Sesame';
  if (/\bgroundnut\b|\bpeanut\b/.test(lower)) return 'Groundnut';
  if (/\bmustard oil\b/.test(lower)) return 'Mustard';
  return undefined;
}

function extractHeroIngredientsFromProduct(product: CustomerProduct): string[] {
  const haystack = `${product.name ?? ''} ${product.category ?? ''}`.toLowerCase();
  const found: string[] = [];
  if (/\bmango\b|\bavakaya\b|\bmagaya\b/.test(haystack)) found.push('Mango');
  if (/\bgongura\b|\bsorrel\b/.test(haystack)) found.push('Gongura');
  if (/\blemon\b|\blime\b|\bcitron\b|\bnimbu\b/.test(haystack)) found.push('Lemon');
  if (/\bamla\b|\bgooseberry\b|\busirikaya\b/.test(haystack)) found.push('Amla');
  if (/\bchilli\b|\bchili\b|\bmirchi\b|\bmirapakaya\b|\bkaram\b/.test(haystack)) found.push('Chilli');
  if (/\btomato\b/.test(haystack)) found.push('Tomato');
  if (found.length === 0 && product.category?.trim()) {
    found.push(product.category.trim());
  }
  return [...new Set(found)];
}

/**
 * Derive only the attributes directly supported by existing product catalogue fields
 * when structured taste_attributes are missing or partially populated.
 * Never fabricates unknown oil or garlic values.
 */
function resolvePartialAttributes(product: CustomerProduct): {
  attributes: Partial<ProductTasteAttributeValues>;
  derived: boolean;
} {
  if (isProductTasteAttributes(product.tasteAttributes)) {
    return { attributes: product.tasteAttributes, derived: false };
  }

  const raw =
    product.tasteAttributes && typeof product.tasteAttributes === 'object'
      ? (product.tasteAttributes as Partial<ProductTasteAttributeValues>)
      : {};
  const ingredientsText = (product.ingredients ?? '').trim();

  const spiceLevel = ALLOWED_HEAT_LEVELS.includes(raw.spiceLevel as TasteProfile['heatLevel'])
    ? raw.spiceLevel
    : ALLOWED_HEAT_LEVELS.includes(product.spiceLevel)
      ? product.spiceLevel
      : undefined;

  const tanginess =
    raw.tanginess && ['Mild', 'Balanced', 'Sharp'].includes(raw.tanginess)
      ? raw.tanginess
      : mapCatalogTangyLevel(product.tangyLevel);

  const oilBase =
    raw.oilBase && ['Sesame', 'Groundnut', 'Mustard'].includes(raw.oilBase)
      ? raw.oilBase
      : extractOilBaseFromText(`${ingredientsText} ${product.description ?? ''}`);

  const rawHeroes = Array.isArray(raw.heroIngredients)
    ? raw.heroIngredients.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const heroIngredients =
    rawHeroes.length > 0 ? rawHeroes : extractHeroIngredientsFromProduct(product);

  let containsGarlic: boolean | undefined;
  if (typeof raw.containsGarlic === 'boolean') {
    containsGarlic = raw.containsGarlic;
  } else if (ingredientsText.length > 0) {
    containsGarlic = /\bgarlic\b|\bvellulli\b/i.test(`${product.name ?? ''} ${ingredientsText}`);
  } else if (/\bgarlic\b|\bvellulli\b/i.test(product.name ?? '')) {
    containsGarlic = true;
  }

  return {
    attributes: {
      spiceLevel,
      tanginess,
      oilBase,
      heroIngredients: heroIngredients.length > 0 ? heroIngredients : undefined,
      containsGarlic,
    },
    derived: true,
  };
}

function getScore(
  preference: TasteProfile,
  attributes: Partial<ProductTasteAttributeValues>,
  derived: boolean
): { points: number; reasons: string[]; allAttributesMatched: boolean } {
  let weightedPoints = 0;
  let availableWeight = 0;
  let matchedAttributes = 0;
  let totalChecked = 0;
  const reasons: string[] = [];

  if (attributes.spiceLevel) {
    const spiceMatch =
      1 -
      Math.abs(HEAT_RANK[preference.heatLevel] - HEAT_RANK[attributes.spiceLevel]) /
        (Object.keys(HEAT_RANK).length - 1);
    weightedPoints += spiceMatch * TASTE_WEIGHTS.spice;
    availableWeight += TASTE_WEIGHTS.spice;
    totalChecked += 1;
    if (spiceMatch === 1) matchedAttributes += 1;
    reasons.push(
      spiceMatch === 1
        ? 'Your preferred heat level'
        : spiceMatch > 0
          ? 'A similar heat level'
          : `A ${attributes.spiceLevel.toLowerCase()} heat level`
    );
  }

  if (attributes.tanginess) {
    const preferredTanginess =
      preference.tanginess === 'Mildly tangy'
        ? 'Mild'
        : preference.tanginess === 'Sharp & sour'
          ? 'Sharp'
          : 'Balanced';
    const tanginessMatch =
      1 -
      Math.abs(TANG_RANK[preferredTanginess] - TANG_RANK[attributes.tanginess]) /
        (Object.keys(TANG_RANK).length - 1);
    weightedPoints += tanginessMatch * TASTE_WEIGHTS.tanginess;
    availableWeight += TASTE_WEIGHTS.tanginess;
    totalChecked += 1;
    if (tanginessMatch === 1) matchedAttributes += 1;
    reasons.push(
      tanginessMatch === 1
        ? 'Your preferred tanginess'
        : tanginessMatch > 0
          ? 'A similar tanginess'
          : `${attributes.tanginess.toLowerCase()} tanginess`
    );
  }

  if (attributes.oilBase) {
    const preferredOil = preference.oilBase.replace(' oil', '');
    const oilMatch = preferredOil === attributes.oilBase ? 1 : 0;
    weightedPoints += oilMatch * TASTE_WEIGHTS.oil;
    availableWeight += TASTE_WEIGHTS.oil;
    totalChecked += 1;
    if (oilMatch === 1) matchedAttributes += 1;
    reasons.push(
      oilMatch === 1 ? `${attributes.oilBase} oil` : `${attributes.oilBase} oil instead`
    );
  }

  if (attributes.heroIngredients && attributes.heroIngredients.length > 0) {
    const preferredIngredients = profileIngredients(preference);
    const availableIngredients = attributeIngredients(attributes);
    const ingredientMatches = preferredIngredients.filter((ingredient) =>
      availableIngredients.includes(ingredient)
    ).length;
    const ingredientMatch =
      preferredIngredients.length === 0 ? 0 : ingredientMatches / preferredIngredients.length;
    weightedPoints += ingredientMatch * TASTE_WEIGHTS.ingredients;
    availableWeight += TASTE_WEIGHTS.ingredients;
    totalChecked += 1;
    if (ingredientMatch === 1) matchedAttributes += 1;
    reasons.push(
      ingredientMatch > 0
        ? `${attributes.heroIngredients.join(', ')} ingredient match`
        : `${attributes.heroIngredients.join(', ')} as a different ingredient`
    );
  }

  if (typeof attributes.containsGarlic === 'boolean') {
    const garlicMatch =
      (preference.garlicPreference === 'With garlic') === attributes.containsGarlic ? 1 : 0;
    weightedPoints += garlicMatch * TASTE_WEIGHTS.garlic;
    availableWeight += TASTE_WEIGHTS.garlic;
    totalChecked += 1;
    if (garlicMatch === 1) matchedAttributes += 1;
    reasons.push(
      garlicMatch === 1
        ? attributes.containsGarlic
          ? 'Contains garlic, as preferred'
          : 'Garlic-free, as preferred'
        : attributes.containsGarlic
          ? 'Contains garlic'
          : 'Garlic-free'
    );
  }

  if (derived) {
    reasons.push('Matched using available catalogue details');
  }

  const normalizedPoints =
    availableWeight > 0 ? Math.round((weightedPoints / availableWeight) * 100) : 0;

  return {
    points: normalizedPoints,
    reasons,
    allAttributesMatched: totalChecked === 5 && matchedAttributes === 5 && !derived,
  };
}

export function rankTasteProducts(
  products: CustomerProduct[],
  preference: TasteProfile
): TasteRecommendationResults {
  const validation = validateTasteProfile(preference);
  if (!validation.ok) {
    throw new Error(`Please complete all taste preferences (${validation.missing.join(', ')}).`);
  }

  const requireGarlicFree = preference.garlicPreference === 'No garlic / Jain';
  const excludedReasons: TasteExcludedReasons = {
    garlicExcluded: 0,
    missingPrice: 0,
    unverifiableGarlic: 0,
  };
  const ranked: Array<TasteRecommendation & { allAttributesMatched: boolean }> = [];
  let derivedProfileCount = 0;

  for (const product of products) {
    const sizes = productSizes(product);
    if (sizes.length === 0) {
      excludedReasons.missingPrice += 1;
      continue;
    }

    const { attributes, derived } = resolvePartialAttributes(product);

    // Hard dietary exclusion: never recommend garlic-containing or unverifiable products
    // when the customer explicitly selects "No garlic / Jain".
    if (requireGarlicFree) {
      if (attributes.containsGarlic === true) {
        excludedReasons.garlicExcluded += 1;
        continue;
      }
      if (attributes.containsGarlic === undefined) {
        excludedReasons.unverifiableGarlic += 1;
        continue;
      }
    }

    const matchedSize = matchingSize(sizes, preference.jarSize);
    const selectedSize = matchedSize ?? closestSize(sizes, preference.jarSize);
    if (!selectedSize) {
      excludedReasons.missingPrice += 1;
      continue;
    }

    if (derived) {
      derivedProfileCount += 1;
    }

    const { points, reasons, allAttributesMatched } = getScore(preference, attributes, derived);
    const isAvailable = product.isAvailable !== false && product.manualOutOfStock !== true;

    ranked.push({
      product,
      matchPercentage: points,
      reasons,
      selectedSize,
      preferredSizeAvailable: Boolean(matchedSize),
      isAvailable,
      usesDerivedAttributes: derived,
      allAttributesMatched,
    });
  }

  const exactSizeMatches = ranked.filter((item) => item.preferredSizeAvailable);
  const pool = exactSizeMatches.length > 0 ? exactSizeMatches : ranked;

  pool.sort(
    (first, second) =>
      second.matchPercentage - first.matchPercentage ||
      Number(second.isAvailable) - Number(first.isAvailable) ||
      first.product.name.localeCompare(second.product.name)
  );

  const hasPerfectTasteMatch = pool.some(
    (item) => item.matchPercentage === 100 && item.allAttributesMatched
  );
  const recommendations: TasteRecommendation[] = pool.map(
    ({ allAttributesMatched: _ignored, ...rest }) => rest
  );
  const excludedCount =
    excludedReasons.garlicExcluded +
    excludedReasons.missingPrice +
    excludedReasons.unverifiableGarlic;
  const outOfStockCount = recommendations.filter((item) => !item.isAvailable).length;

  return {
    recommendations,
    preferredSizeAvailable: exactSizeMatches.length > 0,
    hasPerfectTasteMatch,
    isCloseMatchFallback: !hasPerfectTasteMatch && recommendations.length > 0,
    consideredCount: products.length,
    eligibleCount: recommendations.length,
    excludedCount,
    outOfStockCount,
    derivedProfileCount,
    excludedReasons,
  };
}
