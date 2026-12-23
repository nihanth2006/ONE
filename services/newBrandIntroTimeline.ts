/**
 * MA INTI PACHALLU launch intro: exactly 5 seconds, 9:16, five scenes.
 * Pure timeline data + helpers (no React Native imports) so the timing can be unit-tested.
 * The screen drives one clock (0..5000 ms) and samples these keyframes, so every layer stays in sync.
 */
export const INTRO_DURATION_MS = 5000;
export const INTRO_ROUTE = '/newBrandIntro' as const;

export type Keyframes = ReadonlyArray<readonly [number, number]>;

export const INTRO_SCENES = [
  { key: 'mascot', label: 'Mascot intro: lid raises, camera pushes in', start: 0, end: 1000 },
  { key: 'reveal', label: 'Pickle reveal', start: 1000, end: 2000 },
  { key: 'thumbsUp', label: 'Thumbs-up moment', start: 2000, end: 3000 },
  { key: 'brand', label: 'Emerald and gold brand reveal with the original logo', start: 3000, end: 4000 },
  { key: 'final', label: 'Mascot, logo and tagline, then into login', start: 4000, end: 5000 },
] as const;

export const INTRO_TAGLINE = 'AUTHENTIC TASTE. HOMEMADE LOVE.';

/**
 * Layers, bottom to top. A lower layer is only hidden after the layer above it is fully opaque, so the
 * background never shows through (no black or empty frames at any time between 0 and 5000 ms).
 */
export const INTRO_LAYERS = {
  kitchen: {
    opacity: [[0, 1], [1150, 1], [1200, 0]],
    scale: [[0, 1], [1200, 1.12]],
  },
  reveal: {
    opacity: [[0, 0], [700, 0], [1150, 1], [2250, 1], [2300, 0]],
    scale: [[0, 1], [700, 1], [2300, 1.1]],
  },
  thumbsUp: {
    opacity: [[0, 0], [1900, 0], [2250, 1], [3250, 1], [3260, 0]],
    scale: [[0, 1], [2250, 1], [2400, 1.06], [2550, 1.01], [2700, 1.03], [3250, 1.07]],
  },
  emerald: {
    opacity: [[0, 0], [2950, 0], [3250, 1], [4100, 1], [4150, 0]],
    scale: [[0, 1], [2950, 1], [4100, 1.05]],
  },
  logo: {
    opacity: [[0, 0], [3150, 0], [3500, 1], [3900, 1], [4050, 0]],
    scale: [[0, 0.6], [3150, 0.6], [3600, 1.04], [3800, 1]],
  },
  poster: {
    opacity: [[0, 0], [3900, 0], [4050, 1]],
    scale: [[0, 1.05], [3900, 1.05], [5000, 1]],
    translateY: [[0, 0], [3900, 10], [4300, -6], [4650, 4], [5000, 0]],
  },
  goldFlash: {
    opacity: [[0, 0], [3750, 0], [3950, 0.9], [4300, 0]],
  },
  /** Fades to the app background in the last moments so the hand-over to the login screen has no visible cut. */
  handOver: {
    opacity: [[0, 0], [4780, 0], [5000, 1]],
  },
} as const satisfies Record<string, Record<string, Keyframes>>;

export function keyframeInputs(kf: Keyframes): number[] {
  return kf.map((k) => k[0]);
}
export function keyframeOutputs(kf: Keyframes): number[] {
  return kf.map((k) => k[1]);
}

/** Linear interpolation between keyframes, clamped at both ends. Same maths as reanimated's interpolate(..., CLAMP). */
export function sampleKeyframes(kf: Keyframes, ms: number): number {
  if (kf.length === 0) return 0;
  if (ms <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    const [t1, v1] = kf[i];
    if (ms <= t1) {
      const [t0, v0] = kf[i - 1];
      return t1 === t0 ? v1 : v0 + ((v1 - v0) * (ms - t0)) / (t1 - t0);
    }
  }
  return kf[kf.length - 1][1];
}

export function sceneAt(ms: number): (typeof INTRO_SCENES)[number] {
  const t = Math.min(Math.max(ms, 0), INTRO_DURATION_MS - 1);
  return INTRO_SCENES.find((s) => t >= s.start && t < s.end) ?? INTRO_SCENES[INTRO_SCENES.length - 1];
}

/** Content layers that can cover the frame at time ms (the hand-over fade is separate). */
const CONTENT_LAYERS = ['kitchen', 'reveal', 'thumbsUp', 'emerald', 'poster'] as const;

/** Highest opacity among the full-frame picture layers stacked bottom to top: 1 means the frame is completely covered by a picture. */
export function frameCoverage(ms: number): number {
  let uncovered = 1;
  for (const k of CONTENT_LAYERS) uncovered *= 1 - sampleKeyframes(INTRO_LAYERS[k].opacity, ms);
  return 1 - uncovered;
}

/** Position of a point given as a fraction of an image drawn with "cover" fitting in a container (so overlays line up with the artwork). */
export function coverPoint(container: { w: number; h: number }, image: { w: number; h: number }, fx: number, fy: number): { x: number; y: number; scale: number } {
  const scale = Math.max(container.w / image.w, container.h / image.h);
  const drawnW = image.w * scale;
  const drawnH = image.h * scale;
  return {
    x: (container.w - drawnW) / 2 + fx * drawnW,
    y: (container.h - drawnH) / 2 + fy * drawnH,
    scale,
  };
}

/** Where the golden ellipse sits in the emerald background picture (fractions of its width/height). */
export const EMERALD_ELLIPSE_CENTER = { fx: 0.5, fy: 0.41 } as const;
export const EMERALD_IMAGE_SIZE = { w: 941, h: 1672 } as const;

export type IntroSparkle = { fx: number; fy: number; size: number; delay: number; life: number };

/** Fixed sparkle positions around the logo (deterministic: no randomness). Timing is in ms on the intro clock. */
export function introSparkles(): IntroSparkle[] {
  const out: IntroSparkle[] = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.4;
    const ring = i % 2 === 0 ? 0.46 : 0.36;
    out.push({
      fx: 0.5 + Math.cos(a) * ring,
      fy: EMERALD_ELLIPSE_CENTER.fy + Math.sin(a) * ring * 0.34,
      size: 5 + (i % 3) * 3,
      delay: 3300 + (i % 7) * 90,
      life: 650 + (i % 4) * 120,
    });
  }
  return out;
}
