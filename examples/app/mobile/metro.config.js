// Metro in the npm workspace: Expo's defaults already watch the repository root and resolve the
// hoisted node_modules. @jsudc/core, @jsudc/react and @jsudc/react-native resolve to their built
// `dist` (their package exports; the root `prepare` builds them, `npm run dev:mobile` rebuilds
// the native package on change); @jsudc/shared is TypeScript source, transformed as app code.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const SHARED = path.resolve(__dirname, "..", "shared");

const config = getDefaultConfig(__dirname);
// `exports` maps decide what a package import resolves to, as in Node and Vite.
config.resolver.unstable_enablePackageExports = true;
// @jsudc/shared's sources import each other as `./x.js` (NodeNext, as the backend runs them):
// the file is `./x.ts`. Within that package a relative `.js` request resolves without the
// extension, so Metro finds the TypeScript file.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName.startsWith(".") &&
    moduleName.endsWith(".js") &&
    context.originModulePath.startsWith(SHARED + path.sep)
  ) {
    return context.resolveRequest(context, moduleName.slice(0, -3), platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
