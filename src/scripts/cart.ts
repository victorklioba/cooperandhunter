import { toast } from './menu';

export interface CartItem { code: number; name: string; priceUsd: number; image: string; url: string; qty: number; uah?: number }
const KEY = 'ch-cart-v2';

declare global { interface Window { CH: { base: string; api: string; rate: number } } }

export const priceUah = (usd: number) => Math.round(usd * window.CH.rate);
/** Ціна позиції в грн: фіксована (послуги) або з USD за курсом. */
export const itemPrice = (i: Pick<CartItem, 'priceUsd' | 'uah'>) => i.uah ?? priceUah(i.priceUsd);
export const fmt = (n: number) => new Intl.NumberFormat('uk-UA').format(n) + ' грн';

export function getCart(): CartItem[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
export function saveCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  updateBadges();
  document.dispatchEvent(new CustomEvent('cart:change'));
}
export function addToCart(item: Omit<CartItem, 'qty'>, qty = 1) {
  const items = getCart();
  const found = items.find((i) => i.code === item.code);
  if (found) { found.qty += qty; found.priceUsd = item.priceUsd; } else items.push({ ...item, qty });
  saveCart(items);
}
export function updateBadges() {
  const count = getCart().reduce((s, i) => s + i.qty, 0);
  document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((el) => {
    el.textContent = String(count);
    el.classList.toggle('hidden', count === 0);
  });
}

export function initCart() {
  updateBadges();
  window.addEventListener('storage', (e) => { if (e.key === KEY) updateBadges(); });
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-add-to-cart]');
    if (!btn) return;
    e.preventDefault();
    const d = btn.dataset;
    addToCart({ code: Number(d.code), name: d.name!, priceUsd: Number(d.price), image: d.image!, url: d.url! });
    if (d.withInstall) {
      addToCart({ code: 0, name: 'Стандартний монтаж кондиціонера (09, 12)', priceUsd: 0, uah: Number(d.withInstall), image: '/img/site/install.webp', url: '/installation/' });
    }
    toast(d.withInstall ? `Додано в кошик разом з монтажем: ${d.name}` : `Додано в кошик: ${d.name}`);
    const label = btn.querySelector('[data-label]');
    if (label) {
      const prev = label.textContent;
      label.textContent = 'У кошику';
      setTimeout(() => (label.textContent = prev), 1600);
    }
  });
}
