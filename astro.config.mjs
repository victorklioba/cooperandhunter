import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// SITE_URL і BASE_PATH задаються у GitHub Actions.
// Для github.io: SITE_URL=https://victorklioba.github.io BASE_PATH=/cooperandhunter
// Для власного домену: SITE_URL=https://cooperandhunter.lviv.ua BASE_PATH=/
const site = process.env.SITE_URL || 'https://victorklioba.github.io';
const base = process.env.BASE_PATH || '/cooperandhunter';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.includes('/cart/') && !page.includes('/catalog/Wall_Conditioners') })],
  vite: { plugins: [tailwindcss()] },
  build: { format: 'directory' },
});
