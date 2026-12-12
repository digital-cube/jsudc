// Components under Jest with jest-expo and React Native Testing Library (spec 2026-11-30 §7.8).
// Modules without a component run under Vitest (vitest.config.ts); `npm test` runs both.
/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  rootDir: __dirname,
  testMatch: ["<rootDir>/test/components/**/*.test.tsx"],
  setupFiles: ["<rootDir>/test/components/setup.cjs", "@shopify/flash-list/jestSetup"],
  // Well above RNTL's asyncUtilTimeout (setup.cjs): a test makes several waits, and a slow
  // runner's first test of a file pays for the cold start on top of them.
  testTimeout: 60_000,
  // The sources import `./x.js` (NodeNext); the file is `./x.ts(x)`.
  // lucide-react-native's `react-native` condition is an .mjs file Jest would not transform: its
  // CommonJS build instead.
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^lucide-react-native$": require.resolve("lucide-react-native"),
  },
  // jest-expo's list, plus the ESM packages this one imports. @jsudc/* resolve to the
  // workspaces' dist (outside node_modules), which Babel transforms anyway.
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|expo-modules-core|@react-native-async-storage|lucide-react-native|react-native-svg|@shopify/flash-list|marked|@jsudc)(/|$))",
  ],
};
