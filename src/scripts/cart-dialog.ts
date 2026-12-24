// Вікно «Додано в кошик»: підсумок, перехід до оформлення і швидке замовлення за номером телефону.
import { getCart, itemPrice, fmt } from './cart';
import { isBot, normalizePhone, setBusy } from './forms';
import { placeOrder, trackCheckout } from './order';

let show: ((code: number) => void) | null = null;
export function showCartDialog(code: number) { show?.(code); }

export function initCartDialog() {
  const dlg = document.querySelector<HTMLDialogElement>('[data-cart-dialog]');
  if (!dlg) return;
  const $ = <T extends HTMLElement>(s: string) => dlg.querySelector<T>(s)!;
  const form = $<HTMLFormElement>('[data-quick-order]');
  const err = $('[data-error]');

  show = (code) => {
    const items = getCart();
    const lines = items.filter((i) => (i.parent ?? i.code) === code);
    $('[data-lines]').replaceChildren(...lines.map((i) => {
      const row = document.createElement('li');
      row.className = 'flex items-start justify-between gap-4';
      const name = document.createElement('span');
      name.className = 'min-w-0 [overflow-wrap:anywhere]';
      name.textContent = `${i.parent != null ? 'Стандартний монтаж' : i.name}${i.qty > 1 ? ` × ${i.qty}` : ''}`;
      const sum = document.createElement('span');
      sum.className = 'font-semibold whitespace-nowrap';
      sum.textContent = fmt(itemPrice(i) * i.qty);
      row.append(name, sum);
      return row;
    }));
    $('[data-total]').textContent = fmt(items.reduce((s, i) => s + itemPrice(i) * i.qty, 0));
    $('[data-added]').classList.remove('hidden');
    $('[data-done]').classList.add('hidden');
    err.classList.add('hidden');
    if (!dlg.open) dlg.showModal();
  };

  dlg.addEventListener('click', (e) => {
    // Клік по затемненню (сам dialog, а не його вміст) теж закриває вікно
    if (e.target === dlg || (e.target as HTMLElement).closest('[data-dialog-close]')) dlg.close();
  });
  form.addEventListener('focusin', trackCheckout);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.classList.add('hidden');
    const showErr = (m: string) => { err.textContent = m; err.classList.remove('hidden'); };
    const phone = normalizePhone(String(new FormData(form).get('Phone') || ''));
    if (!phone) return showErr('Вкажіть коректний номер телефону, наприклад 067 123 45 67.');
    if (isBot(form)) return showErr('Не вдалося надіслати. Зателефонуйте нам, будь ласка.');
    const btn = form.querySelector<HTMLButtonElement>('button[type=submit]');
    setBusy(btn, true);
    try {
      const id = await placeOrder(form, { name: 'Не вказано', phone, message: 'Швидке замовлення за номером телефону' });
      form.reset();
      $('[data-order-id]').textContent = `№${id}`;
      $('[data-added]').classList.add('hidden');
      $('[data-done]').classList.remove('hidden');
    } catch {
      showErr(`Не вдалося надіслати замовлення. Зателефонуйте нам, будь ласка: ${window.CH.phone.label}.`);
    } finally { setBusy(btn, false); }
  });
}
