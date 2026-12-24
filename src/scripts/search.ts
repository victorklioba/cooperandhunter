// Пошук по каталогу без сервера: індекс /search-index.json генерується під час збірки.
import { fmt } from './cart';
import { search, type Item } from './search-query';

let index: Item[] | null = null;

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
      const { items, pages, exact } = search(q, await load());
      // Поки вантажився індекс, запит міг змінитися
      if (q !== input.value.trim()) return;
      const mark = exact ? ' data-exact' : '';
      box.innerHTML = (exact ? '' : `<p class="px-4 pt-3 pb-2 text-sm text-mute">Точного збігу немає. Можливо, підійде щось із цього, або зателефонуйте: <a href="tel:${window.CH.phone.tel}" class="font-semibold whitespace-nowrap text-cold">${esc(window.CH.phone.label)}</a></p>`)
        + pages.map((p) => `<a href="${window.CH.base}${p.href}"${mark} class="block px-4 py-3 text-[14px] font-semibold text-cold hover:bg-paper-2">${esc(p.title)}</a>`).join('')
        + items.slice(0, exact ? 8 : 4).map((it) => `<a href="${window.CH.base}/product/${esc(it.s)}/"${mark} class="flex items-center gap-3 px-3 py-2.5 hover:bg-paper-2">
            <img src="${window.CH.base}${esc(it.i)}" alt="" class="h-12 w-12 shrink-0 rounded-md bg-white object-contain" loading="lazy" />
            <span class="min-w-0 flex-1"><span class="block truncate text-[14px] font-medium text-ink">${esc(it.n)}</span><span class="block text-[12px] text-mute">${esc(it.t)}${it.a ? ` · до ${it.a} м²` : ''}</span></span>
            <span class="text-[14px] font-semibold whitespace-nowrap">${it.p > 0 ? fmt(it.p) : 'Ціну уточнюйте'}</span></a>`).join('');
      box.hidden = false;
    };
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { load(); if (input.value.trim().length >= 2) render(); });
    // Enter відкриває перший результат лише за точного збігу, а не підказку «можливо, підійде»
    form.addEventListener('submit', (e) => { e.preventDefault(); box.querySelector<HTMLAnchorElement>('a[data-exact]')?.click(); });
    document.addEventListener('click', (e) => { if (!form.contains(e.target as Node)) box.hidden = true; });
  });
}
