import { transformWithOxc } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Existing CRA codebase keeps JSX inside .js files under src/.
function jsxInJs() {
  let isServe = false;
  return {
    name: "treat-js-files-as-jsx",
    enforce: "pre" as const,
    configResolved(config: { command: string }) {
      isServe = config.command === "serve";
    },
    async transform(code: string, id: string) {
      const [filepath] = id.split("?");
      if (!/\/src\/.*\.js$/.test(filepath)) return null;
      return transformWithOxc(code, filepath, {
        lang: "jsx",
        jsx: { runtime: "automatic", development: isServe },
      });
    },
  };
}

export default defineConfig({
  plugins: [jsxInJs(), react()],
  envPrefix: "REACT_APP_",
  optimizeDeps: {
    rolldownOptions: {
      moduleTypes: {
        ".js": "jsx",
      },
    },
  },
  server: {
    port: 3000,
  },
  build: {
    outDir: "build",
    sourcemap: true,
  },
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://localhost/",
      },
    },
    globals: true,
    clearMocks: true,
    setupFiles: ["./src/setupTests.js"],
  },
});
