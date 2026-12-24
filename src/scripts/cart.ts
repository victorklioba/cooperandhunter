import { showCartDialog } from './cart-dialog';
import { track, itemsParams } from './analytics';

export interface CartItem { code: number; name: string; priceUsd: number; image: string; url: string; qty: number; uah?: number; parent?: number }
const KEY = 'ch-cart-v2';

declare global { interface Window { CH: { base: string; mail: string; rate: number; phone: { label: string; tel: string } } } }

export const priceUah = (usd: number) => Math.round(usd * window.CH.rate);
/** Ціна позиції в грн: фіксована (послуги) або з USD за курсом. */
export const itemPrice = (i: Pick<CartItem, 'priceUsd' | 'uah'>) => i.uah ?? priceUah(i.priceUsd);
export const fmt = (n: number) => new Intl.NumberFormat('uk-UA').format(n) + ' грн';

export function getCart(): CartItem[] {
  try {
    // Пошкоджений запис у браузері не має ламати сторінку
    const v: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(v)) return [];
    // Посилання і фото лише як шляхи цього сайту
    const local = (p: unknown) => typeof p === 'string' && /^\/(?![/\\])/.test(p);
    return v.filter((i) => i && typeof i.name === 'string' && local(i.url) && local(i.image) && Number.isInteger(i.qty) && i.qty > 0);
  } catch { return []; }
}
/** Монтаж прив'язаний до свого товару: зникає разом з ним і не перевищує його кількість. */
function normalize(items: CartItem[]): CartItem[] {
  return items.flatMap((i) => {
    if (i.parent == null) return [i];
    const owner = items.find((x) => x.parent == null && x.code === i.parent);
    return owner ? [{ ...i, qty: Math.min(i.qty, owner.qty) }] : [];
  });
}
export function saveCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(normalize(items)));
  updateBadges();
  document.dispatchEvent(new CustomEvent('cart:change'));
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
    const items = getCart();
    const added: CartItem[] = [];
    const add = (item: Omit<CartItem, 'qty'>) => {
      added.push({ ...item, qty: 1 });
      const found = items.find((i) => i.code === item.code && i.parent === item.parent);
      if (found) { found.qty += 1; Object.assign(found, item); } else items.push({ ...item, qty: 1 });
    };
    // data-uah: ціна в грн, як на сайті (за курсом на момент збірки або фіксована)
    add({ code: Number(d.code), name: d.name!, priceUsd: Number(d.price), uah: d.uah ? Number(d.uah) : undefined, image: d.image!, url: d.url! });
    if (d.withInstall) {
      add({ code: 0, parent: Number(d.code), name: `Стандартний монтаж: ${d.name}`, priceUsd: 0, uah: Number(d.withInstall), image: '/img/site/install.webp', url: '/installation/' });
    }
    saveCart(items);
    track('add_to_cart', itemsParams(added));
    showCartDialog(Number(d.code));
  });
}
