// Завантажує актуальний каталог з бекенду і зберігає знімок у src/data/catalog.json.
// Якщо API недоступне, лишає попередній знімок, щоб збірка не падала.
import { writeFile, readFile } from 'node:fs/promises';
import { categories } from '../src/data/categories.mjs';

const API = process.env.CH_API || 'https://api.cooperandhunter.lviv.ua/api/v1';
const OUT = new URL('../src/data/catalog.json', import.meta.url);

async function post(endpoint, body) {
  const res = await fetch(`${API}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`${endpoint} ${res.status}`);
  const json = await res.json();
  if (!json.success) throw new Error(`${endpoint}: ${json.message}`);
  return json.data;
}

function clean(m) {
  return {
    id: m._id,
    code: m.ItemCode,
    name: String(m.name).trim(),
    category: m.category,
    subcategory: m.subcategory,
    priceUsd: Number(m.Price) || 0,
    stock: Number(m.Available_in_stock) || 0,
    weight: m.Product_Weight ?? null,
    manufacturer: m.Manufacturer || 'Cooper&Hunter',
    functions: m.main_functions || '',
    description: m.description || '',
  };
}

async function main() {
  const out = { fetchedAt: new Date().toISOString(), source: API, categories: {} };
  let total = 0;
  for (const cat of categories) {
    if (cat.series) {
      out.categories[cat.slug] = {};
      for (const s of cat.series) {
        const data = await post('getModels', { subcategory: s.api });
        out.categories[cat.slug][s.slug] = (data || []).map(clean);
        total += out.categories[cat.slug][s.slug].length;
      }
    } else {
      const data = await post('getProducts', { name: cat.products });
      const models = (data || []).flatMap((p) => p.models || []).map(clean);
      out.categories[cat.slug] = { _all: models };
      total += models.length;
    }
  }
  if (total < 10) throw new Error(`Підозріло мало товарів: ${total}`);
  await writeFile(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(`catalog.json: ${total} моделей`);
}

main().catch(async (e) => {
  console.warn(`[fetch-catalog] API недоступне (${e.message}), використовую збережений знімок.`);
  try { await readFile(OUT); } catch { console.error('Знімка немає, збірка неможлива.'); process.exit(1); }
});
