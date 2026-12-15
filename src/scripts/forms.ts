// Відправка форм. Якщо під час збірки задано MAIL_ENDPOINT (на VPS це /api/mail), заявка йде
// JSON-ом на власний поштовий сервіс (mailer/), який надсилає лист через SMTP. Інакше, як раніше,
// на старий бекенд (multipart/form-data).
// Захист від спаму: приховане поле-пастка і мінімальний час заповнення (сервіс перевіряє їх ще раз).

const started = Date.now();

export function isBot(form: HTMLFormElement): boolean {
  const trap = form.querySelector<HTMLInputElement>('input[name="website"]');
  return Boolean(trap?.value) || Date.now() - started < 2500;
}

export function normalizePhone(v: string): string | null {
  const digits = v.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return '+38' + digits;
  if (digits.length === 12 && digits.startsWith('380')) return '+' + digits;
  if (digits.length >= 10 && digits.length <= 15) return '+' + digits;
  return null;
}

export interface MailData { [k: string]: unknown }

/**
 * kind: 'order' або 'backcall' для поштового сервісу; legacy: метод старого бекенду і його поля.
 */
export async function send(form: HTMLFormElement, kind: 'order' | 'backcall', data: MailData, legacy: [string, Record<string, string>]): Promise<void> {
  let res: Response | null = null;
  if (window.CH.mail) {
    const trap = form.querySelector<HTMLInputElement>('input[name="website"]')?.value || '';
    res = await fetch(`${window.CH.mail}/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, website: trap, elapsed: Date.now() - started }),
    });
    // Сервіс ще не встановлено (404), не налаштовано (503) або SMTP не відповів (502):
    // лист точно не пішов, тож пробуємо старий бекенд, щоб заявка не загубилася
    if ([404, 502, 503, 504].includes(res.status)) res = null;
  }
  if (!res) {
    const fd = new FormData();
    Object.entries(legacy[1]).forEach(([k, v]) => fd.append(k, v));
    res = await fetch(`${window.CH.api}/${legacy[0]}`, { method: 'POST', body: fd });
  }
  let ok = res.ok;
  try { const j = await res.json(); ok = ok && j.success !== false; } catch { /* відповідь без JSON */ }
  if (!ok) throw new Error(`HTTP ${res.status}`);
}

export function setBusy(btn: HTMLButtonElement | null, busy: boolean, text?: string) {
  if (!btn) return;
  btn.disabled = busy;
  if (busy) { btn.dataset.text = btn.textContent || ''; btn.textContent = text || 'Надсилаємо...'; }
  else if (btn.dataset.text) btn.textContent = btn.dataset.text;
}
