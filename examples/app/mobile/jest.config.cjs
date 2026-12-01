// The app's screens under Jest with jest-expo and React Native Testing Library, as
// @jsudc/react-native's components are (spec 2026-11-30 §7.8): React Native's sources are Flow
// and need its Babel preset, which Vitest has not. The pure modules stay under Vitest
// (vitest.config.ts); `npm test` runs both.
/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  rootDir: __dirname,
  testMatch: ["<rootDir>/test/components/**/*.test.tsx"],
  setupFiles: ["<rootDir>/test/components/setup.cjs", "@shopify/flash-list/jestSetup"],
  // lucide-react-native's `react-native` condition is an .mjs file Jest would not transform: its
  // CommonJS build instead. The packages' sources say `./x.js` for `./x.ts`.
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^lucide-react-native$": require.resolve("lucide-react-native"),
  },
  // jest-expo's list, plus the ESM packages the app imports. @jsudc/* resolve to the workspaces
  // (their dist, the example's shared sources), outside node_modules, which Babel transforms.
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|expo-modules-core|@react-native-async-storage|lucide-react-native|react-native-svg|@shopify/flash-list|marked|@jsudc)(/|$))",
  ],
};
