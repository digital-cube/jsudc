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
