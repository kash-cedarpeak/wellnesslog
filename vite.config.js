import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  build: {
    rollupOptions: {
      input: mode === "demo" ? "index.html" : ["index.html", "signin.html"],
    },
    license: { fileName: "third-party-licenses.txt" },
  },
}));
