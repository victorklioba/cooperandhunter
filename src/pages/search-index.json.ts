import { products } from '../lib/catalog';

export function GET() {
  const data = products.map((p) => ({
    n: p.name, s: p.slug, c: p.code, p: p.price, i: p.image, t: p.seriesTitle ?? p.categoryTitle, k: p.inStock ? 1 : 0,
  }));
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
}
