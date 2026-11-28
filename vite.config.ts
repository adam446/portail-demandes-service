import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// L'interface vit dans web/ ; en développement, /api est relayé vers le serveur Express.
export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': `http://localhost:${process.env.PORT ?? 4000}`,
    },
  },
});
