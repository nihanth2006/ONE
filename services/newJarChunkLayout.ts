/**
 * Deterministic, product-specific arrangement of the pickle pieces visible through the glass of a jar.
 * The same product id always produces the same jar; different products produce different jars.
 * Pure (no React Native imports) so it can be unit-tested.
 */
export interface JarChunk {
  /** left / top as a fraction of the jar body (0..1) */
  x: number;
  y: number;
  /** width / height in px */
  w: number;
  h: number;
  rotateDeg: number;
  /** 0 = deep, 1 = mid, 2 = accent colour of the product's visual profile */
  tone: 0 | 1 | 2;
  glossy: boolean;
}

export interface JarBubble {
  x: number;
  y: number;
  size: number;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pieces are concentrated in the bands that stay visible around the label (top shoulder, bottom, both sides). */
export function getJarChunkLayout(seedKey: string, count = 20): JarChunk[] {
  const rnd = mulberry32(hashString(seedKey));
  const chunks: JarChunk[] = [];
  for (let i = 0; i < count; i++) {
    const band = i % 4; // 0 top shoulder, 1 bottom, 2 left side, 3 right side
    let x: number;
    let y: number;
    if (band === 0) { x = 0.08 + rnd() * 0.78; y = 0.1 + rnd() * 0.18; }
    else if (band === 1) { x = 0.06 + rnd() * 0.8; y = 0.78 + rnd() * 0.16; }
    else if (band === 2) { x = 0.0 + rnd() * 0.1; y = 0.25 + rnd() * 0.55; }
    else { x = 0.86 + rnd() * 0.1; y = 0.25 + rnd() * 0.55; }
    chunks.push({
      x,
      y,
      w: 9 + rnd() * 13,
      h: 6 + rnd() * 8,
      rotateDeg: Math.round((rnd() - 0.5) * 120),
      tone: (Math.floor(rnd() * 3) % 3) as 0 | 1 | 2,
      glossy: rnd() > 0.45,
    });
  }
  return chunks;
}

export function getJarBubbles(seedKey: string, count = 7): JarBubble[] {
  const rnd = mulberry32(hashString(seedKey + ':bubbles'));
  return Array.from({ length: count }, () => ({ x: 0.1 + rnd() * 0.8, y: 0.08 + rnd() * 0.84, size: 1.4 + rnd() * 2.4 }));
}
