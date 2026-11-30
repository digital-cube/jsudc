import { defineConfig } from "vitest/config";

// The pure modules of the app (the route of a menu url, the backend URL); screens are proven on
// the emulator by the Maestro flows.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
