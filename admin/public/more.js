// Адмінка: ціни з Excel/CSV, замовлення, статті, банери, послуги, історія змін.
// Використовує спільні функції з app.js (h, api, state, render, edit, cur, ...).
'use strict';

const cache = { orders: null, articles: null, banners: null, services: null, history: null };
const dt = (iso) => (iso ? new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date());
const newId = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Результат збереження (коміт в обидва сайти) у повідомленні зверху + стеження за публікацією */
function showSaved(r, okTitle) {
  const bad = r.results.filter((x) => x.error);
  const sites = {};
  for (const x of r.results) sites[x.site] = x.error ? `помилка: ${x.error}` : x.unchanged ? 'без змін' : 'збирається…';
  state.notice = {
    kind: bad.length ? 'err' : 'ok',
    title: bad.length ? 'Збережено не всюди. Спробуй ще раз, повтор безпечний.' : okTitle,
    text: r.summary?.length ? r.summary.slice(0, 6).join('; ') : '',
    sites,
  };
  if (!bad.length) watchDeploy(Object.fromEntries(r.results.filter((x) => !x.unchanged).map((x) => [x.site, x.sha])));
  cache.history = null;
  return !bad.length;
}

/** Блок, що сам завантажує дані вкладки */
function lazy(key, path, fill) {
  const box = h('div', {}, h('p', { class: 'hint' }, 'Завантаження…'));
  const run = async () => {
    try {
      if (!cache[key]) cache[key] = await api(path);
      box.replaceChildren(fill(cache[key], () => { cache[key] = null; render(); }));
    } catch (e) {
      box.replaceChildren(h('p', { class: 'error' }, e.message), h('button', { class: 'btn btn-small', type: 'button', onclick: run }, 'Спробувати ще'));
    }
  };
  run();
  return box;
}

function modal(title, body, foot) {
  const dlg = h('dialog', { onclose: () => dlg.remove() },
    h('div', { class: 'dlg' },
      h('div', { class: 'dlg-head' }, h('h2', {}, title), h('button', { class: 'btn btn-small', type: 'button', onclick: () => dlg.close() }, 'Закрити')),
      h('div', { class: 'dlg-body' }, body),
      h('div', { class: 'dlg-foot' }, foot(() => dlg.close()))));
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

// =====================================================================
// 1. Ціни з Excel / CSV
// =====================================================================
const COLS = ['Код', 'Назва', 'Розділ', 'Серія', 'Ціна $', 'Ціна грн (фіксована)', 'Залишок', 'На сайті', 'Ціна на сайті, грн'];
const decimal = (n) => String(n).replace('.', ',');

function exportPrices() {
  const esc = (v) => (/[;"\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const all = [...state.orig.keys()].map(cur).concat(state.added).filter((p) => !state.removed.has(p.code));
  const rows = [COLS, ...all.map((p) => [
    p.code, p.name, catOf(p.category)?.title || '', seriesTitle(p) || '',
    p.local ? '' : decimal(p.priceUsd || 0), p.priceUah || 0, p.stock || 0, p.hidden ? 'ні' : 'так', uahOf(p) || '',
  ])];
  // BOM і крапка з комою: Excel з українськими налаштуваннями відкриває такий файл одразу по колонках
  const csv = '\ufeff' + rows.map((r) => r.map(esc).join(';')).join('\r\n') + '\r\n';
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `ceny-${today()}.csv` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Розбір CSV з лапками; роздільник визначається за першим рядком */
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const delim = [';', '\t', ','].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Перший аркуш .xlsx: розпаковка zip (DecompressionStream) і XML аркуша */
async function parseXlsx(buf) {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Файл не схожий на Excel (.xlsx)');
  const files = new Map();
  let p = v.getUint32(eocd + 16, true);
  for (let n = v.getUint16(eocd + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen));
    files.set(name, { method, size, local });
    p += 46 + nameLen + extra + comment;
  }
  const read = async (name) => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.local + 30 + v.getUint16(f.local + 26, true) + v.getUint16(f.local + 28, true);
    const data = new Uint8Array(buf, start, f.size);
    if (f.method === 0) return new TextDecoder().decode(data);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  // Перший аркуш за порядком у книзі
  let sheetPath = 'xl/worksheets/sheet1.xml';
  try {
    const wb = xml(await read('xl/workbook.xml'));
    const rels = xml(await read('xl/_rels/workbook.xml.rels'));
    const rid = wb.getElementsByTagName('sheet')[0]?.getAttribute('r:id');
    const target = [...rels.getElementsByTagName('Relationship')].find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  } catch { /* лишаємо sheet1 */ }
  const sheetXml = await read(sheetPath);
  if (!sheetXml) throw new Error('У файлі Excel немає аркуша з даними');
  const ssXml = await read('xl/sharedStrings.xml');
  const shared = ssXml ? [...xml(ssXml).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join('')) : [];
  const colIdx = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const rows = [];
  for (const r of xml(sheetXml).getElementsByTagName('row')) {
    const row = [];
    for (const c of r.getElementsByTagName('c')) {
      const t = c.getAttribute('t');
      const val = c.getElementsByTagName('v')[0]?.textContent ?? '';
      row[colIdx(c.getAttribute('r') || 'A')] = t === 's' ? (shared[Number(val)] ?? '') : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map((x) => x.textContent).join('') : val;
    }
    rows.push(Array.from(row, (x) => x ?? ''));
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

async function readTable(file) {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf, 0, 2);
  if (head[0] === 0x50 && head[1] === 0x4b) return parseXlsx(buf); // PK: zip, тобто .xlsx
  let text;
  // Excel зберігає CSV або в UTF-8, або в Windows-1251
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1251').decode(buf); }
  return parseCsv(text.replace(/^\ufeff/, ''));
}

function columnsOf(header) {
  const col = {};
  header.forEach((raw, i) => {
    const t = String(raw).toLowerCase().replace(/\s+/g, ' ').trim();
    if (!t) return;
    if (/^код|^code/.test(t)) col.code ??= i;
    else if (/на сайті.*грн|грн.*на сайті|розрах/.test(t)) return;
    else if (/\$|usd|дол/.test(t)) col.usd ??= i;
    else if (/грн|uah/.test(t)) col.uah ??= i;
    else if (/залиш|наявн|кільк|stock/.test(t)) col.stock ??= i;
    else if (/на сайті|показ|видим|visible/.test(t)) col.visible ??= i;
  });
  return col;
}

/** Рядки таблиці -> { changes: [{ code, name, patch, diff[] }], problems[] } */
function diffTable(rows) {
  const hi = rows.findIndex((r) => r.some((c) => /^\s*код/i.test(String(c))));
  if (hi < 0) throw new Error('Не знайшов колонку «Код». Найпростіше: завантаж ціни кнопкою «Завантажити ціни в Excel», зміни в ньому і завантаж назад.');
  const col = columnsOf(rows[hi]);
  if (col.usd == null && col.uah == null && col.stock == null && col.visible == null) throw new Error('Немає колонок з цінами, залишком або «На сайті»');
  const problems = [];
  const changes = [];
  const seen = new Set();
  const cell = (r, k) => (col[k] == null ? '' : String(r[col[k]] ?? '').trim());
  const number = (s) => num(s.replace(/[^\d,.\-]/g, ''));
  rows.slice(hi + 1).forEach((r, n) => {
    const line = hi + n + 2;
    const code = Number(cell(r, 'code').replace(/\D/g, ''));
    if (!code) return;
    const p = cur(code);
    if (!p || state.removed.has(code)) { problems.push(`рядок ${line}: товару з кодом ${code} немає`); return; }
    if (seen.has(code)) { problems.push(`рядок ${line}: код ${code} повторюється, взято перший`); return; }
    seen.add(code);
    const patch = {};
    const bad = (what) => problems.push(`рядок ${line} (${p.name}): ${what}`);
    const usd = cell(r, 'usd'), uah = cell(r, 'uah'), stock = cell(r, 'stock'), vis = cell(r, 'visible').toLowerCase();
    if (uah !== '') { const x = number(uah); if (Number.isNaN(x) || x < 0) bad('ціна грн не число'); else patch.priceUah = Math.round(x); }
    if (usd !== '' && !p.local) { const x = number(usd); if (Number.isNaN(x) || x < 0) bad('ціна $ не число'); else patch.priceUsd = Math.round(x * 100) / 100; }
    if (stock !== '') { const x = number(stock); if (!Number.isInteger(x) || x < 0) bad('залишок має бути цілим числом'); else patch.stock = x; }
    if (vis !== '') {
      if (/^(так|да|yes|1|\+|true)$/.test(vis)) patch.hidden = false;
      else if (/^(ні|нет|no|0|-|false)$/.test(vis)) patch.hidden = true;
      else bad('«На сайті»: так або ні');
    }
    const after = { ...p, ...patch };
    const diff = [];
    if (uahOf(after) !== uahOf(p) || after.priceUsd !== p.priceUsd || after.priceUah !== p.priceUah) diff.push(`ціна ${fmt(uahOf(p))} → ${fmt(uahOf(after))} грн${after.priceUah > 0 && !p.local ? ' (фіксована)' : ''}`);
    if (after.stock !== p.stock) diff.push(`залишок ${p.stock} → ${after.stock}`);
    if (Boolean(after.hidden) !== Boolean(p.hidden)) diff.push(after.hidden ? 'приховати' : 'показати на сайті');
    for (const k of Object.keys(patch)) if (JSON.stringify(patch[k]) === JSON.stringify(p[k]) || (k === 'hidden' && Boolean(patch[k]) === Boolean(p[k]))) delete patch[k];
    if (diff.length && Object.keys(patch).length) changes.push({ code, name: p.name, patch, diff });
  });
  return { changes, problems, rows: seen.size };
}

function importPrices() {
  const input = h('input', { type: 'file', accept: '.csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    let result;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Файл завеликий (до 10 МБ)');
      result = diffTable(await readTable(file));
    } catch (e) {
      alert(e.message || 'Не вдалося прочитати файл');
      return;
    }
    const { changes, problems, rows } = result;
    modal(`Оновлення з файлу ${file.name}`, [
      h('p', {}, `Рядків з кодом: ${rows}. Змін: ${changes.length}.`),
      changes.length ? h('div', { class: 'import-list' }, changes.slice(0, 500).map((c) => h('div', { class: 'import-row' }, h('b', {}, c.name), h('span', {}, c.diff.join(', '))))) : h('p', { class: 'hint' }, 'Усе як у файлі, змінювати нічого.'),
      problems.length ? h('div', { class: 'error' }, h('b', {}, `Пропущено (${problems.length}):`), h('ul', {}, problems.slice(0, 50).map((x) => h('li', {}, x)))) : null,
      h('p', { class: 'hint' }, 'Порожня клітинка означає «без змін». Щоб прибрати фіксовану ціну в грн, постав 0. Зміни потрапляють у чернетку: перевір їх у списку і натисни «Зберегти й опублікувати».'),
    ], (close) => [
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', type: 'button', onclick: close }, 'Скасувати'),
      changes.length ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
        for (const c of changes) edit(c.code, c.patch);
        state.filter.show = 'changed';
        state.notice = { kind: 'ok', title: `Додано в чернетку змін: ${changes.length}`, text: 'Перевір список нижче і натисни «Зберегти й опублікувати».' };
        close();
        render();
      } }, `Застосувати (${changes.length})`) : null,
    ]);
  });
  input.click();
}

// =====================================================================
// 2. Замовлення
// =====================================================================
const ordersFilter = { status: 'open', q: '' };
const siteOf = (o) => (/Тернопіль/.test(o.label || '') ? 'Тернопіль' : SITE_NAMES[o.site] || o.site);

function ordersView() {
  return lazy('orders', '/orders', (d, reload) => {
    if (!d.configured) return h('div', { class: 'card' }, h('p', {}, 'Журнал заявок ще не підключено на сервері.'), h('p', { class: 'hint' }, 'Потрібно перезапустити налаштування сервера (setup-vps.sh), див. docs/ADMIN.md.'));
    const listBox = h('div', { class: 'list' });
    const fill = () => {
      const words = ordersFilter.q.toLowerCase().split(/\s+/).filter(Boolean);
      const items = d.orders.filter((o) => {
        if (ordersFilter.status === 'open' && !['new', 'work'].includes(o.status)) return false;
        if (!['open', ''].includes(ordersFilter.status) && o.status !== ordersFilter.status) return false;
        const hay = `${o.name} ${o.phone} ${o.email} ${o.orderId} ${o.message} ${(o.items || []).map((i) => i.name).join(' ')}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      });
      listBox.replaceChildren(...(items.length ? items.slice(0, 300).map((o) => orderCard(o, d.statuses)) : [h('p', { class: 'hint' }, 'Заявок немає.')]));
    };
    const counts = d.orders.reduce((a, o) => ((a[o.status] = (a[o.status] || 0) + 1), a), {});
    fill();
    return h('section', {},
      d.problems?.length ? h('div', { class: 'notice err' }, h('b', {}, 'Не всі журнали прочитано'), h('span', {}, d.problems.join('; '))) : null,
      h('div', { class: 'toolbar' },
        h('input', { class: 'input grow', type: 'search', placeholder: "Пошук: ім'я, телефон, номер, товар", value: ordersFilter.q, oninput: (e) => { ordersFilter.q = e.target.value; fill(); } }),
        h('select', { class: 'input', onchange: (e) => { ordersFilter.status = e.target.value; fill(); } },
          [['open', `Нові і в роботі (${(counts.new || 0) + (counts.work || 0)})`], ['', `Усі (${d.orders.length})`], ...Object.entries(d.statuses).map(([k, t]) => [k, `${t} (${counts[k] || 0})`])]
            .map(([v, t]) => h('option', { value: v, selected: ordersFilter.status === v }, t))),
        h('button', { class: 'btn', type: 'button', onclick: reload }, 'Оновити')),
      h('p', { class: 'hint' }, 'Тут кожна заявка з форм обох сайтів, навіть якщо лист не дійшов. Дані покупців зберігаються лише на сервері.'),
      listBox);
  });
}

function orderCard(o, statuses) {
  const sel = h('select', { class: 'input status-' + o.status, 'aria-label': 'Статус', onchange: async (e) => {
    sel.disabled = true;
    try {
      const r = await api('/orders/status', { key: o.key, status: e.target.value, note: o.note });
      Object.assign(o, { status: r.status, statusBy: r.by, statusAt: r.at });
      sel.className = 'input status-' + o.status;
      who.textContent = `${statuses[o.status]}: ${o.statusBy}, ${dt(o.statusAt)}`;
    } catch (x) { alert(x.message); e.target.value = o.status; } finally { sel.disabled = false; }
  } }, Object.entries(statuses).map(([k, t]) => h('option', { value: k, selected: o.status === k }, t)));
  const who = h('span', { class: 'hint' }, o.statusBy ? `${statuses[o.status]}: ${o.statusBy}, ${dt(o.statusAt)}` : '');
  const note = h('input', { class: 'input', placeholder: 'Примітка менеджера', value: o.note || '', maxlength: 500, onchange: async (e) => {
    try { await api('/orders/status', { key: o.key, status: o.status, note: e.target.value }); o.note = e.target.value; } catch (x) { alert(x.message); }
  } });
  return h('article', { class: `order${o.status === 'new' ? ' is-new' : ''}` },
    h('div', { class: 'order-head' },
      h('b', {}, o.kind === 'order' ? `Замовлення №${o.orderId}` : 'Зворотний дзвінок'),
      h('span', { class: 'badge' }, siteOf(o)),
      o.mail === 'error' ? h('span', { class: 'badge off' }, 'лист не надіслано') : null,
      h('span', { class: 'hint' }, dt(o.at))),
    h('div', { class: 'order-body' },
      h('div', {},
        h('div', {}, o.name, ' · ', h('a', { href: `tel:${o.phone}` }, o.phone), o.email ? [' · ', h('a', { href: `mailto:${o.email}` }, o.email)] : null),
        o.message ? h('p', { class: 'order-msg' }, o.message) : null,
        o.items?.length ? h('ul', { class: 'order-items' }, o.items.map((i) => h('li', {}, `${i.name}${i.code ? ` (код ${i.code})` : ''}: ${i.qty} × ${i.price ? fmt(i.price) + ' грн' : 'ціну уточнити'}`)), h('li', {}, h('b', {}, `Разом: ${fmt(o.total || 0)} грн`))) : null),
      h('div', { class: 'order-side' }, sel, note, who)));
}

// =====================================================================
// 3. Історія змін і відкат
// =====================================================================
function historyView() {
  return lazy('history', '/history', (d, reload) => h('section', {},
    h('div', { class: 'toolbar2' }, h('p', { class: 'hint grow' }, 'Останні зміни каталогу, цін, курсу, банерів і статей на обох сайтах. «Відкотити» повертає дані, змінені цим записом, до стану перед ним.'),
      h('button', { class: 'btn btn-small', type: 'button', onclick: reload }, 'Оновити')),
    h('div', { class: 'list' }, d.items.map((c) => h('article', { class: 'hist' },
      h('div', { class: 'hist-main' },
        h('div', {}, h('b', {}, c.title.replace(/^Адмінка: /, '')), c.admin ? null : h('span', { class: 'badge' }, 'розробник')),
        h('div', { class: 'hint' }, `${dt(c.date)} · ${c.who}`),
        c.lines.length > 1 ? h('details', {}, h('summary', {}, `Деталі (${c.lines.length})`), h('ul', {}, c.lines.map((l) => h('li', {}, l)))) : null),
      h('button', { class: 'btn btn-small', type: 'button', onclick: () => rollbackDialog(c.sha) }, 'Відкотити'))))));
}

async function rollbackDialog(sha) {
  let plan;
  try { plan = await api('/history/plan', { sha }); } catch (e) { alert(e.message); return; }
  modal('Відкотити зміну?', [
    h('p', {}, h('b', {}, plan.title.replace(/^Адмінка: /, '')), h('br'), h('span', { class: 'hint' }, `${dt(plan.date)} · ${plan.who}`)),
    h('p', {}, 'Повернеться до стану перед цією зміною: ', plan.files.map((f) => f.label).join(', '), '.'),
    plan.later.length ? h('div', { class: 'notice err' },
      h('b', {}, 'Увага: пізніші зміни цих самих даних теж скасуються:'),
      h('ul', {}, plan.later.map((x) => h('li', {}, `${x.title.replace(/^Адмінка: /, '')} (${x.who}, ${dt(x.date)})`)))) : null,
    h('p', { class: 'hint' }, 'Відкат теж записується в історію, тож його можна скасувати так само.'),
  ], (close) => [
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn', type: 'button', onclick: close }, 'Скасувати'),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: async (e) => {
      e.target.disabled = true;
      e.target.textContent = 'Відкочую…';
      try {
        const r = await api('/history/rollback', { sha });
        if (showSaved(r, 'Відкочено. Сайти оновляться за 1-3 хвилини.')) {
          cache.articles = null; cache.banners = null;
          if (!changeCount()) await load();
        }
      } catch (x) { state.notice = { kind: 'err', title: 'Не відкочено', text: x.message }; }
      close();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } }, 'Відкотити'),
  ]);
}

// =====================================================================
// 4. Статті
// =====================================================================
const TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', "'": '', '’': '' };
const slugify = (s) => [...String(s).toLowerCase()].map((c) => TRANSLIT[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');

function articlesView() {
  return lazy('articles', '/articles', (d, reload) => h('section', {},
    h('div', { class: 'toolbar2' },
      h('p', { class: 'hint grow' }, 'Статті публікуються на обох сайтах. Чернетки на сайті не показуються.'),
      h('button', { class: 'btn btn-small', type: 'button', onclick: reload }, 'Оновити'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openArticle(null, d.categories) }, '+ Нова стаття')),
    h('div', { class: 'list' }, d.articles.map((a) => h('article', { class: 'hist' },
      h('div', { class: 'hist-main' },
        h('div', {}, h('b', {}, a.data.title || a.slug), a.data.draft ? h('span', { class: 'badge off' }, 'чернетка') : null, a.editable ? null : h('span', { class: 'badge' }, 'лише в репозиторії')),
        h('div', { class: 'hint' }, `${a.data.date || ''} · /articles/${a.slug}/`)),
      h('div', { class: 'acts' },
        a.data.draft ? null : h('a', { class: 'btn btn-small', href: `/articles/${a.slug}/`, target: '_blank', rel: 'noopener' }, 'На сайті'),
        a.editable ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => openArticle(a, d.categories) }, 'Редагувати') : null))))));
}

function counter(input, min, max) {
  const c = h('span', { class: 'hint' });
  const upd = () => {
    const n = input.value.trim().length;
    c.textContent = `${n} / ${min ? `${min}-` : 'до '}${max}`;
    c.classList.toggle('error', n > max || (min && n > 0 && n < min));
  };
  input.addEventListener('input', upd);
  upd();
  return c;
}

function openArticle(a, cats) {
  const creating = !a;
  const d = a ? { ...a.data } : { title: '', description: '', excerpt: '', date: today(), updated: '', image: '', imageAlt: '', category: '', series: [], draft: false };
  let upload = null;
  let slugTouched = !creating;
  const err = h('p', { class: 'error hidden', role: 'alert' });
  const showErr = (m) => { err.textContent = m; err.classList.remove('hidden'); err.scrollIntoView({ block: 'nearest' }); };
  const inp = (name, value, attrs = {}) => h('input', { class: 'input', name, value: value ?? '', ...attrs });
  const title = inp('title', d.title, { maxlength: 120, required: true, placeholder: 'Як вибрати кондиціонер для квартири' });
  const slug = inp('slug', a?.slug || '', { disabled: !creating, placeholder: 'yak-vybraty-kondytsioner', pattern: '[a-z0-9-]+' });
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => { if (!slugTouched) slug.value = slugify(title.value); });
  const desc = h('textarea', { class: 'input short', name: 'description', value: d.description, placeholder: 'Опис для Google: про що стаття і яку проблему вирішує' });
  const excerpt = h('textarea', { class: 'input short', name: 'excerpt', value: d.excerpt, placeholder: 'Анонс на 1-2 речення для картки статті' });
  const body = h('textarea', { class: 'input tall', name: 'body', value: a?.body || '', placeholder: 'Вступ: 2-3 речення з відповіддю на головне питання.\n\n## Підзаголовок\n\nТекст. **Жирний**, [посилання на каталог](/catalog/nastinni-kondytsionery/).\n\n- пункт списку\n- ще пункт' });
  const img = h('img', { src: d.image || '/img/site/interior.webp', alt: '' });
  const catSel = h('select', { class: 'input', name: 'category' }, h('option', { value: '' }, 'Без товарів під статтею'), cats.map((c) => h('option', { value: c.slug, selected: d.category === c.slug }, c.title)));
  const seriesBox = h('div', { class: 'checks' });
  const fillSeries = () => {
    const c = cats.find((x) => x.slug === catSel.value);
    seriesBox.replaceChildren(...(c?.series || []).map((s) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', value: s.slug, checked: d.series.includes(s.slug) }), s.title)));
    seriesBox.parentElement?.classList.toggle('hidden', !c?.series?.length);
  };
  catSel.addEventListener('change', fillSeries);
  const draft = h('input', { type: 'checkbox', checked: d.draft });

  const dlg = modal(creating ? 'Нова стаття' : 'Стаття', [
    h('label', { class: 'field' }, h('span', {}, 'Заголовок'), title, counter(title, 0, 90)),
    h('label', { class: 'field' }, h('span', {}, 'Адреса сторінки'), slug, h('span', { class: 'hint' }, creating ? 'Латиницею через дефіс. Після публікації адресу краще не змінювати.' : 'Адресу опублікованої статті змінити не можна.')),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Дата'), inp('date', d.date, { type: 'date' })),
      h('label', { class: 'field' }, h('span', {}, 'Оновлено (необов\'язково)'), inp('updated', d.updated, { type: 'date' }))),
    h('label', { class: 'field' }, h('span', {}, 'Опис для Google'), desc, counter(desc, 70, 170)),
    h('label', { class: 'field' }, h('span', {}, 'Анонс'), excerpt),
    h('div', { class: 'field' }, h('span', {}, 'Фото'),
      h('div', { class: 'photo' }, img, h('div', {},
        h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/heif', onchange: async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try { upload = { id: newId(), dataUrl: await prepareImage(file) }; img.src = upload.dataUrl; } catch (x) { showErr(x.message); e.target.value = ''; }
        } }),
        h('span', { class: 'hint' }, 'Без фото буде стандартне. Горизонтальне, від 1200 px.')))),
    h('label', { class: 'field' }, h('span', {}, 'Що на фото'), inp('imageAlt', d.imageAlt, { maxlength: 150 })),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Товари під статтею'), catSel),
      h('div', { class: 'field' }, h('span', {}, 'Лише серії'), seriesBox)),
    h('label', { class: 'field' }, h('span', {}, 'Текст статті (Markdown)'), body,
      h('span', { class: 'hint' }, '## Підзаголовок, **жирний**, - список, [текст](/catalog/...) для посилань. Без назви міста і цін у тексті (статті спільні для Львова й Тернополя). Замість довгого тире пиши дефіс.')),
    h('label', { class: 'switch' }, draft, 'Чернетка (не показувати на сайті)'),
    err,
  ], (close) => [
    creating ? null : h('button', { class: 'btn btn-danger', type: 'button', onclick: async (e) => {
      if (!confirm(`Видалити статтю «${d.title}» з обох сайтів?`)) return;
      e.target.disabled = true;
      try {
        const r = await api('/articles/delete', { slug: a.slug });
        if (showSaved(r, 'Статтю видалено. Сайти оновляться за 1-3 хвилини.')) cache.articles = null;
        close(); render();
      } catch (x) { showErr(x.message); e.target.disabled = false; }
    } }, 'Видалити'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn', type: 'button', onclick: close }, 'Скасувати'),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: async (e) => {
      err.classList.add('hidden');
      const val = (n) => dlg.querySelector(`[name="${n}"]`).value;
      const article = {
        slug: slug.value.trim(), isNew: creating,
        data: {
          title: title.value, description: desc.value, excerpt: excerpt.value, date: val('date'), updated: val('updated'),
          image: upload ? `upload:${upload.id}` : d.image, imageAlt: val('imageAlt'), category: catSel.value,
          series: [...seriesBox.querySelectorAll('input:checked')].map((x) => x.value), draft: draft.checked,
        },
        body: body.value,
      };
      if (/[—–]/.test(`${article.data.title} ${article.data.description} ${article.data.excerpt} ${article.body}`)
        && confirm('У тексті є довгі тире. Замінити їх на дефіс?')) {
        const fix = (s) => s.replace(/\s*[—–]\s*/g, ' - ');
        for (const k of ['title', 'description', 'excerpt']) article.data[k] = fix(article.data[k]);
        article.body = article.body.replace(/ [—–] /g, ' - ').replace(/[—–]/g, '-');
      }
      e.target.disabled = true;
      e.target.textContent = 'Публікую…';
      try {
        const r = await api('/articles/save', { article, uploads: upload ? { [upload.id]: upload.dataUrl } : {} });
        if (showSaved(r, article.data.draft ? 'Чернетку збережено.' : 'Статтю збережено. Сайти оновляться за 1-3 хвилини.')) cache.articles = null;
        close(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (x) { showErr(x.message); e.target.disabled = false; e.target.textContent = 'Зберегти й опублікувати'; }
    } }, 'Зберегти й опублікувати'),
  ]);
  dlg.classList.add('wide');
  fillSeries();
}

// =====================================================================
// 4. Банери
// =====================================================================
const COLOR_NAMES = { blue: 'Синій', red: 'Червоний', dark: 'Темний' };
const SITE_KEYS = { lviv: 'Львів', ternopil: 'Тернопіль' };
let bannersDraft = null; // { items, uploads: Map }

function bannersView() {
  return lazy('banners', '/banners', (d, reload) => {
    if (!d.supported) return h('div', { class: 'card' }, h('p', {}, 'Сайт ще не вміє показувати банери: онови код сайту (файл src/data/banners.json).'));
    if (!bannersDraft || bannersDraft.sha !== d.sha) bannersDraft = { sha: d.sha, items: structuredClone(d.items), uploads: new Map() };
    const dirty = () => JSON.stringify(bannersDraft.items) !== JSON.stringify(d.items);
    const box = h('div', { class: 'list' });
    const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Публікую…';
      const used = new Set(bannersDraft.items.map((b) => b.image).filter((x) => x?.startsWith('upload:')).map((x) => x.slice(7)));
      try {
        const r = await api('/banners/save', { items: bannersDraft.items, uploads: Object.fromEntries([...bannersDraft.uploads].filter(([id]) => used.has(id))) });
        if (showSaved(r, 'Банери збережено. Сайти оновляться за 1-3 хвилини.')) { cache.banners = null; bannersDraft = null; }
      } catch (x) { state.notice = { kind: 'err', title: 'Банери не збережено', text: x.message }; }
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } }, 'Зберегти й опублікувати');
    const upd = () => { saveBtn.disabled = !dirty(); };
    const fill = () => {
      box.replaceChildren(...(bannersDraft.items.length ? bannersDraft.items.map((b, i) => bannerCard(b, i, fill, upd)) : [h('p', { class: 'hint' }, 'Банерів немає. Додай перший: він з\'явиться на головній під великим фото.')]));
      upd();
    };
    fill();
    return h('section', {},
      h('div', { class: 'toolbar2' },
        h('p', { class: 'hint grow' }, 'Акції на головній сторінці. Дати «з» і «до» включно; сайт перевіряє їх щоранку.'),
        h('button', { class: 'btn', type: 'button', onclick: () => {
          bannersDraft.items.push({ id: '', enabled: true, title: '', text: '', link: '/catalog/', linkText: 'Детальніше', image: '', color: 'blue', sites: ['lviv', 'ternopil'], from: today(), to: '' });
          fill();
        } }, '+ Додати банер'),
        h('button', { class: 'btn', type: 'button', onclick: () => { bannersDraft = null; reload(); } }, 'Скасувати зміни'),
        saveBtn),
      box);
  });
}

function bannerCard(b, i, refill, changed) {
  const items = bannersDraft.items;
  const set = (k) => (e) => { b[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; changed(); preview(); };
  const prev = h('div', { class: 'promo' });
  const preview = () => {
    prev.className = `promo promo-${b.color || 'blue'}${b.enabled === false ? ' off' : ''}`;
    const src = b.image?.startsWith('upload:') ? bannersDraft.uploads.get(b.image.slice(7)) : b.image;
    prev.replaceChildren(h('div', {}, h('b', {}, b.title || 'Заголовок'), b.text ? h('p', {}, b.text) : null, b.link ? h('span', { class: 'promo-btn' }, b.linkText || 'Детальніше') : null), ...(src ? [h('img', { src, alt: '' })] : []));
  };
  preview();
  const move = (d) => { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; refill(); };
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const inp = (k, attrs = {}) => h('input', { class: 'input', value: b[k] ?? '', oninput: set(k), ...attrs });
  return h('article', { class: 'card banner' },
    prev,
    h('div', { class: 'grid2' },
      field('Заголовок', inp('title', { maxlength: 80, placeholder: 'Монтаж за 1 грн до кінця місяця' })),
      field('Текст', inp('text', { maxlength: 220, placeholder: 'Для настінних кондиціонерів до 35 м²' }))),
    h('div', { class: 'grid2' },
      field('Посилання', inp('link', { placeholder: '/catalog/nastinni-kondytsionery/' })),
      field('Текст кнопки', inp('linkText', { maxlength: 30 }))),
    h('div', { class: 'grid3' },
      field('Показувати з', inp('from', { type: 'date' })),
      field('до (включно)', inp('to', { type: 'date' })),
      field('Колір', h('select', { class: 'input', onchange: set('color') }, Object.entries(COLOR_NAMES).map(([k, t]) => h('option', { value: k, selected: (b.color || 'blue') === k }, t))))),
    h('div', { class: 'banner-row' },
      h('div', { class: 'checks' }, Object.entries(SITE_KEYS).map(([k, t]) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: (b.sites || []).includes(k), onchange: (e) => {
        b.sites = Object.keys(SITE_KEYS).filter((s) => (s === k ? e.target.checked : (b.sites || []).includes(s)));
        changed();
      } }), t))),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: b.enabled !== false, onchange: set('enabled') }), 'Увімкнено'),
      h('label', { class: 'btn btn-small file-btn' }, 'Фото…', h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/heif', onchange: async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const id = newId();
          bannersDraft.uploads.set(id, await prepareImage(file));
          b.image = `upload:${id}`;
          changed(); preview();
        } catch (x) { alert(x.message); }
      } })),
      b.image ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => { b.image = ''; changed(); refill(); } }, 'Без фото') : null,
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn-small', type: 'button', disabled: i === 0, onclick: () => move(-1), 'aria-label': 'Вище' }, '↑'),
      h('button', { class: 'btn btn-small', type: 'button', disabled: i === items.length - 1, onclick: () => move(1), 'aria-label': 'Нижче' }, '↓'),
      h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: () => { if (confirm('Видалити банер?')) { items.splice(i, 1); refill(); } } }, 'Видалити')));
}

// =====================================================================
// 5. Послуги: що входить у монтаж, додаткові роботи, сервіс (src/data/services.json)
// =====================================================================
let servicesDraft = null; // { sha, data }

function servicesView() {
  return lazy('services', '/services', (d, reload) => {
    if (!d.supported) return h('div', { class: 'card' }, h('p', {}, 'Сайт ще не вміє показувати послуги: онови код сайту (файл src/data/services.json).'));
    if (!servicesDraft || servicesDraft.sha !== d.sha) servicesDraft = { sha: d.sha, data: structuredClone(d.data) };
    const data = servicesDraft.data;
    data.install ??= { includes: [], extras: [] };
    data.install.extras ??= [];
    data.service ??= [];
    const dirty = () => JSON.stringify(data) !== JSON.stringify(d.data);
    const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Публікую…';
      try {
        const r = await api('/services/save', { data });
        if (showSaved(r, 'Послуги збережено. Сайти оновляться за 1-3 хвилини.')) { cache.services = null; servicesDraft = null; }
      } catch (x) { state.notice = { kind: 'err', title: 'Послуги не збережено', text: x.message }; }
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } }, 'Зберегти й опублікувати');
    const upd = () => { saveBtn.disabled = !dirty(); };
    const body = h('div', {});
    const fill = () => {
      body.replaceChildren(
        rowsCard('Що входить у стандартний монтаж', 'Список під ціною монтажу на сторінці «Монтаж». Саму ціну змінюй у вкладці «Курс і монтаж».',
          data.install.includes, () => '', (list, i) => [h('input', { class: 'input svc-wide', value: list[i], maxlength: 80, placeholder: '3 метри траси', oninput: (e) => { list[i] = e.target.value; upd(); } })], fill, upd),
        rowsCard('Додаткові роботи', 'Таблиця на сторінці «Монтаж». Ціна 0 або порожня: «за домовленістю».',
          data.install.extras, () => ({ title: '', price: 0, unit: '' }), pricedRow, fill, upd),
        rowsCard('Роботи сервісного центру', 'Список на сторінці «Гарантія і сервіс». Ціна 0 або порожня: ціну не показуємо.',
          data.service, () => ({ title: '', price: 0, unit: '' }), pricedRow, fill, upd));
      upd();
    };
    fill();
    return h('section', {},
      h('div', { class: 'toolbar2' },
        h('p', { class: 'hint grow' }, 'Послуги однакові для обох сайтів. Ціни в гривнях, «від».'),
        h('button', { class: 'btn', type: 'button', onclick: () => { servicesDraft = null; reload(); } }, 'Скасувати зміни'),
        saveBtn),
      body);
  });
}

function pricedRow(list, i, upd) {
  const s = list[i];
  const inp = (k, attrs) => h('input', { class: 'input', value: k === 'price' ? (Number(s.price) > 0 ? s.price : '') : s[k] ?? '', oninput: (e) => { s[k] = e.target.value; upd(); }, ...attrs });
  return [
    inp('title', { maxlength: 120, placeholder: 'Додатковий метр траси', class: 'input svc-wide' }),
    inp('price', { inputmode: 'numeric', placeholder: 'грн', class: 'input svc-price' }),
    inp('unit', { maxlength: 30, placeholder: 'одиниця: за метр', class: 'input svc-unit' }),
  ];
}

/** Картка зі списком рядків: додати, вище/нижче, видалити */
function rowsCard(title, hint, list, blank, row, refill, upd) {
  const move = (i, dlt) => { const j = i + dlt; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; refill(); };
  return h('article', { class: 'card' },
    h('h3', {}, title),
    h('p', { class: 'hint' }, hint),
    h('div', { class: 'list' }, list.length ? list.map((_, i) => h('div', { class: 'banner-row' },
      ...row(list, i, upd),
      h('button', { class: 'btn btn-small', type: 'button', disabled: i === 0, onclick: () => move(i, -1), 'aria-label': 'Вище' }, '↑'),
      h('button', { class: 'btn btn-small', type: 'button', disabled: i === list.length - 1, onclick: () => move(i, 1), 'aria-label': 'Нижче' }, '↓'),
      h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: () => { list.splice(i, 1); refill(); } }, 'Видалити'))) : [h('p', { class: 'hint' }, 'Порожньо.')]),
    h('button', { class: 'btn btn-small', type: 'button', onclick: () => { list.push(blank()); refill(); } }, '+ Додати рядок'));
}
