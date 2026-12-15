export function initMenu() {
  const menu = document.getElementById('mobile-menu');
  const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  if (!menu || !openBtn) return;
  const open = () => {
    menu.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    openBtn.setAttribute('aria-expanded', 'true');
    menu.querySelector<HTMLElement>('[data-menu-close]:not(div)')?.focus();
  };
  const close = () => {
    menu.classList.add('hidden');
    document.body.style.overflow = '';
    openBtn.setAttribute('aria-expanded', 'false');
  };
  openBtn.addEventListener('click', open);
  menu.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', close));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

export function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  const host = document.getElementById('toast');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `pointer-events-auto rounded-[10px] px-4 py-3 shadow-lg text-sm font-medium text-white ${kind === 'ok' ? 'bg-ink' : 'bg-heat'}`;
  el.textContent = message;
  host.replaceChildren(el);
  setTimeout(() => el.remove(), 3500);
}
