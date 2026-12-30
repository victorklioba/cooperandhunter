import http from 'node:http';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, loadConfig } from '../server.mjs';
import { validate } from '../lib.mjs';
import { cityOf, composeTelegram, createTelegram, listChats } from '../telegram.mjs';

const TOKEN = '123456789:AAtest_token-abcdefghijklmnopqrstuv';
const calls = [];
let api, tgBase, reply;
const ok = { ok: true, result: {} };

before(async () => {
  api = http.createServer(async (req, res) => {
    let raw = '';
    for await (const x of req) raw += x;
    const call = { path: req.url, body: JSON.parse(raw) };
    calls.push(call);
    const r = await reply(call);
    if (!r) return req.socket.destroy();
    res.writeHead(r.ok ? 200 : r.error_code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(r));
  });
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  tgBase = `http://127.0.0.1:${api.address().port}`;
});
after(() => api.close());
beforeEach(() => { calls.length = 0; reply = () => ok; });

const order = { orderId: 'a1b2c3', name: 'Олена', phone: '067 123 45 67', email: 'olena@example.com', message: 'Після 18', elapsed: 9000,
  items: [{ name: 'Кондиціонер CH-S09', code: '4512', qty: 2, price: 21000 }] };
const conf = (env = {}) => {
  const c = loadConfig({
    SMTP_HOST: 'x', MAIL_FROM: 'a@shop.example', MAIL_TO: 'b@shop.example', SITE_URL: 'https://cooperandhunter.ternopil.ua',
    TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-100500', TELEGRAM_API: tgBase, ...env,
  });
  c.telegram.retryMs = 10;
  return c;
};
const mailOk = { sendMail: async () => {} };
const mailBad = { sendMail: async () => { throw new Error('535 auth failed'); } };

async function postOrder(c, transport) {
  const s = createServer(c, transport);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/mail/order`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://cooperandhunter.ternopil.ua' }, body: JSON.stringify(order) });
  await s.settled();
  s.close();
  return r.status;
}

/** Виконує fn і повертає все, що потрапило в console.error. */
async function errorsOf(fn) {
  const orig = console.error, out = [];
  console.error = (...a) => out.push(a.join(' '));
  try { await fn(); } finally { console.error = orig; }
  return out.join('\n');
}

test('замовлення приходить у Telegram з містом, телефоном і товарами', async () => {
  assert.equal(await postOrder(conf(), mailOk), 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, `/bot${TOKEN}/sendMessage`);
  const { chat_id: chat, text } = calls[0].body;
  assert.equal(chat, '-100500');
  assert.match(text, /^🛒 Тернопіль: замовлення №a1b2c3\n/);
  assert.match(text, /\+380671234567/);
  assert.match(text, /Разом: 42 000 грн/);
  assert.match(text, /Коментар:\nПісля 18/);
  assert.doesNotMatch(text, /[–—]/);
});

test('пошта не працює: заявка йде в Telegram, покупець бачить успіх, у журналі позначка', async () => {
  const ORDERS_FILE = join(mkdtempSync(join(tmpdir(), 'tg-')), 'orders.jsonl');
  await errorsOf(async () => assert.equal(await postOrder(conf({ ORDERS_FILE }), mailBad), 200));
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(readFileSync(ORDERS_FILE, 'utf8')).mail, 'error');
});

test('Telegram не працює: лист іде, покупець бачить успіх, токена в журналі немає', async () => {
  for (const r of [null, { ok: false, error_code: 401, description: `Unauthorized ${TOKEN}` }, { ok: false, error_code: 502, description: 'Bad Gateway' }]) {
    reply = () => r;
    let status;
    const log = await errorsOf(async () => { status = await postOrder(conf(), mailOk); });
    assert.equal(status, 200);
    assert.match(log, /telegram error/);
    assert.ok(!log.includes(TOKEN));
  }
});

test('завислий Telegram не затримує відповідь покупцю', async () => {
  reply = () => new Promise((r) => setTimeout(() => r(ok), 1000));
  const s = createServer(conf(), mailOk);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const t = Date.now();
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/mail/order`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://cooperandhunter.ternopil.ua' }, body: JSON.stringify(order) });
  assert.equal(r.status, 200);
  assert.ok(Date.now() - t < 800);
  await s.settled();
  s.close();
});

test('не працює нічого: покупець бачить помилку', async () => {
  reply = () => ({ ok: false, error_code: 403, description: 'bot was kicked' });
  await errorsOf(async () => assert.equal(await postOrder(conf(), mailBad), 502));
  assert.equal(calls.length, 1, 'без повтору, коли він не допоможе');
});

test('без налаштувань Telegram нічого не надсилається', async () => {
  assert.equal(await postOrder(conf({ TELEGRAM_CHAT_ID: '' }), mailOk), 200);
  assert.equal(await postOrder(conf({ TELEGRAM_BOT_TOKEN: '' }), mailOk), 200);
  assert.equal(calls.length, 0);
});

test('лише Telegram, без SMTP: заявки приймаються', async () => {
  assert.equal(await postOrder(conf({ SMTP_HOST: '' }), null), 200);
  assert.equal(calls.length, 1);
});

test('повтор після збою і після зміни id групи, кілька чатів', async () => {
  const tg = conf({ TELEGRAM_CHAT_ID: '-1, 42' }).telegram;
  const t = createTelegram(tg);
  reply = ({ body }) => (body.chat_id === '-1' ? { ok: false, error_code: 400, description: 'upgraded', parameters: { migrate_to_chat_id: -1001 } } : ok);
  const log = await errorsOf(async () => assert.equal(await t.send('a'), true));
  assert.match(log, /новий id -1001/);
  calls.length = 0;
  assert.equal(await t.send('b'), true);
  assert.deepEqual(calls.map((x) => x.body.chat_id).sort(), ['-1001', '42']);

  let n = 0;
  reply = () => (n++ ? ok : { ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 0 } });
  await errorsOf(async () => assert.equal(await createTelegram(conf().telegram).send('c'), true));
  assert.equal(n, 2);
});

test('місто, дзвінок і скорочення довгого тексту', () => {
  assert.equal(cityOf('[Сайт: Тернопіль]', 'https://cooperandhunter.lviv.ua'), 'Тернопіль');
  assert.equal(cityOf('', 'https://cooperandhunter.lviv.ua'), 'Львів');
  const call = composeTelegram('backcall', { name: 'Іван', phone: '+380671234567', email: '', message: '[Сайт: Тернопіль]\nПередзвоніть' }, { label: '[Сайт: Тернопіль]' });
  assert.equal(call, '📞 Тернопіль: запит на дзвінок\n\nІван\n+380671234567\n\nПовідомлення:\nПередзвоніть');
  const v = validate('order', { ...order, message: '😀'.repeat(1000), items: Array.from({ length: 50 }, () => ({ name: 'Т'.repeat(79), code: '1', qty: 1, price: 1 })) });
  assert.ok(v.ok);
  const long = composeTelegram('order', v.data, { site: 'https://cooperandhunter.lviv.ua' });
  assert.ok(long.length <= 4096);
  assert.match(long, /\+380671234567/);
  assert.match(long, /скорочено/);
});

test('пошук id чату: групи, канали, без чатів, звідки бота прибрали', async () => {
  reply = () => ({ ok: true, result: [
    { my_chat_member: { chat: { id: -5, type: 'group', title: 'Стара' }, new_chat_member: { status: 'member' } } },
    { message: { chat: { id: -5, type: 'group', title: 'Стара' }, migrate_to_chat_id: -1005 } },
    { message: { chat: { id: -1005, type: 'supergroup', title: 'Замовлення' } } },
    { my_chat_member: { chat: { id: -7, type: 'group', title: 'Чужа' }, new_chat_member: { status: 'left' } } },
    { my_chat_member: { chat: { id: -1009, type: 'channel', title: 'Канал' }, new_chat_member: { status: 'administrator' } } },
  ] });
  assert.deepEqual((await listChats(conf().telegram)).map((x) => x.id), [-1005, -1009]);
});

test('команда --test-telegram', async () => {
  const run = () => new Promise((r) => execFile(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url)), '--test-telegram'],
    { env: { ...process.env, TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-1', TELEGRAM_API: tgBase, SITE_URL: 'https://cooperandhunter.lviv.ua' } },
    (e, out, err) => r({ code: e?.code || 0, out: out + err })));
  assert.equal((await run()).code, 0);
  assert.match(calls[0].body.text, /Львів/);
  reply = () => ({ ok: false, error_code: 400, description: 'chat not found' });
  const bad = await run();
  assert.equal(bad.code, 1);
  assert.match(bad.out, /chat not found/);
});
