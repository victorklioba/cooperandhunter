// Спільні правила для товарів з catalog.json і heat-pumps.json: сайт (src/lib/catalog.ts),
// postbuild і адмінка мають рахувати однаково.

/** Прихований в адмінці товар не потрапляє на сайт (сторінки, пошук, prices.json, sitemap). */
export const isVisible = (m) => !m?.hidden;

/**
 * Ціна в грн. Фіксована priceUah (теплові насоси, або задана в адмінці) має перевагу,
 * інакше priceUsd за курсом. 0 означає "Ціну уточнюйте".
 */
export function uahOf(m, rate) {
  const fixed = Number(m?.priceUah);
  if (fixed > 0) return Math.round(fixed);
  const usd = Number(m?.priceUsd);
  return usd > 0 ? Math.round(usd * rate) : 0;
}
