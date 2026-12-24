// Відправка форм: заявка йде JSON-ом на власний поштовий сервіс (mailer/ на VPS, nginx /api/mail/),
// який надсилає лист через SMTP. Адреса сервісу: MAIL_ENDPOINT під час збірки (src/data/config.mjs).
// Захист від спаму: приховане поле-пастка і мінімальний час заповнення (сервіс перевіряє їх ще раз).

const started = Date.now();
/** Трохи більше за мінімальний час у mailer/lib.mjs (2500 мс). */
const MIN_FILL_MS = 2700;

export function isBot(form: HTMLFormElement): boolean {
  const trap = form.querySelector<HTMLInputElement>('input[name="website"]');
  return Boolean(trap?.value);
}

export function normalizePhone(v: string): string | null {
  const digits = v.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return '+38' + digits;
  if (digits.length === 12 && digits.startsWith('380')) return '+' + digits;
  if (digits.length >= 10 && digits.length <= 15) return '+' + digits;
  return null;
}

/** Та сама перевірка, що й у поштовому сервісі: інакше заявка з опискою в email відхилялась би без пояснення. */
export const isEmail = (v: string) => v.length <= 120 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(v);

export interface MailData { [k: string]: unknown }

/** kind: 'order' (кошик) або 'backcall' (зворотний дзвінок). */
export async function send(form: HTMLFormElement, kind: 'order' | 'backcall', data: MailData): Promise<void> {
  const trap = form.querySelector<HTMLInputElement>('input[name="website"]')?.value || '';
  // Коротку форму з автозаповненням надсилають швидше, ніж дозволяє сервіс: чекаємо, а не показуємо помилку
  const wait = MIN_FILL_MS - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(`${window.CH.mail}/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, website: trap, elapsed: Date.now() - started }),
    signal: AbortSignal.timeout(30000),
  });
  let ok = res.ok;
  try { const j = await res.json(); ok = ok && j.success !== false; } catch { ok = false; }
  if (!ok) throw new Error(`HTTP ${res.status}`);
}

export function setBusy(btn: HTMLButtonElement | null, busy: boolean, text?: string) {
  if (!btn) return;
  btn.disabled = busy;
  if (busy) { btn.dataset.text = btn.textContent || ''; btn.textContent = text || 'Надсилаємо...'; }
  else if (btn.dataset.text) btn.textContent = btn.dataset.text;
}
