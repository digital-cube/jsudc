import { defineConfig } from "vitest/config";

// The pure modules of the app (the route of a menu url, the backend URL, the generated brand and
// README modules). The screens run under Jest (jest.config.cjs, test/components), and on the
// emulator in the Maestro flows.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
