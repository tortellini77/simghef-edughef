import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }

          if (id.includes('react-router-dom')) {
            return 'vendor-router';
          }

          if (id.includes('react') || id.includes('scheduler')) {
            return 'vendor-react';
          }

          if (id.includes('date-fns')) {
            return 'vendor-date-fns';
          }

          if (id.includes('lucide-react')) {
            return 'vendor-lucide';
          }

          if (id.includes('pdf-lib')) {
            return 'vendor-pdf';
          }

          return 'vendor';
        },
      },
    },
  },
});
