import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const PAGES = ['/', '/readings', '/alerts', '/sites', '/ai-insights', '/privacy', '/terms']; // keep in sync with src/seo.js

// Fills in your real website address at build time and writes robots.txt + sitemap.xml.
function seo(env) {
  const site = (env.VITE_SITE_URL || 'http://localhost:5173').replace(/\/$/, '');
  const api = (env.VITE_API_URL || '').replace(/\/$/, '');
  const gsc = env.VITE_GSC_TOKEN || '';
  return {
    name: 'airsense-seo',
    transformIndexHtml(html) {
      return html
        .replaceAll('__SITE_URL__', site)
        .replace('<!--GSC-->', gsc ? `<meta name="google-site-verification" content="${gsc}" />` : '')
        .replace('<!--PRECONNECT-->', api ? `<link rel="preconnect" href="${api}" crossorigin />` : '');
    },
    generateBundle() {
      const day = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n` });
      this.emitFile({
        type: 'asset', fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${site}${p === '/' ? '/' : p}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), seo(loadEnv(mode, process.cwd(), 'VITE_'))],
  server: { proxy: { '/api': 'http://localhost:4000', '/uploads': 'http://localhost:4000' } },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Libraries rarely change, so keep them in their own files: returning visitors reuse them from cache after each deploy.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'charts';
          if (id.includes('react')) return 'react';
          return undefined;
        },
      },
    },
  },
}));
