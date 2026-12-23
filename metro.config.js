const { getDefaultConfig } = require('expo/metro-config');
const fs = require('fs');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Avoid tslib@1.x's ESM wrapper (tslib/modules/index.js) which tries to destructure
// tslib.default from CJS ../tslib.js and throws in Metro/Hermes web bundles.
const tslibEs6Path = path.join(path.dirname(require.resolve('tslib')), 'tslib.es6.js');
const THEMED_MODULES = {
  'react-native': 'newThemedReactNative.tsx',
  '@expo/vector-icons': 'newThemedVectorIcons.tsx',
  'expo-linear-gradient': 'newThemedLinearGradient.tsx',
  'expo-image': 'newThemedExpoImage.tsx',
  'react-native-safe-area-context': 'newThemedSafeAreaContext.tsx',
};
const prevResolveRequest = config.resolver?.resolveRequest;

config.resolver = {
  ...config.resolver,
  resolveRequest: (context, moduleName, platform) => {
    // Global light / dark theme: app-source imports of these modules are served by themed wrappers in /theme
    // (render-time colour mapping). Libraries in node_modules and the wrappers themselves keep the real modules.
    // NOTE: on web Expo's transformer rewrites named 'react-native' imports to react-native-web deep imports before
    // this resolver runs, so app source imports '@/theme/newThemedReactNative' explicitly (guarded by
    // services/newThemeImportGuard.test.ts). The 'react-native' entry below only covers require() calls.
    const themedTarget = THEMED_MODULES[moduleName];
    if (themedTarget) {
      const origin = (context.originModulePath || '').split(path.sep).join('/');
      if (origin && !origin.includes('/node_modules/') && !origin.includes('/theme/newThemed')) {
        return { filePath: path.join(__dirname, 'theme', themedTarget), type: 'sourceFile' };
      }
    }
    if (moduleName === 'tslib' || moduleName === 'tslib/modules/index.js') {
      return {
        filePath: tslibEs6Path,
        type: 'sourceFile',
      };
    }
    if (prevResolveRequest) {
      return prevResolveRequest(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
  },
};

// In Expo Web dev mode, Metro intercepts `/assets/*` before serving `/public/assets/*`.
// Production builds (`expo export --platform web`) copy `public/**` directly to `dist/**`.
// This lightweight Metro dev middleware serves static files from `public/assets/*` when present.
const publicAssetsDir = path.resolve(__dirname, 'public', 'assets');
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};
const prevEnhanceMiddleware = config.server?.enhanceMiddleware;

config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, metroServer) => {
    const baseMiddleware = prevEnhanceMiddleware
      ? prevEnhanceMiddleware(middleware, metroServer)
      : middleware;

    return (req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && typeof req.url === 'string') {
        const cleanUrl = req.url.split('?')[0];
        if (cleanUrl.startsWith('/assets/')) {
          try {
            const rel = decodeURIComponent(cleanUrl.slice('/assets/'.length));
            const candidate = path.resolve(publicAssetsDir, rel);
            if (
              candidate.startsWith(publicAssetsDir + path.sep) &&
              fs.existsSync(candidate) &&
              fs.statSync(candidate).isFile()
            ) {
              const ext = path.extname(candidate).toLowerCase();
              res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
              res.setHeader('Cache-Control', 'public, max-age=3600');
              if (req.method === 'HEAD') {
                res.statusCode = 200;
                res.end();
                return;
              }
              fs.createReadStream(candidate).pipe(res);
              return;
            }
          } catch {
            // Fall through to Metro's default middleware on malformed URI
          }
        }
      }
      return baseMiddleware(req, res, next);
    };
  },
};

module.exports = config;
