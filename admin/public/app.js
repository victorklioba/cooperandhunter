// Адмінка каталогу Cooper&Hunter. Без фреймворків: дані з /admin/api/data, зміни копляться
// в чернетці в браузері й зберігаються однією кнопкою (коміт у GitHub, потім збірка сайтів).
'use strict';

const API = '/admin/api';
const FIELDS = ['name', 'model', 'priceUsd', 'priceUah', 'stock', 'hidden', 'description', 'functions', 'image', 'category', 'series'];
const SITE_NAMES = { cooperandhunter: 'Львів', 'cooperandhunter-tr': 'Тернопіль' };

const state = {
  user: null,
  tab: 'products',
  data: null, // з сервера
  orig: new Map(), // code -> товар як на сервері
  draft: new Map(), // code -> змінений товар
  added: [], // нові товари
  removed: new Set(),
  settings: null, // чернетка курсу і монтажу
  uploads: new Map(), // id -> dataURL
  nextCode: 0,
  filter: { q: '', cat: '', show: '' },
  notice: null,
  saving: false,
};

// ---------- утиліти ----------
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v; // textarea не бере value з атрибута
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const fmt = (n) => new Intl.NumberFormat('uk-UA').format(Math.round(n));
const num = (v) => {
  const n = Number(String(v).replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? n : NaN;
};

async function api(path, body) {
  let res;
  try {
    // Без відповіді за 60 с (сервер адмінки не працює) показуємо помилку, а не вічне «Завантаження»
    res = await fetch(API + path, {
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(path === '/save' ? 180_000 : 60_000),
    });
  } catch {
    throw new Error('Сервер адмінки не відповідає. Перевір інтернет і спробуй ще раз за хвилину.');
  }
  let json = {};
  try { json = await res.json(); } catch { /* не JSON */ }
  if (res.status === 403 && json.code === 'origin') {
    throw new Error(`Адреса ${location.origin} не дозволена в налаштуваннях сервера (рядок ORIGIN у /etc/cooperandhunter-admin.env). Поки це не виправлено, відкривай https://cooperandhunter.lviv.ua/admin/`);
  }
  if (res.status >= 500 && !json.error && !json.results) throw new Error(`Сервер адмінки не працює (помилка ${res.status}). Спробуй за хвилину.`);
  if (res.status === 401 && path !== '/login') {
    state.user = null;
    render();
    throw new Error(json.error || 'Потрібно увійти');
  }
  if (!res.ok && !(path === '/save' && json.results)) throw new Error(json.error || `Помилка ${res.status}`);
  return json;
}

const rate = () => num(state.settings?.rate) || state.data?.settings.rate || 0;
const uahOf = (p) => (p.priceUah > 0 ? Math.round(p.priceUah) : p.priceUsd > 0 ? Math.round(p.priceUsd * rate()) : 0);
const cur = (code) => state.draft.get(code) || state.orig.get(code) || state.added.find((p) => p.code === code);
const isNew = (code) => state.added.some((p) => p.code === code);
const imgSrc = (p) => (String(p.image).startsWith('upload:') ? state.uploads.get(p.image.slice(7)) : p.image);
const catOf = (slug) => state.data.categories.find((c) => c.slug === slug);
const seriesTitle = (p) => catOf(p.category)?.series.find((s) => s.slug === p.series)?.title;

function changedFields(p) {
  const o = state.orig.get(p.code);
  const set = {};
  for (const f of FIELDS) if (o && JSON.stringify(p[f]) !== JSON.stringify(o[f])) set[f] = p[f];
  return set;
}

function collectChanges() {
  const changes = {};
  const s = state.settings;
  const os = state.data.settings;
  if (num(s.rate) !== os.rate || num(s.installPrice) !== os.installPrice) changes.settings = { rate: num(s.rate), installPrice: num(s.installPrice) };
  const update = [];
  for (const p of state.draft.values()) {
    if (state.removed.has(p.code)) continue;
    const set = changedFields(p);
    if (Object.keys(set).length) update.push({ code: p.code, set });
  }
  if (update.length) changes.update = update;
  const add = state.added.filter((p) => !state.removed.has(p.code)).map((p) => {
    const set = {};
    for (const f of FIELDS) if (p[f] !== undefined && f !== 'model') set[f] = p[f];
    if (p.local) { set.model = p.model || p.name; delete set.priceUsd; }
    return { code: p.code, set };
  });
  if (add.length) changes.add = add;
  const remove = [...state.removed].filter((c) => !isNew(c));
  if (remove.length) changes.remove = remove;
  return changes;
}

function changeCount() {
  const c = collectChanges();
  return (c.settings ? 1 : 0) + (c.update?.length || 0) + (c.add?.length || 0) + (c.remove?.length || 0);
}

function edit(code, patch) {
  const base = cur(code);
  if (isNew(code)) Object.assign(base, patch);
  else {
    const next = { ...base, ...patch };
    // Повернули як було: прибираємо з чернетки
    if (!Object.keys(changedFields(next)).length) state.draft.delete(code);
    else state.draft.set(code, next);
  }
  updateBar();
}

// ---------- завантаження ----------
async function load() {
  const data = await api('/data');
  state.data = data;
  state.orig = new Map(data.products.map((p) => [p.code, p]));
  state.draft.clear();
  state.added = [];
  state.removed.clear();
  state.uploads.clear();
  state.settings = { ...data.settings };
  state.nextCode = data.nextCode;
}

// ---------- вхід ----------
const LOGIN_ERRORS = {
  denied: 'Цей акаунт Google не має доступу до адмінки. Попроси адміністратора додати твій email.',
  expired: 'Вхід тривав задовго або його відкрили в іншому вікні. Спробуй ще раз.',
  cancelled: 'Вхід через Google скасовано.',
  google: 'Google не підтвердив вхід. Спробуй ще раз.',
  'google-off': 'Вхід через Google ще не налаштовано на сервері (docs/ADMIN.md).',
};

// Помилка входу через Google приходить у ?error=...; читаємо один раз і прибираємо з адреси
const loginError = new URLSearchParams(location.search).get('error');
if (loginError) history.replaceState(null, '', location.pathname);

function loginView() {
  const err = h('p', { class: 'error hidden', role: 'alert' });
  const showErr = (m) => { err.textContent = m; err.classList.remove('hidden'); };
  if (loginError) showErr(LOGIN_ERRORS[loginError] || LOGIN_ERRORS.google);
  const methods = state.methods || { google: true, password: false };
  const form = h('form', { class: 'login-form', onsubmit: async (e) => {
    e.preventDefault();
    err.classList.add('hidden');
    const f = new FormData(form);
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/login', { login: f.get('login'), password: f.get('password') });
      state.user = r.user;
      await load();
      render();
    } catch (ex) {
      showErr(ex.message);
    } finally { btn.disabled = false; }
  } },
  h('label', { class: 'field' }, h('span', {}, 'Логін'), h('input', { class: 'input', name: 'login', autocomplete: 'username', required: true, autocapitalize: 'none' })),
  h('label', { class: 'field' }, h('span', {}, 'Пароль'), h('input', { class: 'input', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
  h('button', { class: 'btn', type: 'submit' }, 'Увійти за паролем'));
  return h('div', { class: 'login' },
    h('h1', {}, 'Адмінка Cooper&Hunter'),
    methods.google ? h('a', { class: 'btn btn-google', href: '/admin/auth/google' }, h('span', { class: 'g-logo', 'aria-hidden': 'true' }, 'G'), 'Увійти через Google') : null,
    methods.google && methods.password ? h('p', { class: 'or' }, 'або') : null,
    methods.password ? form : null,
    err);
}

// ---------- шапка ----------
const TABS = [['products', 'Товари'], ['settings', 'Курс і монтаж'], ['orders', 'Замовлення'], ['articles', 'Статті'], ['banners', 'Банери'], ['services', 'Послуги'], ['history', 'Історія']];
function topView() {
  const tab = (id, label) => h('button', { class: 'tab', type: 'button', 'aria-selected': String(state.tab === id), onclick: () => { state.tab = id; render(); } }, label);
  return h('header', { class: 'top' }, h('div', { class: 'top-in' },
    h('div', { class: 'brand' }, 'Cooper', h('b', {}, '&'), 'Hunter · адмінка'),
    h('nav', { class: 'tabs' }, TABS.map(([id, label]) => tab(id, label))),
    h('span', { class: 'who' }, state.user),
    h('button', { class: 'btn btn-small', type: 'button', onclick: async () => {
      if (changeCount() && !confirm('Є незбережені зміни. Вийти без збереження?')) return;
      await api('/logout', {}).catch(() => {});
      state.user = null;
      render();
    } }, 'Вийти')));
}

// ---------- повідомлення після збереження ----------
function noticeView() {
  const n = state.notice;
  if (!n) return null;
  return h('div', { class: `notice ${n.kind}` },
    h('b', {}, n.title),
    n.text ? h('span', {}, n.text) : null,
    n.sites ? h('div', { class: 'sites' }, Object.entries(n.sites).map(([site, s]) => h('span', {}, `${SITE_NAMES[site] || site}: ${s}`))) : null);
}

// ---------- товари ----------
function productRow(p) {
  const o = state.orig.get(p.code);
  const changed = isNew(p.code) || state.draft.has(p.code);
  const removed = state.removed.has(p.code);
  const fixed = p.local || p.priceUah > 0;
  const uahHint = h('div', { class: 'uah' }, fixed ? (p.local ? '' : 'фіксована') : (p.priceUsd > 0 ? `= ${fmt(uahOf(p))} грн` : 'ціну уточнюйте'));
  const priceInput = h('input', {
    class: 'input', inputmode: 'decimal', 'aria-label': `Ціна ${p.name}`,
    value: fixed ? (p.priceUah || '') : (p.priceUsd || ''),
    placeholder: '0',
    onchange: (e) => {
      const v = e.target.value.trim() === '' ? 0 : num(e.target.value);
      if (Number.isNaN(v) || v < 0) { e.target.value = fixed ? p.priceUah : p.priceUsd; return; }
      edit(p.code, fixed ? { priceUah: Math.round(v) } : { priceUsd: v });
      renderList();
    },
  });
  return h('div', { class: `row${changed ? ' changed' : ''}${removed ? ' removed' : ''}${p.hidden ? ' is-hidden' : ''}` },
    h('img', { class: 'thumb', src: imgSrc(p), alt: '', loading: 'lazy' }),
    h('div', {},
      h('div', { class: 'name' }, p.name,
        isNew(p.code) ? h('span', { class: 'badge new' }, 'новий') : null,
        p.hidden ? h('span', { class: 'badge off' }, 'приховано') : null),
      h('div', { class: 'meta' }, `Код ${p.code} · ${catOf(p.category)?.title || ''}${seriesTitle(p) ? ` · ${seriesTitle(p)}` : ''}`,
        o && changed && !isNew(p.code) && (o.priceUsd !== p.priceUsd || o.priceUah !== p.priceUah) ? ` · було ${fmt(uahOf(o))} грн` : '')),
    h('div', { class: 'price' }, h('span', { class: 'cell-label' }, 'Ціна'),
      h('div', { class: 'money' }, priceInput, h('span', {}, fixed ? 'грн' : '$')), uahHint),
    h('label', { class: 'field' }, h('span', { class: 'cell-label' }, 'Залишок'),
      h('input', { class: 'input', inputmode: 'numeric', value: p.stock, 'aria-label': `Залишок ${p.name}`, onchange: (e) => {
        const v = Math.round(num(e.target.value || 0));
        if (Number.isNaN(v) || v < 0) { e.target.value = p.stock; return; }
        edit(p.code, { stock: v });
        renderList();
      } })),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !p.hidden, onchange: (e) => { edit(p.code, { hidden: !e.target.checked }); renderList(); } }), 'На сайті'),
    h('div', {}, removed
      ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => { state.removed.delete(p.code); updateBar(); renderList(); } }, 'Повернути')
      : h('button', { class: 'btn btn-small', type: 'button', onclick: () => openProduct(p.code) }, 'Детальніше')));
}

function filtered() {
  const { q, cat, show } = state.filter;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const all = [...state.orig.keys()].map(cur).concat(state.added);
  return all.filter((p) => {
    if (cat && p.category !== cat) return false;
    if (show === 'hidden' && !p.hidden) return false;
    if (show === 'noprice' && uahOf(p) > 0) return false;
    if (show === 'nostock' && p.stock > 0) return false;
    if (show === 'changed' && !(state.draft.has(p.code) || isNew(p.code) || state.removed.has(p.code))) return false;
    const hay = `${p.name} ${p.model || ''} ${p.code} ${seriesTitle(p) || ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

let listEl = null;
function renderList() {
  if (!listEl) return;
  const items = filtered();
  listEl.replaceChildren(
    h('p', { class: 'count' }, `Товарів: ${items.length}`),
    h('div', { class: 'list' }, items.map(productRow)));
}

function productsView() {
  const cats = state.data.categories;
  listEl = h('div');
  const view = h('section', {},
    h('div', { class: 'toolbar' },
      h('input', { class: 'input grow', type: 'search', placeholder: 'Пошук: назва, модель, код', value: state.filter.q, oninput: (e) => { state.filter.q = e.target.value; renderList(); } }),
      h('select', { class: 'input', onchange: (e) => { state.filter.cat = e.target.value; renderList(); } },
        h('option', { value: '' }, 'Усі розділи'),
        cats.map((c) => h('option', { value: c.slug, selected: state.filter.cat === c.slug }, c.title))),
      h('select', { class: 'input', onchange: (e) => { state.filter.show = e.target.value; renderList(); } },
        [['', 'Усі товари'], ['changed', 'Змінені'], ['hidden', 'Приховані'], ['noprice', 'Без ціни'], ['nostock', 'Немає в наявності']]
          .map(([v, t]) => h('option', { value: v, selected: state.filter.show === v }, t))),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openProduct(null) }, '+ Додати товар')),
    h('div', { class: 'toolbar2' },
      h('button', { class: 'btn btn-small', type: 'button', onclick: exportPrices }, 'Завантажити ціни в Excel (CSV)'),
      h('button', { class: 'btn btn-small', type: 'button', onclick: importPrices }, 'Оновити ціни з Excel або CSV')),
    listEl);
  renderList();
  return view;
}

// ---------- курс і монтаж ----------
function settingsView() {
  const s = state.settings;
  const sample = [...state.orig.values()].find((p) => !p.local && p.priceUsd > 0 && !(p.priceUah > 0));
  const example = h('p', { class: 'example' });
  const updateExample = () => {
    const r = num(s.rate);
    example.textContent = sample && r > 0
      ? `Приклад: ${sample.name} за ${sample.priceUsd} $ буде ${fmt(sample.priceUsd * r)} грн (зараз ${fmt(sample.priceUsd * state.data.settings.rate)} грн).`
      : '';
  };
  updateExample();
  return h('section', { class: 'card settings' },
    h('div', { class: 'two' },
      h('label', { class: 'field' }, h('span', {}, 'Курс долара, грн за 1 $'),
        h('input', { class: 'input', inputmode: 'decimal', value: s.rate, oninput: (e) => { s.rate = e.target.value; updateExample(); updateBar(); } })),
      h('label', { class: 'field' }, h('span', {}, 'Стандартний монтаж, грн'),
        h('input', { class: 'input', inputmode: 'numeric', value: s.installPrice, oninput: (e) => { s.installPrice = e.target.value; updateBar(); } }))),
    example,
    h('p', { class: 'hint' }, 'Курс перераховує ціни всіх кондиціонерів, у яких ціна в доларах. Товари з фіксованою ціною в гривнях і теплові насоси від курсу не залежать. Ціна монтажу показується на сайті, в кошику («Купити з монтажем») і в текстах.'));
}

// ---------- діалог товару ----------
function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Не вдалося прочитати файл'));
    r.readAsDataURL(file);
  });
}

const PHOTO_MAX_PX = 2000;
const RAW_OK = /^image\/(jpeg|png|webp)$/;

/**
 * Фото для збереження: браузер сам зменшує його до 2000 px і перекодовує в JPEG.
 * Так проходять і HEIC з iPhone (сервер HEIC не читає: у sharp немає декодера HEVC), і великі фото.
 * Якщо браузер файл не відкрив, JPG/PNG/WEBP до 8 МБ передаються як є.
 */
async function prepareImage(file) {
  let bmp = null;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* браузер не знає формат */ }
  if (bmp) {
    const k = Math.min(1, PHOTO_MAX_PX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * k));
    canvas.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = canvas.getContext('2d');
    // Прозорий PNG на білому тлі, як на сайті
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    return canvas.toDataURL('image/jpeg', 0.9);
  }
  if (!RAW_OK.test(file.type)) throw new Error('Цей браузер не відкриває такий формат фото. Збережи фото як JPG і спробуй ще раз.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Фото завелике (до 8 МБ).');
  return readFile(file);
}

function openProduct(code) {
  const creating = code == null;
  const cats = state.data.categories;
  const src = creating ? null : cur(code);
  const p = creating
    ? { code: null, name: '', model: '', category: state.filter.cat || cats[0].slug, series: null, priceUsd: 0, priceUah: 0, stock: 0, hidden: false, description: '', functions: '', image: '/img/site/no-photo.webp' }
    : { ...src };
  if (creating) p.series = catOf(p.category).series[0]?.slug ?? null;
  let currency = catOf(p.category).local || p.priceUah > 0 ? 'uah' : 'usd';
  let upload = null; // { id, dataUrl }

  const err = h('p', { class: 'error hidden', role: 'alert' });
  const img = h('img', { src: imgSrc(p), alt: '' });
  const seriesSel = h('select', { class: 'input', name: 'series' });
  const fillSeries = () => {
    const c = catOf(catSel.value);
    seriesSel.replaceChildren(...c.series.map((s) => h('option', { value: s.slug, selected: s.slug === p.series }, s.title)));
    seriesSel.disabled = !c.series.length;
    seriesWrap.classList.toggle('hidden', !c.series.length);
    modelWrap.classList.toggle('hidden', !c.local);
    funcWrap.classList.toggle('hidden', Boolean(c.local));
    if (c.local) currency = 'uah';
    renderCurrency();
  };
  const catSel = h('select', { class: 'input', name: 'category', disabled: !creating && !!catOf(p.category).local, onchange: fillSeries },
    cats.filter((c) => creating || Boolean(c.local) === Boolean(catOf(p.category).local)).map((c) => h('option', { value: c.slug, selected: c.slug === p.category }, c.title)));
  const seriesWrap = h('label', { class: 'field' }, h('span', {}, 'Серія'), seriesSel);
  const modelWrap = h('label', { class: 'field' }, h('span', {}, 'Модель (для теплових насосів)'), h('input', { class: 'input', name: 'model', value: p.model || '' }));
  const funcWrap = h('label', { class: 'field' }, h('span', {}, 'Функції'),
    h('textarea', { class: 'input', name: 'functions', value: p.functions, placeholder: 'Охолодження: так;\nОбігрів: так;\nWi-Fi: так;' }),
    h('span', { class: 'hint' }, 'Кожна з нового рядка у форматі «Назва: так». На сайті показуються ті, де «так».'));

  const priceInput = h('input', { class: 'input', name: 'price', inputmode: 'decimal' });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Валюта ціни' });
  const priceHint = h('span', { class: 'hint' });
  function renderCurrency() {
    const local = catOf(catSel.value).local;
    priceInput.value = currency === 'uah' ? (p.priceUah || '') : (p.priceUsd || '');
    seg.replaceChildren(...(local ? [['uah', 'грн']] : [['usd', '$ за курсом'], ['uah', 'грн фіксована']]).map(([v, t]) =>
      h('button', { type: 'button', 'aria-pressed': String(currency === v), onclick: () => { syncPrice(); currency = v; renderCurrency(); } }, t)));
    priceHint.textContent = currency === 'usd'
      ? `За курсом ${rate()} грн/$. Порожньо або 0: на сайті «Ціну уточнюйте».`
      : local ? 'Порожньо або 0: на сайті «Ціну уточнюйте».' : 'Ціна в гривнях, курс на неї не впливає.';
  }
  const syncPrice = () => {
    const v = priceInput.value.trim() === '' ? 0 : num(priceInput.value);
    if (currency === 'uah') p.priceUah = Math.round(v);
    else p.priceUsd = v;
  };

  const form = h('form', { class: 'dlg', method: 'dialog', onsubmit: (e) => {
    e.preventDefault();
    err.classList.add('hidden');
    const f = new FormData(form);
    syncPrice();
    const v = {
      name: String(f.get('name') || '').replace(/\s+/g, ' ').trim(),
      category: catSel.value,
      series: catOf(catSel.value).series.length ? seriesSel.value : null,
      stock: Math.round(num(f.get('stock') || 0)),
      hidden: !f.get('visible'),
      description: String(f.get('description') || ''),
      functions: String(f.get('functions') ?? p.functions ?? ''),
      priceUsd: currency === 'usd' ? p.priceUsd : (src?.priceUsd ?? 0),
      // Перемкнули на долари: фіксовану ціну прибираємо
      priceUah: currency === 'uah' ? p.priceUah : 0,
    };
    if (catOf(catSel.value).local) v.model = String(f.get('model') || '').trim() || v.name;
    const problems = [];
    if (!v.name) problems.push('вкажи назву');
    if (Number.isNaN(v.stock) || v.stock < 0) problems.push('залишок має бути числом');
    if (Number.isNaN(v.priceUsd) || v.priceUsd < 0 || Number.isNaN(v.priceUah) || v.priceUah < 0) problems.push('ціна має бути числом');
    if (problems.length) { err.textContent = `Перевір: ${problems.join(', ')}.`; err.classList.remove('hidden'); return; }
    if (upload) { state.uploads.set(upload.id, upload.dataUrl); v.image = `upload:${upload.id}`; }
    if (creating) {
      const code = state.nextCode++;
      state.added.push({ ...p, ...v, code, local: Boolean(catOf(v.category).local), image: v.image || p.image });
    } else {
      edit(code, v);
    }
    dlg.close();
    updateBar();
    renderList();
  } },
  h('div', { class: 'dlg-head' }, h('h2', {}, creating ? 'Новий товар' : p.name),
    h('button', { class: 'btn btn-small', type: 'button', onclick: () => dlg.close() }, 'Закрити')),
  h('div', { class: 'dlg-body' },
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Розділ'), catSel),
      seriesWrap),
    h('label', { class: 'field' }, h('span', {}, 'Назва'), h('input', { class: 'input', name: 'name', value: p.name, required: true, maxlength: 200, placeholder: 'CH-S09FTXF2-NG' })),
    modelWrap,
    h('div', { class: 'grid3' },
      h('div', { class: 'field' }, h('span', {}, 'Ціна'), priceInput, seg, priceHint),
      h('label', { class: 'field' }, h('span', {}, 'Залишок, шт.'), h('input', { class: 'input', name: 'stock', inputmode: 'numeric', value: p.stock }),
        h('span', { class: 'hint' }, '0: «Під замовлення»')),
      h('label', { class: 'field' }, h('span', {}, 'Код товару'), h('input', { class: 'input', value: creating ? 'буде присвоєно' : p.code, disabled: true }))),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', name: 'visible', checked: !p.hidden }), 'Показувати на сайті'),
    h('div', { class: 'field' }, h('span', {}, 'Фото'),
      h('div', { class: 'photo' }, img,
        h('div', {},
          h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/heif', onchange: async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (file.size > 40 * 1024 * 1024) { err.textContent = 'Фото завелике (до 40 МБ).'; err.classList.remove('hidden'); return; }
            let dataUrl;
            try { dataUrl = await prepareImage(file); } catch (x) {
              err.textContent = x.message; err.classList.remove('hidden'); e.target.value = ''; return;
            }
            err.classList.add('hidden');
            upload = { id: `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, dataUrl };
            img.src = dataUrl;
          } }),
          h('p', { class: 'hint' }, 'JPG, PNG, WEBP або HEIC з iPhone. Найкраще на білому тлі, квадратне.')))),
    h('label', { class: 'field' }, h('span', {}, 'Характеристики'),
      h('textarea', { class: 'input', name: 'description', value: p.description, placeholder: 'Тип фреону (холодоагент): R32;\nРозмір приміщення, м²: 25;\nКлас енергоефективності SEER: 6.1 (A++);' }),
      h('span', { class: 'hint' }, 'Кожна з нового рядка у форматі «Назва: значення;». Площа, SEER і температура обігріву потрапляють у фільтри сайту.')),
    funcWrap,
    err),
  h('div', { class: 'dlg-foot' },
    creating ? null : h('button', { class: 'btn btn-danger', type: 'button', onclick: () => {
      if (!confirm(`Видалити ${p.name} з сайту? Якщо товар тимчасово відсутній, краще зняти галочку «Показувати на сайті».`)) return;
      if (isNew(code)) state.added = state.added.filter((x) => x.code !== code);
      else state.removed.add(code);
      dlg.close();
      updateBar();
      renderList();
    } }, 'Видалити'),
    creating ? null : h('button', { class: 'btn', type: 'button', onclick: () => {
      // Копія з тими самими характеристиками: найшвидше додати нову модель тієї ж серії
      dlg.close();
      const copy = { ...p, code: state.nextCode++, name: `${p.name} (копія)`, hidden: true };
      state.added.push({ ...copy, local: Boolean(catOf(copy.category).local) });
      updateBar();
      renderList();
      openProduct(copy.code);
    } }, 'Дублювати'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'),
    h('button', { class: 'btn btn-primary', type: 'submit' }, creating ? 'Додати' : 'Готово')));

  const dlg = h('dialog', { onclose: () => dlg.remove() }, form);
  document.body.append(dlg);
  fillSeries();
  dlg.showModal();
}

// ---------- збереження ----------
let barEl = null;
function updateBar() {
  if (!barEl) return;
  const n = changeCount();
  barEl.classList.toggle('hidden', n === 0 && !state.saving);
  barEl.querySelector('.msg').textContent = state.saving ? 'Зберігаю…' : `Незбережених змін: ${n}`;
  barEl.querySelectorAll('button').forEach((b) => { b.disabled = state.saving; });
}

function barView() {
  barEl = h('div', { class: 'savebar hidden' }, h('div', { class: 'savebar-in' },
    h('span', { class: 'msg' }),
    h('button', { class: 'btn', type: 'button', onclick: () => {
      if (!confirm('Скасувати всі незбережені зміни?')) return;
      state.draft.clear(); state.added = []; state.removed.clear(); state.uploads.clear();
      state.settings = { ...state.data.settings };
      render();
    } }, 'Скасувати'),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: save }, 'Зберегти й опублікувати')));
  updateBar();
  return barEl;
}

async function save() {
  const changes = collectChanges();
  if (changes.settings && (!(changes.settings.rate > 0) || !(changes.settings.installPrice >= 0))) {
    alert('Перевір курс і ціну монтажу: мають бути числа.');
    return;
  }
  const used = new Set(JSON.stringify(changes).match(/upload:[\w-]+/g)?.map((s) => s.slice(7)) || []);
  const uploads = Object.fromEntries([...state.uploads].filter(([id]) => used.has(id)));
  state.saving = true;
  updateBar();
  try {
    const r = await api('/save', { changes, uploads });
    const ok = r.results.filter((x) => !x.error);
    const bad = r.results.filter((x) => x.error);
    const sites = {};
    for (const x of r.results) sites[x.site] = x.error ? `помилка: ${x.error}` : x.unchanged ? 'без змін' : 'збирається…';
    state.notice = {
      kind: bad.length ? 'err' : 'ok',
      title: bad.length ? 'Збережено не всюди. Натисни «Зберегти» ще раз, повтор безпечний.' : 'Збережено. Сайти оновляться за 1-3 хвилини.',
      text: r.summary?.length ? r.summary.slice(0, 8).join('; ') + (r.summary.length > 8 ? '…' : '') : '',
      sites,
    };
    if (!bad.length) {
      await load();
      watchDeploy(Object.fromEntries(ok.filter((x) => !x.unchanged).map((x) => [x.site, x.sha])));
    }
  } catch (e) {
    state.notice = { kind: 'err', title: 'Не збережено', text: e.message };
  } finally {
    state.saving = false;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/** Стежить, коли VPS опублікує новий коміт (до 15 хв). */
function watchDeploy(expected) {
  const sites = Object.keys(expected);
  if (!sites.length) return;
  const started = Date.now();
  const tick = async () => {
    if (!state.notice?.sites) return;
    let pending = 0;
    try {
      const { deployed } = await api('/status');
      for (const s of sites) {
        if (!(s in deployed)) { state.notice.sites[s] = 'збереже GitHub, збирається'; continue; }
        if (deployed[s] === expected[s]) state.notice.sites[s] = 'опубліковано ✓';
        else { state.notice.sites[s] = 'збирається…'; pending++; }
      }
    } catch { pending++; }
    const box = document.querySelector('.notice');
    if (box) box.replaceWith(noticeView());
    if (pending && Date.now() - started < 15 * 60_000) setTimeout(tick, 8000);
  };
  setTimeout(tick, 5000);
}

// ---------- рендер ----------
function tabView() {
  // Інші вкладки описані в more.js
  const views = { settings: settingsView, products: productsView, orders: ordersView, articles: articlesView, banners: bannersView, services: servicesView, history: historyView };
  return (views[state.tab] || productsView)();
}

function render() {
  const app = document.getElementById('app');
  app.className = '';
  listEl = null;
  barEl = null;
  if (!state.user) { app.replaceChildren(loginView()); return; }
  app.replaceChildren(
    topView(),
    h('div', { class: 'wrap' }, noticeView(), tabView()),
    barView());
}

window.addEventListener('beforeunload', (e) => {
  if (state.user && changeCount()) { e.preventDefault(); e.returnValue = ''; }
});

(async () => {
  try { state.methods = await api('/methods'); } catch { state.methods = { google: false, password: true }; }
  try {
    const me = await api('/me');
    state.user = me.user;
    await load();
  } catch { state.user = null; }
  render();
})();
