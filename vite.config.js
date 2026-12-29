import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  build: {
    rollupOptions: {
      input: mode === "demo" ? "index.html" : ["index.html", "signin.html"],
      output: {
        // Tesseract requests this exact filename relative to langPath.
        assetFileNames: ({ names }) =>
          names.includes("eng.traineddata.gz")
            ? "assets/ocr-[hash]/eng.traineddata.gz"
            : "assets/[name]-[hash][extname]",
      },
    },
    license: { fileName: "third-party-licenses.txt" },
  },
}));
