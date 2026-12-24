// Відправка замовлення: спільна для кошика і швидкого замовлення у вікні «Додано в кошик».
import { getCart, saveCart, itemPrice } from './cart';
import { send } from './forms';
import { track, itemsParams } from './analytics';

let checkoutTracked = false;
/** Початок оформлення рахуємо один раз за перегляд сторінки. */
export function trackCheckout() {
  const items = getCart();
  if (checkoutTracked || !items.length) return;
  checkoutTracked = true;
  track('begin_checkout', itemsParams(items));
}

/** Надсилає вміст кошика, очищає його і повертає номер замовлення. */
export async function placeOrder(form: HTMLFormElement, c: { name: string; phone: string; email?: string; message?: string }): Promise<string> {
  const items = getCart();
  const orderId = crypto.randomUUID().split('-')[0];
  await send(form, 'order', {
    orderId, name: c.name, phone: c.phone, email: c.email || '', message: c.message || '',
    items: items.map((i) => ({ name: i.name, code: i.code > 0 ? String(i.code) : '', qty: i.qty, price: itemPrice(i) })),
  });
  track('purchase', { transaction_id: orderId, ...itemsParams(items) });
  saveCart([]);
  return orderId;
}
