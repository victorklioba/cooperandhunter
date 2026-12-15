// Оновлює ціну і наявність з бекенду після завантаження сторінки,
// щоб статичний сайт показував актуальні дані між перезбірками.
import { fmt, priceUah } from './cart';

const NO_PRICE = 'Ціну уточнюйте';

export interface ApiModel { ItemCode: number; Price: number; Available_in_stock: number }

async function post(endpoint: string, body: object): Promise<any> {
  const res = await fetch(`${window.CH.api}/${endpoint}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function apply(models: ApiModel[]) {
  const map = new Map(models.map((m) => [Number(m.ItemCode), m]));
  document.querySelectorAll<HTMLElement>('[data-live-code]').forEach((el) => {
    const m = map.get(Number(el.dataset.liveCode));
    if (!m) return;
    const inStock = Number(m.Available_in_stock) > 0;
    el.querySelectorAll<HTMLElement>('[data-live-price]').forEach((p) => (p.textContent = Number(m.Price) > 0 ? fmt(priceUah(Number(m.Price))) : NO_PRICE));
    el.querySelectorAll<HTMLElement>('[data-live-stock]').forEach((s) => {
      s.textContent = inStock ? 'В наявності' : 'Під замовлення';
      s.dataset.state = inStock ? 'in' : 'out';
    });
    el.querySelectorAll<HTMLElement>('[data-add-to-cart]').forEach((b) => {
      if (Number(m.Price) > 0) b.dataset.price = String(m.Price);
      else b.hidden = true;
    });
  });
}

// Кеш на 5 хвилин у sessionStorage: перехід між сторінками не смикає бекенд повторно.
const TTL = 5 * 60 * 1000;
async function cached(key: string, load: () => Promise<ApiModel[]>): Promise<ApiModel[]> {
  const k = `ch-live:${key}`;
  try {
    const hit = JSON.parse(sessionStorage.getItem(k) || 'null');
    if (hit && Date.now() - hit.t < TTL) return hit.d;
  } catch { /* зіпсований або недоступний кеш */ }
  const d = (await load()).map((m) => ({ ItemCode: m.ItemCode, Price: m.Price, Available_in_stock: m.Available_in_stock }));
  try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch { /* приватний режим */ }
  return d;
}

/** Актуальні ціни й наявність для серій (getModels) і категорій без серій (getProducts). */
export async function fetchLive(series: Iterable<string>, cats: Iterable<string>): Promise<ApiModel[]> {
  const jobs = [
    ...[...new Set(series)].map((s) => cached(`s:${s}`, () => post('getModels', { subcategory: s }).then((r) => r.data || []))),
    ...[...new Set(cats)].map((c) => cached(`c:${c}`, () => post('getProducts', { name: c }).then((r) => (r.data || []).flatMap((p: any) => p.models || [])))),
  ];
  const results = await Promise.allSettled(jobs);
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export async function initLive() {
  const series = new Set<string>();
  const cats = new Set<string>();
  document.querySelectorAll<HTMLElement>('[data-live-code]').forEach((el) => {
    if (el.dataset.liveSeries) series.add(el.dataset.liveSeries);
    else if (el.dataset.liveCategory) cats.add(el.dataset.liveCategory);
  });
  apply(await fetchLive(series, cats));
}
