// Порівняння моделей: список кодів у localStorage, кнопки на картках і плашка з переходом на /compare/.
import { track } from './analytics';

const KEY = 'ch-compare';
export const MAX_COMPARE = 4;

export function getCompare(): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x > 0))].slice(0, MAX_COMPARE) : [];
  } catch { return []; }
}
export function saveCompare(list: number[]) {
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_COMPARE)));
  sync();
  document.dispatchEvent(new CustomEvent('compare:change'));
}

function sync(note = '') {
  const list = getCompare();
  document.querySelectorAll<HTMLButtonElement>('[data-compare]').forEach((b) => {
    const on = list.includes(Number(b.dataset.compare));
    b.setAttribute('aria-pressed', String(on));
    const label = on ? 'Прибрати з порівняння' : 'Додати до порівняння';
    b.title = label;
    b.setAttribute('aria-label', `${label}: ${b.dataset.name ?? ''}`.trim());
    const text = b.querySelector('[data-compare-label]');
    if (text) text.textContent = on ? 'У порівнянні' : 'Порівняти';
  });
  const bar = document.querySelector<HTMLElement>('[data-compare-bar]');
  if (!bar) return;
  bar.classList.toggle('hidden', list.length === 0 || location.pathname.replace(/\/$/, '').endsWith('/compare'));
  bar.querySelector('[data-compare-count]')!.textContent = String(list.length);
  const msg = bar.querySelector<HTMLElement>('[data-compare-note]')!;
  msg.textContent = note;
  msg.classList.toggle('hidden', !note);
}

export function initCompare() {
  sync();
  window.addEventListener('storage', (e) => { if (e.key === KEY) sync(); });
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-compare-clear]')) { saveCompare([]); return; }
    const btn = t.closest<HTMLButtonElement>('[data-compare]');
    if (!btn) return;
    e.preventDefault();
    const code = Number(btn.dataset.compare);
    const list = getCompare();
    if (list.includes(code)) { saveCompare(list.filter((c) => c !== code)); return; }
    if (list.length >= MAX_COMPARE) { sync(`Одночасно можна порівняти до ${MAX_COMPARE} моделей`); return; }
    saveCompare([...list, code]);
    track('compare_add', { item_id: String(code) });
  });
}
