// How long findBy* / waitFor wait, for every component test (RNTL's default is 1000 ms). A CI
// runner renders a file's first screen several times slower than a laptop — the kanban file's
// first `findByText("Showing 6 of 6")` missed 1 s there (TCKQYNDPNQ). The value is a ceiling:
// a wait that is met returns at once, so only a failing test pays for it. Jest's own per-test
// timeout (jest.config.cjs) stays well above it. A per-call `{ timeout }` is for a wait that needs
// more than this. `pure`: the main entry would register its afterEach cleanup here, before Jest's
// globals exist, and then never again.
require("@testing-library/react-native/pure").configure({ asyncUtilTimeout: 10_000 });

// Native modules the package touches, mocked as their packages document.
// 3.x exports its mock as `/jest`; 2.x (the one Expo SDK 58 pins) ships `jest/async-storage-mock`.
jest.mock("@react-native-async-storage/async-storage", () => {
  try {
    return require("@react-native-async-storage/async-storage/jest");
  } catch {
    return require("@react-native-async-storage/async-storage/jest/async-storage-mock");
  }
});
jest.mock("@react-native-community/netinfo", () =>
  require("@react-native-community/netinfo/jest/netinfo-mock.js"),
);
