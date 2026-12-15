// Імпорт теплових насосів з каталогу cooperhunter-centre.com.ua/teplovi-nasosi
// у src/data/heat-pumps.json і фото в public/img/hp/. Запускати вручну, коли треба оновити
// моделі або ціни: `npm run import:heat-pumps`. Бекенд для цього розділу не використовується.
// Ціни беруться з того сайту як є (рішення Віктора, 2026-12-15).
// Наявні фото не перезавантажуються; FORCE_IMAGES=1 оновлює їх теж.
import { writeFile, mkdir, readFile, access } from 'node:fs/promises';
import sharp from 'sharp';
import { slugify, heatPumpSeries as SERIES } from '../src/data/categories.mjs';

const SRC = 'https://cooperhunter-centre.com.ua';
const LIST = `${SRC}/teplovi-nasosi`;
const OUT = new URL('../src/data/heat-pumps.json', import.meta.url);
const IMG_DIR = new URL('../public/img/hp/', import.meta.url);
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; cooperandhunter-lviv-import)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', laquo: '«', raquo: '»', ndash: '-', mdash: '-', hellip: '...', rsquo: '’', lsquo: '‘', ldquo: '"', rdquo: '"', deg: '°', times: '×', minus: '-' };
const decode1 = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m);
// Подвійне екранування трапляється в джерелі (Cooper&amp;amp;Hunter). Довгі тире замінюємо дефісом (стиль проєкту).
const text = (s) => decode1(decode1(s)).replace(/[‒-―−]/g, '-').replace(/ /g, ' ');
const oneLine = (s) => text(s).replace(/\s+/g, ' ').trim();

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r;
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(1500 * i);
    }
  }
}

/** Джерело кладе сирі табуляції й переноси всередину рядків JSON: екрануємо їх лише в рядках. */
function escapeControls(raw) {
  let out = '', inStr = false, esc = false;
  for (const ch of raw) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      else if (ch < ' ') { out += ch === '\t' ? '\\t' : ch === '\n' ? '\\n' : ' '; continue; }
    } else if (ch === '"') inStr = true;
    out += ch;
  }
  return out;
}

function productLd(html) {
  for (const [, raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(escapeControls(raw));
      if (d && d['@type'] === 'Product') return d;
    } catch { /* інші блоки */ }
  }
  return null;
}

/** Опис з картки: абзаци, підзаголовки (рядок з двокрапкою в кінці) і списки. */
function about(descr) {
  const parts = text(descr).split(/\t|\s{3,}/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const blocks = [];
  for (const p of parts) {
    if (/:$/.test(p) && p.length < 160) blocks.push({ h: p.replace(/:$/, ''), li: [] });
    else if (blocks.length && blocks.at(-1).li) blocks.at(-1).li.push(p);
    else blocks.push({ p });
  }
  return blocks.filter((b) => b.p || b.li.length);
}

const SKIP = /^(Бренд|Країна реєстрації бренду)$/;

async function main() {
  const list = await (await get(LIST)).text();
  const links = [...new Set([...list.matchAll(/href="(https:\/\/cooperhunter-centre\.com\.ua\/teplov(?:ii|yi|yj)-nas[^"#?]+)"/g)].map((m) => m[1]))].sort();
  if (links.length < 10) throw new Error(`Підозріло мало товарів у каталозі: ${links.length}`);
  await mkdir(IMG_DIR, { recursive: true });
  const used = new Set();
  const items = [];
  for (const link of links) {
    await sleep(500);
    const html = await (await get(link)).text();
    const ld = productLd(html);
    if (!ld) { console.warn(`[skip] без даних товару: ${link}`); continue; }
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];
    const name = oneLine((h1 ?? ld.name ?? '').replace(/<[^>]+>/g, ''));
    const model = oneLine(ld.model || '');
    const rest = name.replace(/^Тепловий насос\s+Cooper\s*&\s*Hunter\s*/i, '');
    const seriesRaw = rest.slice(0, Math.max(0, rest.search(/\bCH-/i))).trim();
    const series = SERIES.find((s) => s.match.test(seriesRaw));
    if (!series) { console.warn(`[skip] невідома серія "${seriesRaw}": ${name}`); continue; }
    const price = Math.round(Number(ld.offers?.price) || 0);
    const props = (ld.additionalProperty || []).map((p) => [oneLine(p.name), oneLine(String(p.value))]).filter(([k]) => !SKIP.test(k));
    let slug = slugify(name);
    if (used.has(slug)) slug = `${slug}-${ld.productID}`;
    used.add(slug);

    // Фото: головне з картки, 800x800 -> webp 640x640 на білому тлі
    let image = null;
    const imgUrl = String(ld.image || '').replace(/-\d+x\d+(\.\w+)$/, '-800x800$1');
    const imgFile = new URL(`${slug}.webp`, IMG_DIR).pathname;
    const have = await access(imgFile).then(() => true, () => false);
    if (have && !process.env.FORCE_IMAGES) image = `/img/hp/${slug}.webp`;
    else if (imgUrl) {
      try {
        const buf = Buffer.from(await (await get(imgUrl)).arrayBuffer());
        await sharp(buf).resize(640, 640, { fit: 'contain', background: '#ffffff' }).flatten({ background: '#ffffff' }).webp({ quality: 82 }).toFile(imgFile);
        image = `/img/hp/${slug}.webp`;
      } catch (e) { console.warn(`[img] ${name}: ${e.message}`); }
    }
    const weight = parseFloat(props.find(([k]) => /^Вага, кг/.test(k))?.[1] ?? '') || null;
    items.push({
      id: `chc-${ld.productID}`,
      code: 900000 + Number(ld.productID),
      model,
      name,
      category: 'Heat pumps',
      subcategory: series.title,
      series: series.slug,
      priceUah: price,
      priceUsd: 0,
      stock: /InStock/.test(ld.offers?.availability || '') ? 1 : 0,
      weight,
      manufacturer: 'Cooper&Hunter',
      functions: '',
      description: props.map(([k, v]) => `${k}: ${v};`).join('\n'),
      about: about(ld.description || ''),
      image,
      source: link,
    });
    console.log(`${price} ${name}`);
  }
  const order = new Map(SERIES.map((s, i) => [s.slug, i]));
  items.sort((a, b) => order.get(a.series) - order.get(b.series) || a.priceUah - b.priceUah);
  // Старі моделі розділу (з бекенду) лишаються у файлі тільки як список для redirect-сторінок
  let legacy = [];
  try { legacy = JSON.parse(await readFile(OUT, 'utf8')).legacy ?? []; } catch { /* перший імпорт */ }
  const out = { importedAt: new Date().toISOString(), source: LIST, legacy, items };
  await writeFile(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(`heat-pumps.json: ${items.length} моделей`);
}

main().catch((e) => { console.error(e); process.exit(1); });
