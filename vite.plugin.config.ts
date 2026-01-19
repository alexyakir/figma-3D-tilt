import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  root: path.resolve(__dirname, "app/src/ui"),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "app/src"),
      "@/app": path.resolve(__dirname, "app/src"),
    },
  },
  plugins: [react(), tailwindcss(), viteSingleFile()],
  base: "./",
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "app/src/ui/ui.html"),
    },
  },
  define: {
    __BUILD_STAMP__: JSON.stringify(process.env.BUILD_STAMP),
    __DEV_GUI_ENABLED__: process.env.DEV_GUI_ENABLED !== 'false',
  },
})


