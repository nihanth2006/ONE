import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INTRO_DURATION_MS, INTRO_LAYERS, INTRO_SCENES, INTRO_TAGLINE, INTRO_ROUTE,
  coverPoint, frameCoverage, introSparkles, sampleKeyframes, sceneAt,
} from './newBrandIntroTimeline';
import { resolveRootStartupRoute, TARGET_AUTH_ROUTE, resetStartupSplashSessionForTests } from './newSplashTimeline';
import { getProtectedRoleForPathname } from './newAuthSessionRules';

const ROOT = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('the intro lasts exactly 5 seconds and has the five scenes back to back', () => {
  assert.equal(INTRO_DURATION_MS, 5000);
  assert.equal(INTRO_SCENES.length, 5);
  assert.equal(INTRO_SCENES[0].start, 0);
  assert.equal(INTRO_SCENES[4].end, 5000);
  for (let i = 1; i < INTRO_SCENES.length; i++) assert.equal(INTRO_SCENES[i].start, INTRO_SCENES[i - 1].end);
  assert.deepEqual(INTRO_SCENES.map((s) => s.key), ['mascot', 'reveal', 'thumbsUp', 'brand', 'final']);
  assert.equal(sceneAt(0).key, 'mascot');
  assert.equal(sceneAt(1500).key, 'reveal');
  assert.equal(sceneAt(2500).key, 'thumbsUp');
  assert.equal(sceneAt(3500).key, 'brand');
  assert.equal(sceneAt(4500).key, 'final');
  assert.equal(sceneAt(5000).key, 'final');
  assert.equal(INTRO_TAGLINE, 'AUTHENTIC TASTE. HOMEMADE LOVE.');
});

test('every keyframe stays inside 0..5000 ms', () => {
  for (const layer of Object.values(INTRO_LAYERS)) {
    for (const kf of Object.values(layer) as ReadonlyArray<ReadonlyArray<readonly [number, number]>>) {
      let prev = -1;
      for (const [ms] of kf) { assert.ok(ms >= 0 && ms <= 5000); assert.ok(ms >= prev, 'keyframes are in time order'); prev = ms; }
    }
  }
});

test('no empty or background-only frame at any moment of the 5 seconds', () => {
  for (let ms = 0; ms <= INTRO_DURATION_MS; ms += 5) {
    assert.ok(frameCoverage(ms) > 0.999, `frame at ${ms} ms is not fully covered by artwork (${frameCoverage(ms)})`);
  }
});

test('opening frame is the mascot, the brand logo shows only in the brand reveal, the final frame is the full poster', () => {
  assert.equal(sampleKeyframes(INTRO_LAYERS.kitchen.opacity, 0), 1);
  assert.ok(sampleKeyframes(INTRO_LAYERS.kitchen.scale, 1000) > sampleKeyframes(INTRO_LAYERS.kitchen.scale, 0), 'camera pushes in');
  assert.equal(sampleKeyframes(INTRO_LAYERS.reveal.opacity, 1500), 1);
  assert.equal(sampleKeyframes(INTRO_LAYERS.thumbsUp.opacity, 2600), 1);
  for (const ms of [0, 500, 1500, 2500, 3000]) assert.equal(sampleKeyframes(INTRO_LAYERS.logo.opacity, ms), 0);
  assert.equal(sampleKeyframes(INTRO_LAYERS.logo.opacity, 3600), 1);
  assert.equal(sampleKeyframes(INTRO_LAYERS.logo.scale, 3800), 1, 'the logo settles at its true size');
  assert.ok(sampleKeyframes(INTRO_LAYERS.goldFlash.opacity, 3950) > 0.8, 'golden reveal');
  for (const ms of [4100, 4500, 5000]) assert.equal(sampleKeyframes(INTRO_LAYERS.poster.opacity, ms), 1);
  assert.equal(sampleKeyframes(INTRO_LAYERS.handOver.opacity, 4700), 0);
  assert.equal(sampleKeyframes(INTRO_LAYERS.handOver.opacity, 5000), 1);
});

test('artwork lines up with the picture it sits on (cover fitting)', () => {
  const same = coverPoint({ w: 941, h: 1672 }, { w: 941, h: 1672 }, 0.5, 0.41);
  assert.equal(Math.round(same.x), 471); assert.equal(Math.round(same.y), Math.round(0.41 * 1672));
  const wide = coverPoint({ w: 1000, h: 1672 }, { w: 941, h: 1672 }, 0.5, 0.5); // wider than the picture: sides fit, top/bottom crop
  assert.equal(Math.round(wide.x), 500);
  assert.equal(Math.round(wide.y), 836);
});

test('sparkles are fixed (no randomness) and all finish before the intro ends', () => {
  const a = introSparkles(); const b = introSparkles();
  assert.deepEqual(a, b);
  assert.ok(a.length >= 10);
  for (const s of a) { assert.ok(s.delay >= 3000); assert.ok(s.delay + s.life <= INTRO_DURATION_MS); }
});

test('startup: the intro is the launch screen, goes to login, and is a public route', () => {
  resetStartupSplashSessionForTests();
  assert.equal(INTRO_ROUTE, '/newBrandIntro');
  assert.equal(resolveRootStartupRoute({}), INTRO_ROUTE);
  assert.equal(TARGET_AUTH_ROUTE, '/auth/login');
  assert.equal(getProtectedRoleForPathname('/newBrandIntro'), null);
  const layout = read('app/_layout.tsx');
  assert.match(layout, /name="newBrandIntro"/);
});

test('screen uses the original logo file and the supplied artwork, runs for the full duration and hands over once', () => {
  const src = read('app/newBrandIntro.tsx');
  assert.match(src, /getBrandLogoSource\(\)/);
  assert.match(src, /contentFit="contain"/); // native logo ratio, never stretched
  assert.match(src, /duration: INTRO_DURATION_MS/);
  assert.match(src, /createSingleFireNavigator/);
  assert.doesNotMatch(src, /from 'react-native'/);
  assert.doesNotMatch(src, /Telugu|మా ఇంటి|MA INTI PACHALLU/); // brand text is never retyped, only the supplied pictures are shown
  for (const f of ['newIntroKitchenLidOn', 'newIntroPotReveal', 'newIntroThumbsUp', 'newIntroEmeraldGold', 'newIntroBrandPoster']) {
    assert.ok(fs.existsSync(path.join(ROOT, `assets/newbrand/intro/${f}.webp`)), f);
    assert.match(src, new RegExp(f));
  }
  assert.match(read('.gitattributes'), /assets\/newbrand\/\*\* -filter -diff -merge -text/); // stored as normal files, not LFS
});
