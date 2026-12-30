// Дублює заявки з сайту в Telegram (група, канал або особистий чат).
// Вмикається, коли в оточенні задано TELEGRAM_BOT_TOKEN і TELEGRAM_CHAT_ID, див. docs/TELEGRAM.md.
// Токен бота не потрапляє ні в журнал, ні в тексти помилок.
import { itemLines, orderTotal, fmt, SITE_TAG } from './lib.mjs';

// Обмеження Telegram 4096 символів, лишаємо запас на позначку про скорочення
const MAX_TEXT = 3900;

/** Місто для першого рядка: з позначки сайту ("[Сайт: Тернопіль]") або з домену. */
export function cityOf(label, site = '') {
  const m = /^\[Сайт: ([^\]\n]+)\]/.exec(label || '');
  if (m) return m[1];
  if (/ternopil/i.test(site)) return 'Тернопіль';
  if (/lviv/i.test(site)) return 'Львів';
  return site.replace(/^https?:\/\//, '') || 'Сайт';
}

/** Текст повідомлення. Контакти йдуть першими, щоб їх було видно в сповіщенні і не зачепило скорочення. */
export function composeTelegram(kind, d, { label = '', site = '', prices = null } = {}) {
  const city = cityOf(label, site);
  const lines = [kind === 'order' ? `🛒 ${city}: замовлення №${d.orderId}` : `📞 ${city}: запит на дзвінок`];
  lines.push('', d.name, d.phone);
  if (d.email) lines.push(d.email);
  if (kind === 'order') lines.push('', `Разом: ${fmt(orderTotal(d))}`, '', ...itemLines(d, prices));
  const message = (d.message || '').replace(SITE_TAG, '').trim();
  if (message) lines.push('', kind === 'order' ? 'Коментар:' : 'Повідомлення:', message);
  const text = lines.join('\n');
  if (text.length <= MAX_TEXT) return text;
  // Не лишаємо половину емодзі на місці розрізу
  return `${text.slice(0, MAX_TEXT).replace(/[\uD800-\uDBFF]$/, '')}\n... скорочено, повний текст у листі та в адмінці`;
}

/** Виклик Bot API. Кидає помилку з описом від Telegram (поля code і parameters), без токена в тексті. */
export async function callApi(tg, method, payload = {}, timeoutMs = tg.timeoutMs) {
  let r, body;
  try {
    r = await fetch(`${tg.api}/bot${tg.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    body = await r.json();
  } catch (e) {
    const why = e?.cause?.code || e?.name || 'network';
    throw Object.assign(new Error(`${method}: немає зв'язку з Telegram (${why})`), { code: r?.status || 0 });
  }
  if (!body?.ok) {
    const text = String(body?.description || `HTTP ${r.status}`).replaceAll(tg.token, '***');
    throw Object.assign(new Error(`${method}: ${text}`), { code: body?.error_code || r.status, parameters: body?.parameters });
  }
  return body.result;
}

export function isTelegramConfigured(tg) {
  return Boolean(tg?.token && tg.chats.length);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Відправник: send(text) повертає true, якщо повідомлення отримав хоч один чат. Помилок не кидає. */
export function createTelegram(tg) {
  const chats = [...tg.chats];

  async function sendTo(i, text) {
    for (let attempt = 1; ; attempt++) {
      try {
        await callApi(tg, 'sendMessage', { chat_id: chats[i], text, link_preview_options: { is_disabled: true } });
        return true;
      } catch (e) {
        console.error(`telegram error (чат ${chats[i]}, спроба ${attempt}): ${e.message}`);
        if (attempt >= 2) return false;
        const moved = e.parameters?.migrate_to_chat_id;
        const retryAfter = Number(e.parameters?.retry_after || 0);
        if (moved) {
          // Група стала супергрупою і отримала новий id: далі шлемо туди
          console.error(`telegram: група має новий id ${moved}, онови TELEGRAM_CHAT_ID`);
          chats[i] = String(moved);
        } else if (e.code === 429 && retryAfter <= 10) {
          await wait(retryAfter * 1000);
        } else if (e.code === 0 || e.code >= 500) {
          await wait(tg.retryMs);
        } else return false; // невірний токен, id чи права: повтор не допоможе
      }
    }
  }

  return { send: async (text) => (await Promise.all(chats.map((_, i) => sendTo(i, text)))).includes(true) };
}

/** Чати, у яких бота бачили за останню добу: [{ id, type, title }]. Для пошуку TELEGRAM_CHAT_ID. */
export async function listChats(tg) {
  const updates = await callApi(tg, 'getUpdates', { timeout: 0, allowed_updates: ['message', 'channel_post', 'my_chat_member'] });
  const found = new Map();
  for (const u of updates) {
    const src = u.message || u.channel_post || u.my_chat_member;
    if (!src?.chat) continue;
    const { id, type, title, first_name: first, username } = src.chat;
    const gone = src.migrate_to_chat_id || ['left', 'kicked'].includes(u.my_chat_member?.new_chat_member?.status);
    if (gone) found.delete(id);
    else found.set(id, { id, type, title: title || first || username || '' });
  }
  return [...found.values()];
}
