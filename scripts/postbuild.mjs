// Після збірки: redirect-сторінки для старих URL попереднього сайту, robots.txt і manifest.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { categories, slugify } from '../src/data/categories.mjs';

const site = (process.env.SITE_URL || 'https://victorklioba.github.io').replace(/\/$/, '');
const base = (process.env.BASE_PATH || '/cooperandhunter').replace(/\/$/, '');
const dist = new URL('../dist/', import.meta.url).pathname;
const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));

const page = (to) => `<!doctype html><html lang="uk"><head><meta charset="utf-8"><title>Сторінка переїхала</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${site}${base}${to}"><meta http-equiv="refresh" content="0; url=${base}${to}">
</head><body><p>Сторінка переїхала: <a href="${base}${to}">${base}${to}</a></p></body></html>`;

const redirects = new Map([
  ['/shipping/', '/contacts/'],
  ['/catalog/Multi_split_systems/', '/catalog/multy-split-systemy/'],
]);
const used = new Set();
for (const c of categories) {
  redirects.set(`/catalog/${c.legacy}/`, `/catalog/${c.slug}/`);
  const data = catalog.categories[c.slug] || {};
  const add = (m, seriesApi) => {
    let slug = slugify(m.name);
    if (used.has(slug)) slug = `${slug}-${m.code}`;
    used.add(slug);
    const seg = seriesApi ?? 'subcategory';
    redirects.set(`/catalog/${c.legacy}/${seg}/${m.name}/`, `/product/${slug}/`);
  };
  if (c.series) {
    for (const s of c.series) {
      redirects.set(`/catalog/${c.legacy}/${s.api}/`, `/catalog/${c.slug}/${s.slug}/`);
      (data[s.slug] || []).forEach((m) => add(m, s.api));
    }
  } else {
    (data._all || []).forEach((m) => add(m, null));
  }
}
// Старі посилання в меню: Alpha(I) вів у Wall_Conditioners
redirects.set('/catalog/Wall_Conditioners/Alpha(I)/', '/catalog/multy-split-systemy/');

let n = 0;
for (const [from, to] of redirects) {
  const dir = join(dist, from);
  if (from.includes('..')) continue;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.html'), page(to));
  n++;
}

await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: ${base}/cart/\n\nSitemap: ${site}${base}/sitemap-index.xml\n`);
await writeFile(join(dist, 'manifest.webmanifest'), JSON.stringify({
  name: 'Cooper&Hunter Львів', short_name: 'C&H Львів', lang: 'uk', start_url: `${base}/`, scope: `${base}/`,
  display: 'standalone', background_color: '#ffffff', theme_color: '#1d4f9c',
  icons: [{ src: `${base}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png' }],
}, null, 1));
await writeFile(join(dist, '.nojekyll'), '');
console.log(`postbuild: ${n} redirect-сторінок, robots.txt, manifest`);
