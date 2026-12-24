// Згода на аналітичні cookies (Google Consent Mode v2). Початковий стан задає вбудований скрипт у Base.astro:
// до згоди analytics_storage = denied. Тут лише плашка і збереження вибору в браузері.
const KEY = 'ch-consent';

export function initConsent() {
  const box = document.querySelector<HTMLElement>('[data-consent]');
  if (!box) return; // без GA_ID плашки немає
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* приватний режим: питаємо щоразу */ }
  if (!saved) box.classList.remove('hidden');
  const set = (granted: boolean) => {
    try { localStorage.setItem(KEY, granted ? 'granted' : 'denied'); } catch { /* вибір діє до кінця перегляду */ }
    window.gtag?.('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
    box.classList.add('hidden');
  };
  box.querySelector('[data-consent-yes]')?.addEventListener('click', () => set(true));
  box.querySelector('[data-consent-no]')?.addEventListener('click', () => set(false));
  document.querySelectorAll('[data-consent-open]').forEach((b) => b.addEventListener('click', () => {
    box.classList.remove('hidden');
    box.querySelector<HTMLElement>('button')?.focus();
  }));
}
