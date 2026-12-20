import raw from '../data/catalog.json';
import heatPumps from '../data/heat-pumps.json';
import { categories as CATS, slugify } from '../data/categories.mjs';
export { slugify };
import { isAccessory, SITE } from './site';
import { isVisible, uahOf } from '../data/items.mjs';

export interface Spec { label: string; value: string }
export interface Product {
  id: string;
  code: number;
  name: string;
  displayName: string;
  slug: string;
  apiCategory: string;
  apiSubcategory: string;
  categorySlug: string;
  categoryTitle: string;
  seriesSlug: string | null;
  seriesTitle: string | null;
  seriesApi: string | null;
  priceUsd: number;
  price: number;
  stock: number;
  inStock: boolean;
  weight: number | null;
  manufacturer: string;
  functions: Spec[];
  specs: Spec[];
  area: number | null;
  heatMin: number | null;
  seer: string | null;
  minPrice?: number;
  pdf: string | null;
  image: string;
  /** Локальний розділ (теплові насоси з heat-pumps.json). */
  local: boolean;
  model: string | null;
  about: AboutBlock[];
  /** Ключові параметри для картки товару: [назва, значення]. */
  cardSpecs: [string, string][];
}
export interface AboutBlock { p?: string; h?: string; li?: string[] }
export interface Series { api: string; slug: string; title: string; pdf?: string; products: Product[] }
export interface Category {
  slug: string; title: string; short: string; legacy: string; image: string; description: string;
  apiProducts: string | null; series: Series[]; products: Product[];
}

function parseLines(text: string): Spec[] {
  return text
    .split(/;\s*\n|\n|;(?=\s*[А-ЯA-ZІЇЄҐ])/)
    .map((l) => l.replace(/\t/g, ' ').replace(/;$/, '').trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(':');
      return i > 0
        ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() }
        : { label: l, value: '' };
    })
    .filter((s) => s.value !== '' || s.label.length > 0);
}

/** Площа приміщення за номіналом потужності (07, 09, 12, 18, 24...). */
function areaFor(name: string, specs: Spec[]): number | null {
  const fromSpec = specs.find((s) => /Розмір приміщення/i.test(s.label));
  if (fromSpec) {
    const n = parseFloat(fromSpec.value.replace(',', '.'));
    if (!Number.isNaN(n) && n > 0) return n;
  }
  const m = name.match(/S(\d{2})/);
  const map: Record<number, number> = { 7: 20, 9: 25, 12: 35, 18: 50, 24: 70 };
  return m ? map[parseInt(m[1], 10)] ?? null : null;
}

function heatMinFor(specs: Spec[]): number | null {
  const s = specs.find((x) => /температур.*обігрів/i.test(x.label)) ?? specs.find((x) => /Температура зовнішнього повітря/i.test(x.label));
  const m = s?.value.match(/(-\s?\d{1,2})/);
  return m ? parseInt(m[1].replace(/\s/g, ''), 10) : null;
}

function seerFor(specs: Spec[]): string | null {
  const s = specs.find((x) => /SEER/i.test(x.label));
  const m = s?.value.match(/(\d+[.,]\d+|\d+)\s*\(?\s*([AА]\+*)?/i);
  return m ? `${m[1].replace(',', '.')}${m[2] ? ' ' + m[2].replace('А', 'A').toUpperCase() : ''}` : null;
}

const PDFS = new Set([
  'Airdryers', 'Arctic', 'Arctic Plus', 'CH-D005WD8-12LD', 'CH-D90FP', 'Cassette', 'Consol', 'Daytona', 'Duct', 'Majesty',
  'Nature', 'Supreme Continental', 'Supreme', 'UNITERM', 'VIP', 'Veritas', 'Vital', 'floortoceling', 'СH-D014WD8-30LD',
]);

/** Перше число з характеристики (12 (обігрів) | 11 (охолодження) -> 12). */
function firstNum(specs: Spec[], re: RegExp): string | null {
  const v = specs.find((x) => re.test(x.label))?.value.match(/\d+(?:[.,]\d+)?/)?.[0];
  return v ? v.replace(',', '.') : null;
}

const LOCAL: Record<string, any> = { 'heat-pumps': heatPumps };
/** Дані локального розділу в тому ж вигляді, що й з бекенду: { [seriesSlug]: models[] }. */
function localData(key: string): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  for (const m of (LOCAL[key]?.items ?? []) as any[]) if (isVisible(m)) (out[m.series] ??= []).push(m);
  return out;
}

const used = new Set<string>();
const all: Product[] = [];

export const categories: Category[] = CATS.map((c: any) => {
  const data = c.local ? localData(c.local) : (raw as any).categories[c.slug] || {};
  const build = (m: any, series: any | null): Product => {
    let slug = slugify(m.name);
    if (used.has(slug)) slug = `${slug}-${m.code}`;
    used.add(slug);
    const specs = parseLines(m.description);
    const local = Boolean(c.local);
    const pdfKey = local ? null : series?.pdf ?? (c.series ? null : m.subcategory);
    const heatMin = heatMinFor(specs);
    const power = firstNum(specs, /^Номінальна потужність/i);
    const cop = firstNum(specs, /^COP/i);
    const p: Product = {
      id: m.id, code: m.code, name: m.name, slug,
      displayName: /^(CH|СН|СH|CHML)[-\s]/u.test(m.name) ? `${c.noun} Cooper&Hunter ${m.name}` : m.name.charAt(0).toUpperCase() + m.name.slice(1),
      apiCategory: m.category, apiSubcategory: m.subcategory,
      categorySlug: c.slug, categoryTitle: c.title,
      seriesSlug: series?.slug ?? null, seriesTitle: series?.title ?? null, seriesApi: series?.api ?? null,
      priceUsd: Number(m.priceUsd) || 0, price: uahOf(m, SITE.rate), stock: m.stock, inStock: m.stock > 0,
      weight: m.weight, manufacturer: m.manufacturer,
      functions: parseLines(m.functions).filter((f) => /так/i.test(f.value)),
      specs,
      area: areaFor(m.name, specs),
      heatMin,
      seer: seerFor(specs),
      pdf: pdfKey && PDFS.has(pdfKey) ? `/docs/${pdfKey}.pdf` : null,
      image: m.image ?? `/img/p/${m.code}.webp`,
      local,
      model: m.model ?? null,
      about: m.about ?? [],
      cardSpecs: local
        ? ([
            power ? ['Потужність', `${power} кВт`] : null,
            cop ? ['COP', cop] : null,
            heatMin != null ? ['Працює до', `${heatMin} °C`] : null,
          ].filter(Boolean) as [string, string][])
        : [],
    };
    all.push(p);
    return p;
  };
  const series: Series[] = (c.series || []).map(({ match, ...s }: any) => ({ ...s, api: s.api ?? '', products: (data[s.slug] || []).filter(isVisible).map((m: any) => build(m, s)) }));
  const flat: Product[] = c.series ? [] : (data._all || []).filter(isVisible).map((m: any) => build(m, null));
  const products = c.series ? series.flatMap((s) => s.products) : flat;
  return {
    slug: c.slug, title: c.title, short: c.short, legacy: c.legacy, image: c.image, description: c.description,
    apiProducts: c.products ?? null, series, products,
  };
});

export const products = all;
/** Категорії з товарами: для меню, головної і каталогу (порожня категорія не показується, її сторінка лишається). */
export const shownCategories = categories.filter((c) => c.products.length > 0);
/** Найнижча ціна основних товарів (без аксесуарів і «уточнюйте») або null. */
export function minPriceOf(list: Product[]): number | null {
  const prices = list.filter((p) => p.price > 0 && !isAccessory(p.name)).map((p) => p.price);
  return prices.length ? Math.min(...prices) : null;
}
export const fetchedAt: string = (raw as any).fetchedAt;

export function byPrice(a: Product, b: Product) {
  return productOrder(a, b);
}

/** Порядок за замовчуванням: основні товари перед аксесуарами, з ціною перед «уточнюйте», в наявності першими, далі дешевші. */
export function productOrder(a: Product, b: Product) {
  return Number(isAccessory(a.name)) - Number(isAccessory(b.name))
    || Number(a.price <= 0) - Number(b.price <= 0)
    || Number(b.inStock) - Number(a.inStock)
    || a.price - b.price;
}
