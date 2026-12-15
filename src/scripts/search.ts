// Пошук по каталогу без сервера: індекс /search-index.json генерується під час збірки.
import { fmt } from './cart';

interface Item { n: string; s: string; c: number; p: number; i: string; t: string; k: number }
let index: Item[] | null = null;
const norm = (s: string) => s.toLowerCase().replace(/[сС]/g, 'c').replace(/[нН]/g, 'h').replace(/[іІ]/g, 'i').replace(/[\s\-_/()|.]+/g, '');

async function load(): Promise<Item[]> {
  if (index) return index;
  const res = await fetch(`${window.CH.base}/search-index.json`);
  index = await res.json();
  return index!;
}

function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!); }

export function initSearch() {
  document.querySelectorAll<HTMLFormElement>('[data-search]').forEach((form) => {
    const input = form.querySelector<HTMLInputElement>('input')!;
    const box = form.querySelector<HTMLElement>('[data-search-results]')!;
    const render = async () => {
      const q = input.value.trim();
      if (q.length < 2) { box.hidden = true; return; }
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const nq = norm(q);
      const items = (await load()).filter((it) => {
        const hay = `${it.n} ${it.t}`.toLowerCase();
        return norm(it.n).includes(nq) || words.every((w) => hay.includes(w));
      }).slice(0, 8);
      box.innerHTML = items.length
        ? items.map((it) => `<a href="${window.CH.base}/product/${it.s}/" class="flex items-center gap-3 px-3 py-2.5 hover:bg-paper-2">
            <img src="${window.CH.base}${it.i}" alt="" class="h-12 w-12 shrink-0 rounded-md bg-white object-contain" loading="lazy" />
            <span class="min-w-0 flex-1"><span class="block truncate text-[14px] font-medium text-ink">${esc(it.n)}</span><span class="block text-[12px] text-mute">${esc(it.t)}</span></span>
            <span class="text-[14px] font-semibold whitespace-nowrap">${it.p > 0 ? fmt(it.p) : 'Ціну уточнюйте'}</span></a>`).join('')
        : `<p class="px-4 py-4 text-sm text-mute">Нічого не знайдено. Спробуйте код моделі, наприклад «S09» або «Arctic».</p>`;
      box.hidden = false;
    };
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { load(); if (input.value.trim().length >= 2) render(); });
    form.addEventListener('submit', (e) => { e.preventDefault(); box.querySelector<HTMLAnchorElement>('a')?.click(); });
    document.addEventListener('click', (e) => { if (!form.contains(e.target as Node)) box.hidden = true; });
  });
}
