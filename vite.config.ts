import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: [
      "tests/unit/**/*.test.ts",
      "tests/contracts/**/*.test.ts",
      "tests/integration/**/*.test.ts",
    ],
    // The integration suites talk to a remote database.
    testTimeout: 120_000,
    hookTimeout: 60_000,
    exclude: ["**/*.spec.ts", "node_modules/**"],
  },
});
