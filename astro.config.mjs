import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readdirSync, readFileSync } from 'node:fs';
import { ARTICLES_CANONICAL } from './src/data/config.mjs';

// SITE_URL і BASE_PATH задаються у GitHub Actions.
// Для github.io: SITE_URL=https://victorklioba.github.io BASE_PATH=/cooperandhunter
// Для власного домену: SITE_URL=https://cooperandhunter.lviv.ua BASE_PATH=/
const site = process.env.SITE_URL || 'https://victorklioba.github.io';
const base = process.env.BASE_PATH || '/cooperandhunter';

// lastmod у sitemap для статей: з полів updated/date у frontmatter
const articleDates = new Map();
for (const f of readdirSync(new URL('./src/content/articles/', import.meta.url))) {
  if (!f.endsWith('.md')) continue;
  const fm = readFileSync(new URL(`./src/content/articles/${f}`, import.meta.url), 'utf8').split('---')[1] || '';
  if (/^draft:\s*true/m.test(fm)) continue;
  const d = fm.match(/^updated:\s*['"]?([\d-]+)/m)?.[1] || fm.match(/^date:\s*['"]?([\d-]+)/m)?.[1];
  if (d) articleDates.set(f.replace(/\.md$/, ''), d);
}
const latestArticle = [...articleDates.values()].sort().at(-1);

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [sitemap({
    filter: (page) => !page.includes('/cart/') && !page.includes('/catalog/Wall_Conditioners') && !page.includes('/404')
      // копії статей з canonical на інший сайт у sitemap не потрапляють
      && !(ARTICLES_CANONICAL && /\/articles\/[^/]+\/$/.test(page)),
    serialize(item) {
      const m = item.url.match(/\/articles\/([^/]+)\/$/);
      if (m && articleDates.has(m[1])) item.lastmod = new Date(articleDates.get(m[1])).toISOString();
      else if (/\/articles\/$/.test(item.url) && latestArticle) item.lastmod = new Date(latestArticle).toISOString();
      return item;
    },
  })],
  vite: { plugins: [tailwindcss()] },
  build: { format: 'directory' },
});
