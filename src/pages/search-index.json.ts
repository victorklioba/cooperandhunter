import { products, type Spec } from '../lib/catalog';

/** Найтихіший режим внутрішнього блоку, дБ (для запитів «тихий», «для спальні»). */
function noiseMin(specs: Spec[]): number | null {
  const v = specs.find((x) => /Мінімальний шум|шуму внутрішнього/i.test(x.label))?.value.match(/\d+/)?.[0];
  return v ? Number(v) : null;
}

export function GET() {
  const data = products.map((p) => ({
    n: p.name, s: p.slug, c: p.code, p: p.price, i: p.image, t: p.seriesTitle ?? p.categoryTitle, k: p.inStock ? 1 : 0,
    g: p.categoryTitle, gs: p.categorySlug, a: p.area, h: p.heatMin, d: noiseMin(p.specs),
  }));
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
}
