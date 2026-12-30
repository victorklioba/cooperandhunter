// Поштовий сервіс сайту: приймає заявки з форм (замовлення, зворотний дзвінок)
// і надсилає їх листом через SMTP та, якщо налаштовано, повідомленням у Telegram. Слухає лише 127.0.0.1, ззовні до нього веде nginx (/api/mail/).
//
// Налаштування в оточенні (на VPS: /etc/cooperandhunter-mail.env, див. deploy/mail.env.example):
//   SMTP_HOST, SMTP_PORT (465 або 587), SMTP_SECURE (true для 465), SMTP_USER, SMTP_PASS,
//   MAIL_FROM, MAIL_TO (кілька адрес через кому), SITE_URL, ALLOWED_ORIGINS, SITE_LABEL, PORT
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (кілька чатів через кому): дублювання заявок у Telegram, docs/TELEGRAM.md
//   ORDERS_FILE  журнал заявок (JSONL) для адмінки; systemd задає /var/lib/<сайт>-mailer/orders.jsonl
import http from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { validate, compose, rateLimiter, orderTotal, SITE_TAG } from './lib.mjs';
import { cityOf, composeTelegram, createTelegram, isTelegramConfigured, listChats } from './telegram.mjs';

const labelOf = (label, d) => label || (d.message || '').match(SITE_TAG)?.[0] || '';

const MAX_BODY = 32 * 1024;

export function loadConfig(env = process.env) {
  const site = (env.SITE_URL || 'https://cooperandhunter.lviv.ua').replace(/\/$/, '');
  const origins = new Set();
  const addOrigin = (u) => { try { origins.add(new URL(u).origin); } catch { /* пропускаємо */ } };
  addOrigin(site);
  try { const u = new URL(site); if (!u.hostname.startsWith('www.')) addOrigin(`${u.protocol}//www.${u.host}`); } catch { /* */ }
  (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean).forEach(addOrigin);
  const port = Number(env.SMTP_PORT || 465);
  return {
    port: Number(env.PORT || 8787),
    host: env.HOST || '127.0.0.1',
    site,
    origins,
    label: env.SITE_LABEL || '',
    from: env.MAIL_FROM || env.SMTP_USER || '',
    to: env.MAIL_TO || '',
    smtp: {
      host: env.SMTP_HOST || '',
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS || '' } : undefined,
      // Без перевірки сертифіката лише якщо явно попросили (самопідписаний сертифікат на своєму сервері)
      tls: env.SMTP_TLS_INSECURE === 'true' ? { rejectUnauthorized: false } : undefined,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    },
    telegram: {
      token: (env.TELEGRAM_BOT_TOKEN || '').trim(),
      chats: (env.TELEGRAM_CHAT_ID || '').split(',').map((s) => s.trim()).filter(Boolean),
      api: (env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/$/, ''),
      timeoutMs: 8000,
      retryMs: 1500,
    },
    rate: { max: Number(env.RATE_MAX || 5), maxTotal: Number(env.RATE_MAX_TOTAL || 60) },
    // prices.json зібраного сайту: звірка цін у листі (systemd задає шлях до /var/www/.../current/prices.json)
    pricesFile: env.PRICES_FILE || '',
    ordersFile: env.ORDERS_FILE || '',
  };
}

/**
 * Дописує заявку в журнал (один JSON на рядок). Журнал читає адмінка (вкладка «Замовлення»),
 * тож заявка не губиться, навіть якщо лист не дійшов. Помилка запису не зриває відправку.
 */
export async function logOrder(file, kind, d, { label = '', mail = 'sent', subject = '' } = {}) {
  if (!file) return;
  const total = kind === 'order' ? orderTotal(d) : 0;
  const rec = {
    id: kind === 'order' ? `${d.orderId}-${randomUUID().slice(0, 4)}` : randomUUID().slice(0, 13),
    at: new Date().toISOString(), kind, label, subject, mail,
    orderId: d.orderId || '', name: d.name, phone: d.phone, email: d.email || '', message: d.message || '',
    ...(kind === 'order' ? { items: d.items, total } : {}),
  };
  try {
    await appendFile(file, JSON.stringify(rec) + '\n', { mode: 0o640 });
  } catch (e) {
    console.error(`orders log: ${e?.code || e?.message || e}`);
  }
}

/** Читає prices.json, перечитує лише після зміни файлу (нова збірка сайту). Без файлу звірки немає. */
export function pricesLoader(file) {
  let cache = null, mtime = 0;
  return function load() {
    if (!file) return null;
    try {
      const m = statSync(file).mtimeMs;
      if (m !== mtime) { cache = JSON.parse(readFileSync(file, 'utf8')); mtime = m; }
      return cache;
    } catch (e) {
      console.error(`prices: ${e?.code || e?.message || e}`);
      return null;
    }
  };
}

export function isConfigured(c) {
  return Boolean(c.smtp.host && c.from && c.to);
}

export function createServer(c = loadConfig(), transport = isConfigured(c) ? nodemailer.createTransport(c.smtp) : null) {
  const allow = rateLimiter(c.rate);
  const prices = pricesLoader(c.pricesFile);
  const telegram = isTelegramConfigured(c.telegram) ? createTelegram(c.telegram) : null;
  // Відправки, що ще тривають після відповіді покупцю: зупинка сервісу чекає на них
  const pending = new Set();

  async function handle(req, res) {
    const origin = req.headers.origin;
    const send = (status, body) => {
      const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
      if (origin && c.origins.has(origin)) h['Access-Control-Allow-Origin'] = origin;
      res.writeHead(status, h);
      res.end(JSON.stringify(body));
    };

    const url = new URL(req.url || '/', 'http://localhost');
    const path = url.pathname.replace(/\/+$/, '');

    if (path === '/api/mail/health' && req.method === 'GET') {
      return send(200, { ok: true, configured: Boolean(transport), telegram: Boolean(telegram) });
    }
    const m = path.match(/^\/api\/mail\/(order|backcall)$/);
    if (!m) return send(404, { success: false, error: 'not_found' });

    if (req.method === 'OPTIONS') {
      if (!origin || !c.origins.has(origin)) return send(403, { success: false, error: 'origin' });
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      });
      return res.end();
    }
    if (req.method !== 'POST') return send(405, { success: false, error: 'method' });
    // Браузер завжди додає Origin до POST через fetch; заявки з чужих сайтів відхиляємо
    if (!origin || !c.origins.has(origin)) return send(403, { success: false, error: 'origin' });
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(415, { success: false, error: 'content_type' });
    if (!transport && !telegram) return send(503, { success: false, error: 'not_configured' });

    // Збираємо байти, а не рядки: кирилична літера може прийти розрізаною між частинами запиту
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) return send(413, { success: false, error: 'too_large' });
        chunks.push(chunk);
      }
    } catch { return send(400, { success: false, error: 'bad_body' }); }

    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { success: false, error: 'bad_json' }); }

    const kind = m[1];
    const v = validate(kind, body);
    if (!v.ok) return send(v.status, { success: false, error: v.error });

    // IP відвідувача передає nginx (з урахуванням Cloudflare)
    const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
    if (!allow(ip)) return send(429, { success: false, error: 'rate_limited' });

    const d = v.data;
    const label = labelOf(c.label, d);
    const opts = { label: c.label, site: c.site, prices: prices() };
    const { subject, text } = compose(kind, d, opts);

    // Лист і Telegram незалежні: збій одного каналу не зупиняє інший
    const mailing = sendMail(kind, d, subject, text).then(async (ok) => {
      await logOrder(c.ordersFile, kind, d, { label, subject, mail: ok ? 'sent' : 'error' });
      return ok;
    });
    const chatting = telegram
      ? telegram.send(composeTelegram(kind, d, { ...opts, label })).catch((e) => { console.error(`telegram error: ${e?.message || e}`); return false; })
      : Promise.resolve(false);
    const all = Promise.all([mailing, chatting]);
    pending.add(all);
    all.finally(() => pending.delete(all));

    // Заявку прийнято, щойно її отримав хоч один канал. Помилка покупцю лише коли не спрацював жоден
    const accepted = await Promise.any([mailing, chatting].map((p) => p.then((ok) => ok || Promise.reject(new Error('failed'))))).catch(() => false);
    return accepted ? send(200, { success: true }) : send(502, { success: false, error: 'smtp' });
  }

  async function sendMail(kind, d, subject, text) {
    if (!transport) return false;
    try {
      await transport.sendMail({ from: c.from, to: c.to, subject, text, replyTo: d.email || undefined });
      console.log(`sent ${kind}${d.orderId ? ' ' + d.orderId : ''}`);
      return true;
    } catch (e) {
      console.error(`smtp error (${kind}): ${e?.code || ''} ${e?.message || e}`);
      return false;
    }
  }

  const server = http.createServer((req, res) => {
    // Помилка в одному запиті не має зупиняти сервіс: відповідаємо 400 і працюємо далі
    handle(req, res).catch((e) => {
      console.error(`request error: ${e?.message || e}`);
      if (res.headersSent) return res.end();
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, error: 'bad_request' }));
    });
  });
  server.settled = () => Promise.all(pending);
  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = loadConfig();
  // node server.mjs --check        перевірити з'єднання і логін SMTP
  // node server.mjs --test-mail    надіслати пробний лист на MAIL_TO
  // node server.mjs --telegram-chats  показати чати, куди додано бота (потрібен лише TELEGRAM_BOT_TOKEN)
  // node server.mjs --test-telegram   надіслати пробне повідомлення в TELEGRAM_CHAT_ID
  const arg = process.argv[2];
  if (arg === '--telegram-chats') {
    try {
      for (const x of await listChats(c.telegram)) console.log(`${x.id}\t${x.type}\t${x.title.replace(/\s+/g, ' ')}`);
      process.exit(0);
    } catch (e) { console.error(`Telegram помилка: ${e.message}`); process.exit(1); }
  }
  if (arg === '--test-telegram') {
    if (!isTelegramConfigured(c.telegram)) { console.error('Не задано TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID'); process.exit(1); }
    const ok = await createTelegram(c.telegram).send(`✅ ${cityOf(c.label, c.site)}: сповіщення про заявки з сайту працюють`);
    console.log(ok ? 'Пробне повідомлення надіслано' : 'Пробне повідомлення не надіслано');
    process.exit(ok ? 0 : 1);
  }
  if (arg === '--check' || arg === '--test-mail') {
    if (!isConfigured(c)) { console.error('Не задано SMTP_HOST, MAIL_FROM або MAIL_TO'); process.exit(1); }
    const t = nodemailer.createTransport(c.smtp);
    try {
      await t.verify();
      console.log(`SMTP OK: ${c.smtp.host}:${c.smtp.port}`);
      if (arg === '--test-mail') {
        await t.sendMail({ from: c.from, to: c.to, subject: `${c.label ? c.label + ' ' : ''}Пробний лист з сайту`, text: `Пошта сайту ${c.site} працює.\n` });
        console.log(`Пробний лист надіслано на ${c.to}`);
      }
      process.exit(0);
    } catch (e) {
      console.error(`SMTP помилка: ${e?.code || ''} ${e?.message || e}`);
      process.exit(1);
    }
  }
  if (!isConfigured(c)) console.warn('SMTP не налаштовано (SMTP_HOST, MAIL_FROM, MAIL_TO): листи не надсилаються.');
  const server = createServer(c);
  server.requestTimeout = 20_000;
  server.listen(c.port, c.host, () => console.log(`mailer слухає ${c.host}:${c.port}, отримувачі: ${c.to || '-'}, Telegram: ${isTelegramConfigured(c.telegram) ? 'увімкнено' : 'вимкнено'}`));
  const stop = () => server.close(() => server.settled().finally(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
