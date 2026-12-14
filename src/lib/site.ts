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
  api: 'https://api.cooperandhunter.lviv.ua/api/v1',
  // Ціни в API зберігаються в USD, як і на попередньому сайті.
  rate: 46,
  gaId: 'G-PV1BBVV1MN',
  gtmId: 'GTM-NH9G9Q5K',
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Шлях з урахуванням base (GitHub Pages під /cooperandhunter/). */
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
