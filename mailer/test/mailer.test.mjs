import http from 'node:http';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SMTPServer } from 'smtp-server';
import { createServer, loadConfig, pricesLoader } from '../server.mjs';
import { writeFileSync, mkdtempSync, utimesSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate, compose, rateLimiter, clientKey } from '../lib.mjs';

const inbox = [];
let smtp, app, base;
const ordersFile = join(mkdtempSync(join(tmpdir(), 'orders-')), 'orders.jsonl');

before(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onAuth: (a, s, cb) => (a.username === 'shop' && a.password === 'secret' ? cb(null, { user: 'shop' }) : cb(new Error('bad auth'))),
    onData(stream, session, cb) {
      let raw = '';
      stream.on('data', (d) => (raw += d));
      stream.on('end', () => { inbox.push({ raw, to: session.envelope.rcptTo.map((r) => r.address), from: session.envelope.mailFrom.address }); cb(); });
    },
  });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
  const c = loadConfig({
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.server.address().port), SMTP_SECURE: 'false',
    SMTP_USER: 'shop', SMTP_PASS: 'secret',
    MAIL_FROM: 'Сайт <site@example.com>', MAIL_TO: 'manager@example.com',
    SITE_URL: 'https://shop.example', ALLOWED_ORIGINS: 'https://victorklioba.github.io', SITE_LABEL: '',
    RATE_MAX: '3', ORDERS_FILE: ordersFile,
  });
  c.smtp.ignoreTLS = true;
  app = createServer(c);
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app.close(); smtp.close(); });

const post = (kind, body, { origin = 'https://shop.example', ip = '1.1.1.1' } = {}) =>
  fetch(`${base}/api/mail/${kind}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Real-IP': ip }, body: JSON.stringify(body) });

const order = { orderId: 'a1b2c3', name: 'Олена', phone: '067 123 45 67', email: 'olena@example.com', message: 'Подзвоніть після 18', elapsed: 9000,
  items: [{ name: 'Кондиціонер CH-S09', code: '4512', qty: 2, price: 21000 }, { name: 'Монтаж', code: '', qty: 1, price: 8500 }] };

test('замовлення доходить листом з усіма даними', async () => {
  const r = await post('order', order);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { success: true });
  const m = inbox.at(-1);
  assert.deepEqual(m.to, ['manager@example.com']);
  assert.equal(m.from, 'site@example.com');
  const raw = Buffer.from(m.raw).toString();
  assert.match(raw, /Reply-To: olena@example.com/);
  assert.match(raw, /Subject: =\?UTF-8\?/);
});

test('текст листа', () => {
  const v = validate('order', order);
  const { subject, text } = compose('order', v.data, { label: '[Сайт: Тернопіль]' });
  assert.equal(subject, '[Сайт: Тернопіль] Нове замовлення №a1b2c3');
  assert.match(text, /1\. Кондиціонер CH-S09 \(код 4512\)/);
  assert.match(text, /2 шт\. × 21 000 грн = 42 000 грн/);
  assert.match(text, /Разом: 50 500 грн/);
  assert.match(text, /Телефон: \+380671234567/);
  assert.doesNotMatch(text, /[–—]/);
});

test('зворотний дзвінок', async () => {
  const r = await post('backcall', { name: 'Іван', phone: '+380 98 109 49 39', email: '-', message: 'Потрібна консультація', elapsed: 5000 }, { origin: 'https://victorklioba.github.io', ip: '2.2.2.2' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://victorklioba.github.io');
  assert.match(inbox.at(-1).raw, /Content-Type: text\/plain/);
  assert.doesNotMatch(inbox.at(-1).raw, /^Reply-To:/m);
});

test('чужий сайт, бот і сміття відхиляються', async () => {
  const n = inbox.length;
  assert.equal((await post('order', order, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('order', { ...order, website: 'http://spam' })).status, 400);
  assert.equal((await post('order', { ...order, elapsed: 100 })).status, 400);
  assert.equal((await post('order', { ...order, phone: '123' })).status, 400);
  assert.equal((await post('order', { ...order, items: [] })).status, 400);
  assert.equal((await post('order', { ...order, name: 'x'.repeat(500) })).status, 400);
  assert.equal((await post('backcall', { ...order, message: '' })).status, 400);
  assert.equal((await post('other', order)).status, 404);
  const big = await fetch(`${base}/api/mail/order`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://shop.example' }, body: 'x'.repeat(40000) }).catch(() => ({ status: 413 }));
  assert.equal(big.status, 413);
  assert.equal(inbox.length, n);
});

test('заголовки не можна підмінити через ім\'я', async () => {
  const r = await post('backcall', { name: 'A\r\nBcc: victim@example.com', phone: '0671234567', message: 'hi', elapsed: 5000 }, { ip: '3.3.3.3' });
  assert.equal(r.status, 200);
  const raw = inbox.at(-1).raw;
  assert.doesNotMatch(raw, /^Bcc:/m);
  assert.deepEqual(inbox.at(-1).to, ['manager@example.com']);
});

test('ліміт частоти з однієї IP', async () => {
  const ip = '9.9.9.9';
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await post('backcall', { name: 'Б', phone: '0671234567', message: 'тест', elapsed: 5000 }, { ip })).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
});

test('ліміт для всіх разом', () => {
  let t = 0;
  const allow = rateLimiter({ max: 100, maxTotal: 2, now: () => t });
  assert.equal(allow('a'), true);
  assert.equal(allow('b'), true);
  assert.equal(allow('c'), false);
  t += 61 * 60_000;
  assert.equal(allow('c'), true);
});

test('preflight і health', async () => {
  const o = await fetch(`${base}/api/mail/order`, { method: 'OPTIONS', headers: { Origin: 'https://victorklioba.github.io' } });
  assert.equal(o.status, 204);
  const h = await (await fetch(`${base}/api/mail/health`)).json();
  assert.deepEqual(h, { ok: true, configured: true, telegram: false });
});

test('без SMTP відповідає 503', async () => {
  const s = createServer(loadConfig({ SITE_URL: 'https://shop.example' }));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/mail/backcall`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://shop.example' }, body: '{}' });
  assert.equal(r.status, 503);
  s.close();
});

test('звірка цін з каталогом сайту позначає розбіжності', () => {
  const prices = { install: 8500, items: { 4512: 21000, 777: 15000 } };
  const items = [
    { name: 'Кондиціонер CH-S09', code: '4512', qty: 1, price: 21000 },
    { name: 'Кондиціонер дешевше', code: '777', qty: 1, price: 100 },
    { name: 'Невідомий', code: '999', qty: 1, price: 5000 },
    { name: 'Стандартний монтаж: CH-S09', code: '', qty: 1, price: 1 },
  ];
  const { text } = compose('order', { orderId: 'x1', name: 'А', phone: '+380671234567', email: '', message: '', items }, { prices });
  assert.equal((text.match(/УВАГА/g) || []).length, 3);
  assert.match(text, /на сайті зараз 15 000 грн/);
  assert.match(text, /на сайті зараз 8 500 грн/);
  assert.match(text, /немає в каталозі/);
  const plain = compose('order', { orderId: 'x1', name: 'А', phone: '+380671234567', email: '', message: '', items }, {});
  assert.doesNotMatch(plain.text, /УВАГА/);
});

test('позначка сайту з повідомлення потрапляє в тему, якщо SITE_LABEL порожній', () => {
  const d = { name: 'Іван', phone: '+380671234567', email: '', message: '[Сайт: Тернопіль]\nПередзвоніть' };
  assert.match(compose('backcall', d).subject, /^\[Сайт: Тернопіль\] Запит на дзвінок/);
  assert.match(compose('backcall', { ...d, message: 'Просто текст [Сайт: X]' }).subject, /^Запит на дзвінок/);
  assert.match(compose('backcall', d, { label: '[Сайт: Львів]' }).subject, /^\[Сайт: Львів\] /);
});

test('prices.json перечитується після нової збірки, без файлу звірки немає', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'prices-')), 'prices.json');
  const load = pricesLoader(f);
  assert.equal(load(), null);
  writeFileSync(f, JSON.stringify({ install: 8500, items: { 1: 100 } }));
  assert.equal(load().items[1], 100);
  writeFileSync(f, JSON.stringify({ install: 8500, items: { 1: 200 } }));
  utimesSync(f, new Date(), new Date(Date.now() + 5000));
  assert.equal(load().items[1], 200);
  assert.equal(pricesLoader('')(), null);
});

test('кожна заявка записується в журнал для адмінки', async () => {
  const lines = readFileSync(ordersFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const o = lines.find((x) => x.kind === 'order' && x.orderId === 'a1b2c3');
  assert.ok(o, 'замовлення є в журналі');
  assert.equal(o.mail, 'sent');
  assert.equal(o.phone, '+380671234567');
  assert.equal(o.total, 2 * 21000 + 8500);
  assert.equal(o.items.length, 2);
  assert.ok(lines.some((x) => x.kind === 'backcall'));
  assert.equal(new Set(lines.map((x) => x.id)).size, lines.length, 'id унікальні');
});

test('невірні запити отримують 400, а сервіс працює далі', async () => {
  const sent = [];
  const s = createServer(loadConfig({ SITE_URL: 'https://shop.example', SMTP_HOST: 'x', MAIL_FROM: 'a@shop.example', MAIL_TO: 'b@shop.example', RATE_MAX: '50' }), { sendMail: async (m) => { sent.push(m); } });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  const raw = (method, path, parts = []) => new Promise((resolve, reject) => {
    const q = http.request({ port, host: '127.0.0.1', method, path, headers: { 'Content-Type': 'application/json', Origin: 'https://shop.example' } }, (r) => { r.resume(); r.on('end', () => resolve(r.statusCode)); });
    q.on('error', reject);
    q.setTimeout(3000, () => q.destroy(new Error('немає відповіді')));
    (async () => { for (const p of parts) { q.write(p); await new Promise((r) => setTimeout(r, 50)); } q.end(); })();
  });
  try {
    assert.equal(await raw('GET', '//:/x'), 400);
    const bad = { toString: 1, valueOf: 1 };
    const ok = { elapsed: 9999, name: 'Їжак', phone: '0671234567', message: 'Передзвоніть' };
    for (const f of ['elapsed', 'name', 'phone', 'email', 'message']) {
      assert.equal(await raw('POST', '/api/mail/backcall', [JSON.stringify({ ...ok, [f]: bad })]), 400, f);
    }
    const item = { name: 'CH-S09', code: '1', qty: 1, price: 100 };
    for (const f of ['name', 'code', 'qty', 'price']) {
      assert.equal(await raw('POST', '/api/mail/order', [JSON.stringify({ ...ok, orderId: 'a1', items: [{ ...item, [f]: bad }] })]), 400, f);
    }
    assert.equal(await raw('POST', '/api/mail/order', [JSON.stringify({ ...ok, orderId: 'a1', items: [{ ...item, price: 1e300 }] })]), 400);
    for (const body of ['null', '[]', '1', '']) assert.equal(await raw('POST', '/api/mail/order', [body]), 400);
    assert.equal(sent.length, 0);
    // Літера, розрізана між двома частинами запиту, не псується
    const buf = Buffer.from(JSON.stringify(ok));
    const cut = buf.indexOf(Buffer.from('Їжак')) + 1;
    assert.equal(await raw('POST', '/api/mail/backcall', [buf.subarray(0, cut), buf.subarray(cut)]), 200);
    assert.match(sent[0].subject, /Їжак/);
  } finally { s.close(); }
});

test('ліміт: IPv6 рахується за мережею /64', () => {
  assert.equal(clientKey('2001:db8:1:2:aaaa::1'), clientKey('2001:0db8:0001:0002:ffff:1:2:3'));
  assert.notEqual(clientKey('2001:db8:1:2::1'), clientKey('2001:db8:1:3::1'));
  assert.equal(clientKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(clientKey('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(clientKey('1.2.3.4'), '1.2.3.4');
  const allow = rateLimiter({ max: 2 });
  assert.deepEqual([1, 2, 3].map((n) => allow(`2001:db8:1:2::${n}`)), [true, true, false]);
  assert.equal(allow('2001:db8:9:9::1'), true);
});
