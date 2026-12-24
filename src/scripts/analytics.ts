// Події Google Analytics 4. Без GA_ID (src/data/config.mjs) виклики нічого не роблять.
// Імені, телефону та email в аналітику не передаємо.
import { itemPrice, type CartItem } from './cart';

declare global { interface Window { gtag?: (...args: unknown[]) => void } }

export function track(event: string, params: Record<string, unknown> = {}) {
  window.gtag?.('event', event, params);
}

export function itemsParams(items: CartItem[]) {
  return {
    currency: 'UAH',
    value: items.reduce((s, i) => s + itemPrice(i) * i.qty, 0),
    items: items.map((i) => ({ item_id: i.code > 0 ? String(i.code) : 'install', item_name: i.name, price: itemPrice(i), quantity: i.qty })),
  };
}

export function initAnalytics() {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="tel:"]');
    if (a) track('phone_click', { phone_number: a.getAttribute('href')!.slice(4), page_path: location.pathname });
  });
}
