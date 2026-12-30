// Перевірка заявок з форм сайту і текст листа. Без мережі, щоб легко тестувати.

const MAX_PRICE = 10_000_000;
const LIMITS = { name: 100, phone: 30, email: 120, message: 2000, products: 4000, orderId: 32 };

/** Прибирає керівні символи (окрім переносу рядка в довгих полях) і обрізає пробіли. */
function clean(v, max, multiline = false) {
  if (v == null) return '';
  // Об'єкт чи список замість тексту: невірне поле
  if (typeof v === 'object') return null;
  let s = String(v);
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  s = s.trim();
  return s.length > max ? null : s;
}

export function normalizePhone(v) {
  const digits = String(v || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return '+38' + digits;
  if (digits.length === 12 && digits.startsWith('380')) return '+' + digits;
  if (digits.length >= 10 && digits.length <= 15) return '+' + digits;
  return null;
}

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

/**
 * Перевіряє заявку. Повертає { ok: true, data } або { ok: false, error, status }.
 * kind: 'order' (кошик) або 'backcall' (зворотний дзвінок).
 */
export function validate(kind, body, { minFillMs = 2500 } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, status: 400, error: 'bad_body' };
  // Пастка для ботів: приховане поле має бути порожнім, а форму не заповнюють швидше за 2.5 с
  if (body.website) return { ok: false, status: 400, error: 'spam' };
  const elapsed = typeof body.elapsed === 'object' ? NaN : Number(body.elapsed);
  if (!Number.isFinite(elapsed) || elapsed < minFillMs) return { ok: false, status: 400, error: 'too_fast' };

  const name = clean(body.name, LIMITS.name);
  const phone = normalizePhone(clean(body.phone, LIMITS.phone));
  let email = clean(body.email, LIMITS.email);
  if (email === '-') email = '';
  if (!name) return { ok: false, status: 400, error: 'name' };
  if (!phone) return { ok: false, status: 400, error: 'phone' };
  if (email === null || (email && !EMAIL_RE.test(email))) return { ok: false, status: 400, error: 'email' };
  const message = clean(body.message, LIMITS.message, true);
  if (message === null) return { ok: false, status: 400, error: 'message' };

  if (kind === 'backcall') {
    if (!message) return { ok: false, status: 400, error: 'message' };
    return { ok: true, data: { name, phone, email, message } };
  }

  if (kind === 'order') {
    const orderId = clean(body.orderId, LIMITS.orderId);
    if (!orderId || !/^[\w-]+$/.test(orderId)) return { ok: false, status: 400, error: 'orderId' };
    const items = Array.isArray(body.items) ? body.items : null;
    if (!items || !items.length || items.length > 50) return { ok: false, status: 400, error: 'items' };
    const list = [];
    for (const it of items) {
      const title = clean(it?.name, 300);
      if (typeof it?.qty === 'object' || (it?.price != null && typeof it.price === 'object')) return { ok: false, status: 400, error: 'items' };
      const qty = Number(it?.qty);
      const price = Number(it?.price ?? 0);
      const code = clean(it?.code ?? '', 40);
      if (!title || code === null || !Number.isInteger(qty) || qty < 1 || qty > 999 || !Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
        return { ok: false, status: 400, error: 'items' };
      }
      list.push({ name: title, qty, price: Math.round(price), code });
    }
    if (list.map((i) => i.name).join('').length > LIMITS.products) return { ok: false, status: 400, error: 'items' };
    return { ok: true, data: { orderId, name, phone, email, message, items: list } };
  }
  return { ok: false, status: 404, error: 'kind' };
}

export const fmt = (n) => new Intl.NumberFormat('uk-UA').format(n).replace(/ /g, ' ') + ' грн';

export const SITE_TAG = /^\[Сайт: [^\]\n]{1,40}\]/;

/** Ціна з каталогу сайту для позиції (prices.json): код товару або монтаж (позиція без коду з назвою "...монтаж..."). */
function catalogPrice(item, prices) {
  if (!prices) return undefined;
  if (item.code) return prices.items?.[item.code] ?? null;
  if (/монтаж/i.test(item.name) && prices.install) return prices.install;
  return undefined;
}

export const orderTotal = (d) => d.items.reduce((s, i) => s + i.price * i.qty, 0);

/** Рядки з товарами замовлення і застереженнями про ціну (спільні для листа і Telegram). */
export function itemLines(d, prices = null) {
  const lines = [];
  d.items.forEach((i, n) => {
    lines.push(`${n + 1}. ${i.name}${i.code ? ` (код ${i.code})` : ''}`);
    lines.push(`   ${i.qty} шт. × ${i.price ? fmt(i.price) : 'ціну уточнити'} = ${i.price ? fmt(i.price * i.qty) : '-'}`);
    const now = catalogPrice(i, prices);
    if (now === null) lines.push('   УВАГА: товару з цим кодом немає в каталозі сайту, перевірте ціну');
    else if (now !== undefined && now > 0 && now !== i.price) lines.push(`   УВАГА: на сайті зараз ${fmt(now)}, перевірте ціну`);
  });
  return lines;
}

/**
 * Тема і текст листа для менеджера. label: позначка сайту, наприклад "[Сайт: Тернопіль]";
 * якщо не задана, береться з початку повідомлення (тернопільська копія на GitHub Pages шле через львівський сервіс).
 * prices: { install, items: { код: грн } } з prices.json сайту. Ціни приходять з браузера, тож розбіжності позначаються.
 */
export function compose(kind, d, { label = '', site = '', prices = null } = {}) {
  if (!label) label = (d.message || '').match(SITE_TAG)?.[0] || '';
  const pre = label ? `${label} ` : '';
  const lines = [];
  let subject;
  if (kind === 'order') {
    subject = `${pre}Нове замовлення №${d.orderId}`;
    lines.push(`Нове замовлення №${d.orderId}`, '', ...itemLines(d, prices));
    lines.push('', `Разом: ${fmt(orderTotal(d))}`);
  } else {
    subject = `${pre}Запит на дзвінок: ${d.name}`;
    lines.push('Запит на зворотний дзвінок');
  }
  lines.push('', `Ім'я: ${d.name}`, `Телефон: ${d.phone}`, `Email: ${d.email || '-'}`);
  if (d.message) lines.push('', kind === 'order' ? 'Коментар:' : 'Повідомлення:', d.message);
  if (label && !(d.message || '').includes(label)) lines.push('', label);
  if (site) lines.push('', `Надіслано з ${site}`);
  return { subject, text: lines.join('\n') + '\n' };
}

/**
 * Ключ відвідувача для лімітів. IPv6 рахуємо за мережею /64: її цілком отримує один абонент,
 * інакше ліміт обходився б зміною адреси в межах своєї мережі.
 */
export function clientKey(ip) {
  const s = String(ip || '').toLowerCase().split('%')[0];
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) return v4[1];
  if (!s.includes(':')) return s;
  const [head, tail] = s.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** Обмеження частоти: не більше max заявок за windowMs з однієї IP і maxTotal від усіх разом. */
export function rateLimiter({ max = 5, windowMs = 10 * 60_000, maxTotal = 60, totalWindowMs = 60 * 60_000, now = () => Date.now() } = {}) {
  const hits = new Map();
  let total = [];
  return function allow(addr) {
    const ip = clientKey(addr);
    const t = now();
    total = total.filter((x) => t - x < totalWindowMs);
    const mine = (hits.get(ip) || []).filter((x) => t - x < windowMs);
    if (mine.length >= max || total.length >= maxTotal) { hits.set(ip, mine); return false; }
    mine.push(t);
    total.push(t);
    hits.set(ip, mine);
    if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((x) => t - x < windowMs)) hits.delete(k);
    return true;
  };
}
