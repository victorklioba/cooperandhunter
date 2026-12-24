// Після збірки: redirect-сторінки для старих URL попереднього сайту, robots.txt і manifest.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { categories, slugify } from '../src/data/categories.mjs';
import { RATE, CATALOG_PDF } from '../src/data/config.mjs';
import { isVisible, uahOf } from '../src/data/items.mjs';
import { INSTALL_PRICE_TEXT } from '../src/data/install.mjs';

const site = (process.env.SITE_URL || 'https://cooperandhunter.lviv.ua').replace(/\/$/, '');
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '');
const dist = new URL('../dist/', import.meta.url).pathname;
const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
// Локальні розділи (не з бекенду), як у src/lib/catalog.ts
const local = { 'heat-pumps': JSON.parse(await readFile(new URL('../src/data/heat-pumps.json', import.meta.url), 'utf8')) };

const page = (to) => `<!doctype html><html lang="uk"><head><meta charset="utf-8"><title>Сторінка переїхала</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${site}${base}${to}"><meta http-equiv="refresh" content="0; url=${base}${to}">
</head><body><p>Сторінка переїхала: <a href="${base}${to}">${base}${to}</a></p></body></html>`;

const redirects = new Map([
  ['/shipping/', '/contacts/'],
  ['/catalog/Multi_split_systems/', '/catalog/multy-split-systemy/'],
]);
const used = new Set();
// Перейменування: [старий slug, новий]; адреси старого сайту знають товар за старою назвою (oldName)
const renamed = [];
const names = (m) => [...new Set([m.name, m.oldName].filter(Boolean))];
for (const c of categories) {
  redirects.set(`/catalog/${c.legacy}/`, `/catalog/${c.slug}/`);
  if (c.local) {
    const { legacy = [] } = local[c.local];
    const items = (local[c.local].items || []).filter(isVisible);
    const slugs = new Map();
    for (const m of items) {
      let slug = slugify(m.name);
      if (used.has(slug)) slug = `${slug}-${m.code}`;
      used.add(slug);
      slugs.set(m, slug);
    }
    for (const s of c.series) if (items.some((m) => m.series === s.slug)) redirects.set(`/catalog/${c.legacy}/${s.slug}/`, `/catalog/${c.slug}/${s.slug}/`);
    // Моделі, що були в розділі раніше (бекенд): на ту саму модель у новому каталозі, інакше на розділ
    for (const old of legacy) {
      const code = old.name.match(/CH-[\w.]+/i)?.[0]?.toUpperCase();
      const same = code && items.find((m) => m.model.toUpperCase().split('/').some((x) => x === code));
      const to = same ? `/product/${slugs.get(same)}/` : `/catalog/${c.slug}/`;
      redirects.set(`/catalog/${c.legacy}/subcategory/${old.name}/`, to);
      if (![...slugs.values()].includes(old.slug)) redirects.set(`/product/${old.slug}/`, to);
    }
    continue;
  }
  const data = catalog.categories[c.slug] || {};
  const add = (m, seriesApi) => {
    // Прихований товар: сторінки немає, старе посилання веде в розділ (slug не займає, як і в catalog.ts)
    if (!isVisible(m)) {
      for (const name of names(m)) redirects.set(`/catalog/${c.legacy}/${seriesApi ?? 'subcategory'}/${name}/`, `/catalog/${c.slug}/`);
      return;
    }
    let slug = slugify(m.name);
    if (used.has(slug)) slug = `${slug}-${m.code}`;
    used.add(slug);
    const seg = seriesApi ?? 'subcategory';
    for (const name of names(m)) redirects.set(`/catalog/${c.legacy}/${seg}/${name}/`, `/product/${slug}/`);
    // Перейменований товар (oldName): стара адреса /product/<старий slug>/ веде на нову
    if (m.oldName) renamed.push([slugify(m.oldName), slug]);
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
for (const [from, to] of renamed) if (from !== to && !used.has(from)) redirects.set(`/product/${from}/`, `/product/${to}/`);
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

await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: ${base}/cart/\nDisallow: ${base}/admin/\n\nSitemap: ${site}${base}/sitemap-index.xml\n`);
await writeFile(join(dist, 'manifest.webmanifest'), JSON.stringify({
  name: 'Cooper&Hunter Львів', short_name: 'C&H Львів', lang: 'uk', start_url: `${base}/`, scope: `${base}/`,
  display: 'standalone', background_color: '#ffffff', theme_color: '#1d4f9c',
  icons: [{ src: `${base}/apple-touch-icon.png`, sizes: '180x180', type: 'image/png' }],
}, null, 1));

// llms.txt: короткий опис магазину для AI-асистентів (llmstxt.org)
const { faq } = await import('../src/data/faq.mjs');
const abs = (p) => `${site}${base}${p}`;
const lines = [
  '# Cooper&Hunter Львів (Еко-СТ)',
  '',
  '> Фірмовий магазин кондиціонерів Cooper&Hunter у Львові: продаж, монтаж і сервіс кліматичної техніки у Львівській та Тернопільській областях. Еко-СТ є офіційним дистриб\'ютором Cooper&Hunter. Ціни в гривнях, наявність на складі у Львові підтверджує менеджер.',
  '',
  '- Адреса салону: м. Львів, вул. Калнишевського, 16/1 (пн-пт 9:00-17:00)',
  '- Телефон продажу: +38 (068) 310-15-65; сервіс: (097) 310-15-65',
  `- Стандартний монтаж настінного кондиціонера 09-12: ${INSTALL_PRICE_TEXT}`,
  '- Гарантія: 2 роки, до 5 років при щорічному сервісі в нашій компанії',
  '',
  '## Каталог',
  '',
];
for (const c of categories) {
  const all = (c.local ? local[c.local].items : Object.values(catalog.categories[c.slug] || {}).flat()).filter(isVisible);
  if (!all.length) continue; // порожня категорія на сайті не показується
  const uah = (m) => uahOf(m, RATE);
  const priced = all.filter((m) => uah(m) > 0 && !/модуль/i.test(m.name));
  const from = priced.length ? `, ціни від ${Math.min(...priced.map(uah)).toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, ' ')} грн` : '';
  const ser = c.series ? ` Серії: ${c.series.map((x) => x.title).join(', ')}.` : '';
  lines.push(`- [${c.title}](${abs(`/catalog/${c.slug}/`)}): моделей у каталозі ${all.length}${from}.${ser}`);
}
lines.push('', '## Покупцям', '',
  `- [Калькулятор потужності](${abs('/calculator/')}): підбір кондиціонера за площею, висотою стелі, сонцем і кількістю людей`,
  `- [Монтаж кондиціонерів](${abs('/installation/')}): що входить у стандартний монтаж і що оплачується окремо`,
  `- [Гарантія і сервіс](${abs('/warranty/')}): сервісний центр, чистка, ремонт, розширена гарантія`,
  `- [Контакти](${abs('/contacts/')}): адреса, телефони, карта`,
  '', '## Поради і статті', '');
// Статті з src/content/articles (frontmatter title і description), найновіші першими
const { readdir } = await import('node:fs/promises');
const artDir = new URL('../src/content/articles/', import.meta.url);
const arts = [];
for (const f of (await readdir(artDir)).filter((x) => x.endsWith('.md'))) {
  const fm = (await readFile(new URL(f, artDir), 'utf8')).split('---')[1] || '';
  if (/^draft:\s*true/m.test(fm)) continue;
  const get = (k) => fm.match(new RegExp(`^${k}:\\s*['"]?(.*?)['"]?\\s*$`, 'm'))?.[1] || '';
  arts.push({ slug: f.replace(/\.md$/, ''), title: get('title'), description: get('description'), date: get('date') });
}
for (const a of arts.sort((x, y) => y.date.localeCompare(x.date))) lines.push(`- [${a.title}](${abs(`/articles/${a.slug}/`)}): ${a.description}`);
lines.push('', '## Часті питання', '');
for (const f of faq) lines.push(`### ${f.q}`, '', f.a, '');
lines.push('## Optional', '', `- [Повна карта сайту](${abs('/sitemap-index.xml')})`, `- [Каталог ${CATALOG_PDF.year}, PDF](${abs(CATALOG_PDF.href)})`, '');
await writeFile(join(dist, 'llms.txt'), lines.join('\n'));
await writeFile(join(dist, '.nojekyll'), '');

// Сторінки з noindex (порожня категорія чи серія) прибираємо з sitemap, щоб не суперечити пошуковикам
let dropped = 0;
for (const f of (await readdir(dist)).filter((x) => /^sitemap-\d+\.xml$/.test(x))) {
  const xml = await readFile(join(dist, f), 'utf8');
  const urls = [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
  const keep = [];
  for (const u of urls) {
    const loc = u.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? '';
    const rel = decodeURI(new URL(loc).pathname).slice(base.length);
    const html = await readFile(join(dist, rel, 'index.html'), 'utf8').catch(() => '');
    if (/<meta name="robots" content="noindex/.test(html)) dropped++;
    else keep.push(u);
  }
  if (keep.length !== urls.length) await writeFile(join(dist, f), xml.replace(/<url>[\s\S]*<\/url>/, keep.join('')));
}
console.log(`postbuild: ${n} redirect-сторінок, robots.txt, manifest, llms.txt, sitemap без ${dropped} noindex-сторінок`);
