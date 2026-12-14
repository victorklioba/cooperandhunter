// Відправка форм на поточний бекенд (multipart/form-data, як у попередньому фронтенді).
// Захист від спаму: приховане поле-пастка і мінімальний час заповнення.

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

export async function send(endpoint: string, data: Record<string, string>): Promise<void> {
  const fd = new FormData();
  Object.entries(data).forEach(([k, v]) => fd.append(k, v));
  const res = await fetch(`${window.CH.api}/${endpoint}`, { method: 'POST', body: fd });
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
