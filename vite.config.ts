import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000';

  return {
    plugins: [react(), {
      name: 'site-document-metadata',
      transformIndexHtml(html) {
        const variant = env.VITE_SITE_VARIANT || process.env.VITE_SITE_VARIANT || 'simghef';
        const brand = variant === 'edughef' ? 'EduGHEF' : variant === 'conferences' || variant === 'soirees' ? 'Conférences EduGHEF' : 'SIMGHEF';
        const description = `Découvrez le catalogue et les événements ${brand}.`;
        return html.replace(/<title>.*?<\/title>/, `<title>${brand} — Formations et événements</title>`)
          .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${description}" />`);
      },
    }],
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api(?=\/|$)/, '') || '/',
        },
      },
    },
    optimizeDeps: {
      exclude: ['lucide-react'],
      include: ['xlsx'],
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
  };
});
