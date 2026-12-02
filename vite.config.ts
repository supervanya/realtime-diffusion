import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  server: {
    host: true,
    open: false,
    // The "Local" Flux backend: flux-example/server.py.
    proxy: {
      "/local-flux": {
        target: "http://127.0.0.1:8000",
        rewrite: (path) => path.replace(/^\/local-flux/, ""),
      },
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        form: resolve(__dirname, "form.html"),
      },
    },
  },
});
