// Товарний фід для Google Merchant Center (безкоштовні товарні оголошення і Google Shopping).
// Адреса фіда: /merchant.xml. У фід потрапляють товари з ціною; доставку і податки задають у самому Merchant Center.
import type { APIContext } from 'astro';
import { products } from '../lib/catalog';
import { SITE, url, isAccessory } from '../lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }: APIContext) {
  const abs = (p: string) => new URL(url(p), site).href;
  const items = products.filter((p) => p.price > 0 && !isAccessory(p.name));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(SITE.name)}</title>
<link>${esc(abs('/'))}</link>
<description>${esc(SITE.tagline)}</description>
${items.map((p) => {
    const facts = [
      p.area ? `Для приміщення до ${p.area} м²` : '',
      p.heatMin != null ? `обігрів при морозі до ${p.heatMin} °C` : '',
      p.seer ? `SEER ${p.seer}` : '',
      ...p.cardSpecs.map(([k, v]) => `${k.toLowerCase()} ${v}`),
    ].filter(Boolean).join(', ');
    const description = `${p.displayName}.${facts ? ` ${facts.charAt(0).toUpperCase()}${facts.slice(1)}.` : ''} Офіційна гарантія, монтаж і сервіс.`;
    return `<item>
<g:id>${p.code}</g:id>
<g:title>${esc(p.displayName.slice(0, 150))}</g:title>
<g:description>${esc(description)}</g:description>
<g:link>${esc(abs(`/product/${p.slug}/`))}</g:link>
<g:image_link>${esc(abs(p.image))}</g:image_link>
<g:availability>${p.inStock ? 'in_stock' : 'out_of_stock'}</g:availability>
<g:price>${p.price}.00 UAH</g:price>
<g:brand>Cooper&amp;Hunter</g:brand>
<g:mpn>${esc(p.model ?? p.name)}</g:mpn>
<g:condition>new</g:condition>
<g:product_type>${esc([p.categoryTitle, p.seriesTitle].filter(Boolean).join(' > '))}</g:product_type>
</item>`;
  }).join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
