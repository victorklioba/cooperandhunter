// Журнал заявок: mailer кожного сайту дописує кожне замовлення і дзвінок у JSONL-файл
// (/var/lib/<сайт>-mailer/orders.jsonl), адмінка їх читає. Статус обробки зберігається
// окремо у файлі адмінки, бо файли заявок належать іншим сервісам. Дані лише на VPS, не в git.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { ValidationError } from './catalog.mjs';

export const STATUSES = { new: 'Нова', work: 'В роботі', done: 'Опрацьована', cancel: 'Скасована' };
const MAX_READ = 20 * 1024 * 1024;

/** ORDERS_FILES: сайт:шлях через кому */
export function parseOrderFiles(v) {
  return String(v || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    return { site: s.slice(0, i), path: s.slice(i + 1) };
  }).filter((f) => f.site && f.path);
}

async function readLines(path) {
  let raw;
  try { raw = await readFile(path); } catch (e) {
    if (e.code === 'ENOENT') return { lines: [], error: null };
    return { lines: [], error: e.code === 'EACCES' ? 'немає доступу до файлу' : e.message };
  }
  // Великий файл: читаємо лише кінець
  const text = raw.subarray(Math.max(0, raw.length - MAX_READ)).toString('utf8');
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* обірваний рядок */ }
  }
  return { lines: out, error: null };
}

export function createOrders({ files, statusFile, limit = 1000 }) {
  let queue = Promise.resolve();
  const lock = (fn) => { const r = queue.then(fn, fn); queue = r.catch(() => {}); return r; };
  const readStatus = async () => {
    let raw;
    try { raw = await readFile(statusFile, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return {};
      throw e;
    }
    return JSON.parse(raw);
  };

  async function list() {
    const all = [];
    const problems = [];
    // Пошкоджений файл статусів: заявки все одно показуємо, але новим записом його не затираємо (setStatus поверне помилку)
    const status = await readStatus().catch((e) => { problems.push(`статуси заявок: ${e.message}`); return {}; });
    for (const f of files) {
      const { lines, error } = await readLines(f.path);
      if (error) problems.push(`${f.site}: ${error}`);
      for (const o of lines) {
        if (!o || typeof o.id !== 'string') continue;
        const key = `${f.site}:${o.id}`;
        all.push({ ...o, key, site: f.site, status: status[key]?.status || 'new', statusBy: status[key]?.by || '', statusAt: status[key]?.at || '', note: status[key]?.note || '' });
      }
    }
    all.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return { orders: all.slice(0, limit), total: all.length, statuses: STATUSES, problems, configured: files.length > 0 };
  }

  async function setStatus(key, value, note, user) {
    if (typeof key !== 'string' || key.length > 120) throw new ValidationError('Невірна заявка');
    if (!Object.hasOwn(STATUSES, String(value))) throw new ValidationError('Невірний статус');
    const n = String(note ?? '').trim().slice(0, 500);
    return lock(async () => {
      const status = await readStatus();
      status[key] = { status: value, by: user, at: new Date().toISOString(), ...(n ? { note: n } : {}) };
      const tmp = `${statusFile}.tmp`;
      await writeFile(tmp, JSON.stringify(status), { mode: 0o600 });
      await rename(tmp, statusFile);
      return status[key];
    });
  }

  return { list, setStatus };
}
