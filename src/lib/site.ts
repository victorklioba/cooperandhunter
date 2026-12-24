import { MAIL, RATE, GA_ID } from '../data/config.mjs';

export const SITE = {
  name: 'Cooper&Hunter Львів',
  brand: 'Cooper&Hunter',
  company: 'Еко-СТ',
  tagline: 'Фірмовий магазин кондиціонерів Cooper&Hunter у Львові',
  address: 'м. Львів, вул. Калнишевського, 16/1',
  geo: { lat: 49.8503333, lng: 23.9671195 },
  mapEmbed:
    'https://www.google.com/maps/embed?pb=!1m13!1m8!1m3!1d2572.580822175923!2d23.9671195!3d49.8503333!3m2!1i1024!2i768!4f13.1!3m2!1m1!2zNDnCsDUxJzAxLjIiTiAyM8KwNTgnMTAuOSJF!5e0!3m2!1suk!2sua!4v1737386647981!5m2!1suk!2sua',
  mapLink: 'https://www.google.com/maps/search/?api=1&query=49.8503333,23.9671195',
  phones: [
    { label: '+38 (068) 310-15-65', tel: '+380683101565', note: 'Продаж і консультації' },
    { label: '+38 (032) 245-58-83', tel: '+380322455883', note: 'Офіс' },
    { label: '+38 (032) 232-42-61', tel: '+380322324261', note: 'Офіс' },
  ],
  service: [
    { label: '(097) 310-15-65', tel: '+380973101565', note: 'Замовлення сервісу: чистка, дренаж, заправка фреоном' },
    { label: '(096) 310-15-65', tel: '+380963101565', note: 'Гарантія, ремонт і запчастини' },
  ],
  hours: 'пн-пт 9:00-17:00, сб-нд вихідний',
  facebook: 'https://www.facebook.com/ecost.lv',
  globalNews: 'https://cooperandhunter.com/en/news/',
  mail: MAIL,
  rate: RATE,
  gaId: GA_ID,
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Шлях з урахуванням base (BASE_PATH, зазвичай /). */
export function url(path = '/'): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${BASE}${p}`;
}

export function priceUah(usd: number): number {
  return Math.round(usd * SITE.rate);
}

export function formatUah(n: number): string {
  return new Intl.NumberFormat('uk-UA').format(n) + ' грн';
}

/** JSON для <script type="application/ld+json">: "<" екранується, щоб дані з API не могли закрити тег. */
export function jsonLdSafe(o: unknown): string {
  return JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Ціна для показу: товари без ціни в API (0) показуються як «Ціну уточнюйте». */
export const NO_PRICE = 'Ціну уточнюйте';
export function priceLabel(n: number): string {
  return n > 0 ? formatUah(n) : NO_PRICE;
}

/** Напис про наявність: останні 1-2 штуки показуємо числом, щоб покупець не відкладав і не дивувався відмові. */
export function stockLabel(stock: number, where = ''): string {
  if (stock <= 0) return 'Під замовлення';
  return stock <= 2 ? `✓ Залишилось ${stock} шт.` : `✓ В наявності${where}`;
}

/** Аксесуари (модулі, комплекти) показуються після основних товарів. */
export function isAccessory(name: string): boolean {
  return /модуль|kit\b/i.test(name);
}

/** "1 модель", "3 моделі", "5 моделей" (з числом). */
export function modelsLabel(n: number): string {
  const d = n % 10, h = n % 100;
  const w = d === 1 && h !== 11 ? 'модель' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'моделі' : 'моделей';
  return `${n} ${w}`;
}
