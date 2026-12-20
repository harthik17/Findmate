import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// NOTE: vite-plugin-pwa's workbox-build uses dynamic require() which is not
// supported in ESM on Node 18.x. The PWA functionality is achieved manually:
//   - /public/manifest.webmanifest (linked in index.html)
//   - /public/sw.js (registered in main.tsx)
// When Node 20+ is available, re-enable VitePWA by uncommenting below.

export default defineConfig({
  plugins: [
    react(),
    // VitePWA({ ... }) — see above note
  ],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
          leaflet: ['leaflet', 'react-leaflet'],
          ai: ['@google/generative-ai'],
        },
      },
    },
  },
});
