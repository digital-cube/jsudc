import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Modules without a component, in Node (spec 2026-11-30 §7.8). Components run under Jest with
// jest-expo (jest.config.cjs): React Native's sources are Flow and need its Babel preset.
export default defineConfig({
  test: {
    name: "udc-react-native",
    root: fileURLToPath(new URL(".", import.meta.url)),
    include: ["test/unit/**/*.test.ts"],
    environment: "node",
  },
});
