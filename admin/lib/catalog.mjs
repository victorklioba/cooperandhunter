// Робота з даними каталогу сайту: src/data/catalog.json (кондиціонери, ціна в USD),
// src/data/heat-pumps.json (теплові насоси, ціна в грн) і src/data/settings.json (курс, монтаж).
// Чисті функції без мережі й диска: їх перевіряють тести і викликає store.mjs.
import { isVisible, uahOf } from '../../src/data/items.mjs';
import { slugify } from '../../src/data/categories.mjs';

export const FILES = {
  catalog: 'src/data/catalog.json',
  heatPumps: 'src/data/heat-pumps.json',
  settings: 'src/data/settings.json',
};

const MAX_PRICE = 10_000_000;
const MAX_STOCK = 1_000_000;
const MAX_TEXT = 20_000;
const MAX_NAME = 200;
const MAX_SLUG = 200;
const MAX_NAME_BYTES = 240;

export class ValidationError extends Error {
  constructor(message) { super(message); this.name = 'ValidationError'; }
}
const fail = (m) => { throw new ValidationError(m); };

/** Розділи і серії для адмінки (з src/data/categories.mjs). */
export function categoryTree(categories) {
  return categories.map((c) => ({
    slug: c.slug,
    title: c.title,
    local: c.local || null,
    // У локальному розділі (теплові насоси) ціна тільки в грн
    currency: c.local ? 'uah' : 'usd',
    series: (c.series || []).map((s) => ({ slug: s.slug, title: s.title })),
  }));
}

/** Де лежить список товарів серії/розділу у файлах. Повертає масив (за потреби створює). */
function bucket(data, categories, catSlug, seriesSlug, create = false) {
  const c = categories.find((x) => x.slug === catSlug) ?? fail(`Немає розділу ${catSlug}`);
  if (c.series?.length && !c.series.some((s) => s.slug === seriesSlug)) fail(`Немає серії ${seriesSlug} у розділі «${c.title}»`);
  if (c.local) return { cat: c, list: data.heatPumps.items, local: true };
  const key = c.series?.length ? seriesSlug : '_all';
  const cats = (data.catalog.categories ??= {});
  const byCat = (cats[c.slug] ??= {});
  if (!byCat[key] && create) byCat[key] = [];
  return { cat: c, list: byCat[key] || [], key, local: false };
}

/** Усі товари з обох файлів одним списком (у порядку розділів сайту). */
export function listProducts(data, categories) {
  const rate = Number(data.settings.rate) || 0;
  const out = [];
  for (const c of categories) {
    const push = (m, seriesSlug) => out.push({
      code: m.code,
      name: m.name,
      model: m.model ?? null,
      category: c.slug,
      series: seriesSlug,
      local: Boolean(c.local),
      priceUsd: Number(m.priceUsd) || 0,
      priceUah: Number(m.priceUah) || 0,
      uah: uahOf(m, rate),
      stock: Number(m.stock) || 0,
      hidden: !isVisible(m),
      image: m.image ?? `/img/p/${m.code}.webp`,
      description: m.description || '',
      functions: m.functions || '',
    });
    if (c.local) {
      for (const m of data.heatPumps.items || []) push(m, m.series);
    } else if (c.series?.length) {
      for (const s of c.series) for (const m of data.catalog.categories?.[c.slug]?.[s.slug] || []) push(m, s.slug);
    } else {
      for (const m of data.catalog.categories?.[c.slug]?._all || []) push(m, null);
    }
  }
  return out;
}

function findByCode(data, categories, code) {
  for (const c of categories) {
    if (c.local) {
      const list = data.heatPumps.items || [];
      const i = list.findIndex((m) => m.code === code);
      if (i >= 0) return { list, i, item: list[i], cat: c, series: list[i].series };
      continue;
    }
    for (const [key, list] of Object.entries(data.catalog.categories?.[c.slug] || {})) {
      const i = list.findIndex((m) => m.code === code);
      if (i >= 0) return { list, i, item: list[i], cat: c, series: key === '_all' ? null : key };
    }
  }
  return null;
}

/** Наступний вільний код для нового товару (окремий діапазон, щоб не перетинатися з кодами 1С/бекенду). */
export function nextCode(data, categories, taken = new Set()) {
  const codes = new Set([...listProducts(data, categories).map((p) => p.code), ...taken]);
  let code = 700001;
  for (const c of codes) if (c >= 700001 && c < 800000 && c >= code) code = c + 1;
  while (codes.has(code)) code++;
  return code;
}

// ---------- перевірка введених значень ----------
const num = (v, label, { int = false, max = MAX_PRICE } = {}) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.').replace(/\s/g, '')) : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) fail(`${label}: невірне значення`);
  if (int && !Number.isInteger(n)) fail(`${label}: має бути ціле число`);
  return int ? n : Math.round(n * 100) / 100;
};
const text = (v, label, max = MAX_TEXT) => {
  if (typeof v !== 'string') fail(`${label}: має бути текст`);
  // Керівні символи прибираємо, переноси рядків лишаємо
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
  if (s.length > max) fail(`${label}: задовгий текст`);
  return s;
};
const name = (v) => {
  const s = text(v, 'Назва', MAX_NAME).replace(/\s+/g, ' ').trim();
  if (!s) fail('Назва не може бути порожньою');
  // Назва стає адресою сторінки і назвою папки при збірці (до 255 байт)
  const slug = slugify(s);
  if (!slug) fail('У назві мають бути літери або цифри');
  if (slug.length > MAX_SLUG || Buffer.byteLength(s) > MAX_NAME_BYTES) fail('Назва задовга: скороти її');
  return s;
};
const imagePath = (v) => {
  if (typeof v !== 'string' || !/^\/img\/[\w./-]+\.(webp|jpe?g|png|svg)$/i.test(v) || v.includes('..')) fail('Фото: невірний шлях');
  return v;
};

/** Поля товару, які можна змінювати з адмінки, після перевірки. */
export function cleanFields(set, { local }) {
  const out = {};
  if (set == null || typeof set !== 'object') fail('Немає даних товару');
  if ('name' in set) out.name = name(set.name);
  if ('model' in set) out.model = text(set.model ?? '', 'Модель', MAX_NAME).trim();
  if ('priceUsd' in set) {
    if (local) fail('У теплових насосів ціна тільки в грн');
    out.priceUsd = num(set.priceUsd, 'Ціна, $');
  }
  // priceUah: 0 або null прибирає фіксовану ціну (кондиціонери знову за курсом)
  if ('priceUah' in set) out.priceUah = set.priceUah === null || set.priceUah === '' ? 0 : Math.round(num(set.priceUah, 'Ціна, грн'));
  if ('stock' in set) out.stock = num(set.stock, 'Залишок', { int: true, max: MAX_STOCK });
  if ('hidden' in set) out.hidden = Boolean(set.hidden);
  if ('description' in set) out.description = text(set.description, 'Характеристики');
  if ('functions' in set) out.functions = text(set.functions, 'Функції');
  if ('image' in set) out.image = set.image;
  if ('category' in set) out.category = text(set.category, 'Розділ', 100);
  if ('series' in set) out.series = set.series == null ? null : text(set.series, 'Серія', 100);
  return out;
}

/** Записує поля в об'єкт товару у форматі файлу. */
function assign(item, f, { local }) {
  // Перша назва лишається в oldName: за нею працюють старі адреси товару (scripts/postbuild.mjs)
  if ('name' in f && item.name && f.name !== item.name && !local && !item.oldName) item.oldName = item.name;
  for (const k of ['name', 'priceUsd', 'stock', 'description', 'functions']) if (k in f) item[k] = f[k];
  if ('model' in f && local) item.model = f.model || item.name;
  if ('priceUah' in f) {
    if (f.priceUah > 0 || local) item.priceUah = f.priceUah;
    else delete item.priceUah;
  }
  if ('hidden' in f) {
    if (f.hidden) item.hidden = true;
    else delete item.hidden;
  }
  if ('image' in f) item.image = imagePath(f.image);
}

function newItem(f, b, code, data) {
  const { cat, local } = b;
  if (local) {
    const s = cat.series.find((x) => x.slug === f.series);
    return {
      id: `admin-${code}`, code, model: f.model || f.name, name: f.name,
      category: 'Heat pumps', subcategory: s?.title ?? '', series: f.series,
      priceUah: 0, priceUsd: 0, stock: 0, weight: null, manufacturer: 'Cooper&Hunter',
      functions: '', description: '', about: [], image: '/img/site/no-photo.webp', source: '',
    };
  }
  // Назви категорії/серії як у даних бекенду: беремо із сусіднього товару, інакше з categories.mjs
  const sibling = b.list[0] || Object.values(data.catalog.categories?.[cat.slug] || {}).flat()[0];
  const s = cat.series?.find((x) => x.slug === f.series);
  return {
    id: `admin-${code}`, code, name: f.name,
    category: sibling?.category ?? cat.products ?? cat.title,
    subcategory: s ? s.api ?? s.title : sibling?.subcategory ?? cat.products ?? '',
    priceUsd: 0, stock: 0, weight: null, manufacturer: 'Cooper&Hunter',
    functions: '', description: '', image: '/img/site/no-photo.webp',
  };
}

/**
 * Застосовує зміни з адмінки до даних (data змінюється на місці).
 * changes: { settings?: { rate, installPrice }, update?: [{ code, set }], add?: [{ code, set }], remove?: [code] }
 * images: { [id]: '/img/...' } шляхи завантажених фото для значень image: "upload:<id>".
 * Повертає список людських описів змін для повідомлення коміту.
 */
export function applyChanges(data, categories, changes, images = {}) {
  const log = [];
  const resolveImage = (f) => {
    if (typeof f.image === 'string' && f.image.startsWith('upload:')) {
      f.image = images[f.image.slice(7)] ?? fail('Фото не завантажилось, спробуй ще раз');
    }
  };

  if (changes.settings) {
    const s = changes.settings;
    if ('rate' in s) {
      const rate = num(s.rate, 'Курс');
      if (rate < 1 || rate > 1000) fail('Курс: невірне значення');
      if (rate !== data.settings.rate) log.push(`курс ${data.settings.rate} → ${rate}`);
      data.settings.rate = rate;
    }
    if ('installPrice' in s) {
      const p = Math.round(num(s.installPrice, 'Ціна монтажу'));
      if (p !== data.settings.installPrice) log.push(`монтаж ${data.settings.installPrice} → ${p} грн`);
      data.settings.installPrice = p;
    }
  }

  for (const code of changes.remove || []) {
    const found = findByCode(data, categories, Number(code));
    if (!found) continue; // вже видалено (повторне збереження)
    found.list.splice(found.i, 1);
    log.push(`видалено ${found.item.name}`);
  }

  for (const { code, set } of changes.update || []) {
    const found = findByCode(data, categories, Number(code)) ?? fail(`Товар ${code} не знайдено: можливо, його вже видалили`);
    const f = cleanFields(set, { local: Boolean(found.cat.local) });
    resolveImage(f);
    // Перенесення в інший розділ/серію
    const toCat = f.category ?? found.cat.slug;
    const toSeries = 'series' in f ? f.series : found.series;
    if (toCat !== found.cat.slug || toSeries !== found.series) {
      const b = bucket(data, categories, toCat, toSeries, true);
      if (Boolean(b.local) !== Boolean(found.cat.local)) fail('Теплові насоси і кондиціонери не можна переносити між собою');
      found.list.splice(found.i, 1);
      if (b.local) found.item.series = toSeries;
      b.list.push(found.item);
    }
    const before = { price: found.item.priceUsd, uah: found.item.priceUah, stock: found.item.stock };
    assign(found.item, f, { local: Boolean(found.cat.local) });
    const parts = [];
    if (before.price !== found.item.priceUsd) parts.push(`$${before.price} → $${found.item.priceUsd}`);
    if ((before.uah || 0) !== (found.item.priceUah || 0)) parts.push(`${before.uah || 'за курсом'} → ${found.item.priceUah || 'за курсом'} грн`);
    if (before.stock !== found.item.stock) parts.push(`залишок ${before.stock} → ${found.item.stock}`);
    if ('hidden' in f) parts.push(f.hidden ? 'приховано' : 'показано');
    log.push(`${found.item.name}${parts.length ? `: ${parts.join(', ')}` : ': змінено'}`);
  }

  for (const { code, set } of changes.add || []) {
    const c = Number(code);
    if (!Number.isInteger(c) || c <= 0) fail('Новий товар без коду');
    const f = cleanFields(set, { local: categories.find((x) => x.slug === set?.category)?.local });
    resolveImage(f);
    if (!f.name) fail('Новий товар без назви');
    const b = bucket(data, categories, f.category ?? fail('Новий товар без розділу'), f.series ?? null, true);
    const existing = findByCode(data, categories, c);
    if (existing) {
      // Повторне збереження того самого товару (наприклад, після помилки на другому сайті)
      if (existing.item.name !== f.name) fail(`Код ${c} уже зайнятий товаром ${existing.item.name}`);
      assign(existing.item, f, { local: Boolean(b.local) });
      continue;
    }
    const item = newItem(f, b, c, data);
    assign(item, f, { local: Boolean(b.local) });
    b.list.push(item);
    log.push(`додано ${item.name}`);
  }
  return log;
}

/** JSON у тому ж форматі, що й файли в репозиторії (відступ 1 пробіл, перенос у кінці). */
export const toJson = (o) => `${JSON.stringify(o, null, 1)}\n`;
