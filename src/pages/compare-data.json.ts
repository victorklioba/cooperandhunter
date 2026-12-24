// Дані для сторінки порівняння (/compare/): характеристики всіх товарів за кодом.
import { products } from '../lib/catalog';

export function GET() {
  const data: Record<string, unknown> = {};
  for (const p of products) {
    data[String(p.code)] = {
      n: p.name, s: p.slug, i: p.image, p: p.price, u: p.priceUsd, k: p.inStock ? 1 : 0,
      t: p.seriesTitle ? `Серія ${p.seriesTitle}` : p.categoryTitle,
      specs: [
        ...p.specs.filter((x) => x.value).map((x) => [x.label, x.value]),
        ...(p.functions.length ? [['Функції', p.functions.map((f) => f.label).join(', ')]] : []),
      ],
    };
  }
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
}
