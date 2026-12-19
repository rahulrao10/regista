import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/contracts/**/*.test.ts"],
    exclude: ["**/*.spec.ts", "node_modules/**"],
  },
});
