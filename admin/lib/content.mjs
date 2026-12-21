// Статті (src/content/articles/*.md) і акційні банери (src/data/banners.json).
// Чисті функції: розбір, перевірка і запис файлів у тому форматі, який читає сайт
// (схема статей: src/content.config.ts, банери: src/components/PromoBanners.astro).
import { parse as parseYaml } from 'yaml';
import { ValidationError } from './catalog.mjs';

export const ARTICLES_DIR = 'src/content/articles';
export const BANNERS_FILE = 'src/data/banners.json';
export const SITES = ['lviv', 'ternopil'];

const fail = (m) => { throw new ValidationError(m); };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LINK_RE = /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+)$/;
const IMAGE_RE = /^\/img\/[\w./-]+\.(webp|jpg|jpeg|png|svg)$/;

const text = (v, max, name, { required = false, min = 0 } = {}) => {
  // Усі ці поля в один рядок: перенос (Enter в анонсі чи описі) зламав би заголовок файлу статті і збірку сайту
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\s]+/g, ' ').trim();
  if (required && !s) fail(`Заповни поле «${name}»`);
  if (s && s.length < min) fail(`«${name}»: щонайменше ${min} символів (зараз ${s.length})`);
  if (s.length > max) fail(`«${name}»: до ${max} символів (зараз ${s.length})`);
  return s;
};
const date = (v, name, required = false) => {
  const s = String(v ?? '').trim();
  if (!s) { if (required) fail(`Вкажи дату «${name}»`); return ''; }
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s))) fail(`«${name}»: дата у форматі РРРР-ММ-ДД`);
  return s;
};
// Стаття стає частиною сайту: код у тексті виконувався б у кожного відвідувача
const UNSAFE_HTML = [
  /<\s*\/?\s*(script|style|object|embed|form|base|meta|link|svg|math)\b/i,
  /<[a-z][^>]*[\s/"']on[a-z]+\s*=/i,
  /(javascript|vbscript)\s*(:|&#0*58;?|&#x0*3a;?|&colon;)/i,
  /<[a-z][^>]*\ssrcdoc\s*=/i,
];

const image = (v, name) => {
  const s = String(v ?? '').trim();
  if (s && (!IMAGE_RE.test(s) || s.includes('..')) && !/^upload:[\w-]{1,40}$/.test(s)) fail(`«${name}»: невірний шлях до фото`);
  return s;
};

// ---------- статті ----------

/** Розбір файлу статті: { data, body } або помилка, якщо формат незвичний */
export function parseArticle(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(String(raw));
  if (!m) fail('Немає блоку --- на початку файлу');
  const data = parseYaml(m[1]) || {};
  const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d == null ? '' : String(d));
  return {
    data: {
      title: String(data.title ?? ''),
      description: String(data.description ?? ''),
      excerpt: String(data.excerpt ?? ''),
      date: iso(data.date),
      updated: iso(data.updated),
      image: String(data.image ?? ''),
      imageAlt: String(data.imageAlt ?? ''),
      category: String(data.category ?? ''),
      series: Array.isArray(data.series) ? data.series.map(String) : [],
      draft: data.draft === true,
    },
    body: m[2].replace(/^\s*\n/, '').replace(/\s+$/, ''),
  };
}

/** Перевірка статті з форми; categories: src/data/categories.mjs */
export function cleanArticle(input, categories) {
  const slug = String(input.slug ?? '').trim();
  if (!SLUG_RE.test(slug) || slug.length > 80) fail('Адреса статті: латиниця, цифри і дефіси, до 80 символів (наприклад, yak-vybraty-kondytsioner)');
  const d = input.data || {};
  const out = {
    title: text(d.title, 90, 'Заголовок', { required: true }),
    description: text(d.description, 170, 'Опис для Google', { required: true, min: 70 }),
    excerpt: text(d.excerpt, 300, 'Анонс', { required: true }),
    date: date(d.date, 'Дата', true),
    updated: date(d.updated, 'Оновлено'),
    image: image(d.image, 'Фото'),
    imageAlt: text(d.imageAlt, 150, 'Опис фото'),
    category: String(d.category ?? '').trim(),
    series: Array.isArray(d.series) ? [...new Set(d.series.map((s) => String(s).trim()).filter(Boolean))] : [],
    draft: d.draft === true,
  };
  if (out.category) {
    const c = categories.find((x) => x.slug === out.category) ?? fail(`Немає розділу ${out.category}`);
    for (const s of out.series) if (!(c.series || []).some((x) => x.slug === s)) fail(`Немає серії ${s} у розділі «${c.title}»`);
  } else out.series = [];
  const body = String(input.body ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
  if (!body.trim()) fail('Напиши текст статті');
  if (body.length > 100_000) fail('Текст завеликий (до 100 000 символів)');
  if (UNSAFE_HTML.some((re) => re.test(body))) fail('У тексті статті є код (script, форма або обробник події). Використовуй звичайний Markdown.');
  // Межа файлу --- у тексті зламала б розбір
  if (/^---\s*$/m.test(body)) fail('Рядок «---» у тексті не можна: це межа заголовка файлу. Для лінії використовуй «***».');
  return { slug, data: out, body };
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Файл статті в тому ж форматі, що й написані вручну */
export function serializeArticle({ data, body }) {
  const lines = [
    `title: ${q(data.title)}`,
    `description: ${q(data.description)}`,
    `excerpt: ${q(data.excerpt)}`,
    `date: ${data.date}`,
  ];
  if (data.updated) lines.push(`updated: ${data.updated}`);
  if (data.image) lines.push(`image: ${data.image}`);
  if (data.imageAlt) lines.push(`imageAlt: ${q(data.imageAlt)}`);
  if (data.category) lines.push(`category: ${data.category}`);
  if (data.series?.length) lines.push(`series: [${data.series.join(', ')}]`);
  if (data.draft) lines.push('draft: true');
  return `---\n${lines.join('\n')}\n---\n\n${body.replace(/\s+$/, '')}\n`;
}

export const articlePath = (slug) => `${ARTICLES_DIR}/${slug}.md`;

// ---------- банери ----------

export const EMPTY_BANNERS = { items: [] };
const COLORS = ['blue', 'red', 'dark'];
const MAX_BANNERS = 8;

/** Перевірка списку банерів з форми */
export function cleanBanners(items) {
  if (!Array.isArray(items)) fail('Невірний список банерів');
  if (items.length > MAX_BANNERS) fail(`Не більше ${MAX_BANNERS} банерів`);
  const ids = new Set();
  return items.map((b, i) => {
    const n = `Банер ${i + 1}`;
    let id = String(b.id ?? '').trim();
    if (!/^[a-z0-9-]{1,40}$/.test(id) || ids.has(id)) id = `b${Date.now().toString(36)}${i}`;
    ids.add(id);
    const link = String(b.link ?? '').trim();
    if (link && !LINK_RE.test(link)) fail(`${n}: посилання має починатися з / (сторінка сайту) або https://`);
    const sites = Array.isArray(b.sites) ? SITES.filter((s) => b.sites.includes(s)) : SITES;
    if (!sites.length) fail(`${n}: обери хоча б один сайт`);
    const from = date(b.from, `${n}: показувати з`);
    const to = date(b.to, `${n}: показувати до`);
    if (from && to && from > to) fail(`${n}: дата «до» раніше за дату «з»`);
    const out = {
      id,
      enabled: b.enabled !== false,
      title: text(b.title, 80, `${n}: заголовок`, { required: true }),
      text: text(b.text, 220, `${n}: текст`),
      link,
      linkText: text(b.linkText, 30, `${n}: текст кнопки`),
      image: image(b.image, `${n}: фото`),
      color: COLORS.includes(b.color) ? b.color : 'blue',
      sites,
    };
    if (from) out.from = from;
    if (to) out.to = to;
    if (out.link && !out.linkText) out.linkText = 'Детальніше';
    return out;
  });
}

export const bannersJson = (items) => `${JSON.stringify({ items }, null, 1)}\n`;

// ---------- послуги ----------
// src/data/services.json: що входить у стандартний монтаж, додаткові роботи, роботи сервісу (src/data/services.mjs)

export const SERVICES_FILE = 'src/data/services.json';
const MAX_ROWS = 40;

const priced = (list, label) => {
  if (!Array.isArray(list)) fail(`${label}: невірний список`);
  if (list.length > MAX_ROWS) fail(`${label}: не більше ${MAX_ROWS} рядків`);
  return list.map((s, i) => {
    const n = `${label}, рядок ${i + 1}`;
    const raw = typeof s.price === 'string' ? s.price.replace(/\s/g, '').replace(',', '.') : s.price;
    const price = raw === '' || raw == null ? 0 : Number(raw);
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) fail(`${n}: невірна ціна`);
    return { title: text(s.title, 120, `${n}: назва`, { required: true }), price: Math.round(price), unit: text(s.unit, 30, `${n}: одиниця`) };
  });
};

/** Перевірка послуг з форми */
export function cleanServices(input) {
  const d = input || {};
  const inc = d.install?.includes;
  if (!Array.isArray(inc)) fail('Невірний список «Що входить у монтаж»');
  if (inc.length > MAX_ROWS) fail(`«Що входить у монтаж»: не більше ${MAX_ROWS} рядків`);
  const includes = inc.map((s, i) => text(s, 80, `Що входить у монтаж, рядок ${i + 1}`)).filter(Boolean);
  if (!includes.length) fail('Додай хоча б один пункт «Що входить у монтаж»');
  const service = priced(d.service ?? [], 'Роботи сервісу');
  if (!service.length) fail('Додай хоча б одну роботу сервісу');
  return { install: { includes, extras: priced(d.install?.extras ?? [], 'Додаткові роботи') }, service };
}

export const servicesJson = (d) => `${JSON.stringify(d, null, 1)}\n`;
