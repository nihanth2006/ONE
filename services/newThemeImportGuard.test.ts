import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Global dark mode works by routing UI imports through the themed wrappers in /theme.
 * Expo's web transformer rewrites named 'react-native' imports to react-native-web deep imports before Metro can
 * redirect them, so app source must import from '@/theme/newThemedReactNative' explicitly.
 */
const ROOT = path.resolve(__dirname, '..');
const DIRS = ['app', 'components', 'constants', 'store', 'lib', 'utils', 'data', 'services'];

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

describe('themed import guard', () => {
  it("no app source imports 'react-native' directly (use @/theme/newThemedReactNative)", () => {
    const offenders: string[] = [];
    for (const d of DIRS) {
      for (const f of walk(path.join(ROOT, d))) {
        if (!/\.(ts|tsx)$/.test(f) || /\.test\.ts$/.test(f)) continue;
        const src = fs.readFileSync(f, 'utf8');
        if (/from\s+['"]react-native['"]/.test(src)) offenders.push(path.relative(ROOT, f));
      }
    }
    assert.deepEqual(offenders, []);
  });
  it('the themed wrapper module exists and re-exports react-native', () => {
    const src = fs.readFileSync(path.join(ROOT, 'theme/newThemedReactNative.tsx'), 'utf8');
    assert.match(src, /export \* from 'react-native'/);
  });
});
