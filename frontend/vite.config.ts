import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // "Last updated" in the public website footer (GIGW).
  define: { "import.meta.env.VITE_BUILD_DATE": JSON.stringify(new Date().toISOString().slice(0, 10)) },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/*.png", "reference/*.jpg"],
      manifest: {
        name: "DEWATS O&M Monitoring",
        short_name: "DEWATS O&M",
        description: "Operation and maintenance tasks, reference pictures and escalations for DEWATS and greywater systems",
        id: "/",
        start_url: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#FAFAF9",
        theme_color: "#C2410C",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // App shell, self-hosted fonts and all reference pictures are precached: everything opens offline.
        globPatterns: ["**/*.{js,css,html,woff2,png,jpg,svg,webp}"],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: "/index.html",
      },
    }),
  ],
  server: { port: 5173 },
});
