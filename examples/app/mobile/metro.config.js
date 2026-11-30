// Metro in the npm workspace: Expo's defaults already watch the repository root and resolve the
// hoisted node_modules. @jsudc/core, @jsudc/react and @jsudc/react-native resolve to their built
// `dist` (their package exports; the root `prepare` builds them, `npm run dev:mobile` rebuilds
// the native package on change); @jsudc/shared is TypeScript source, transformed as app code.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// `exports` maps decide what a package import resolves to, as in Node and Vite.
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
