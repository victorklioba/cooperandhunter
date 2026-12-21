import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { categories } from '../../src/data/categories.mjs';
import { applyChanges, listProducts, nextCode, toJson, FILES, ValidationError } from '../lib/catalog.mjs';
import { hashPassword, verifyPassword, parseUsers, createAuth } from '../lib/auth.mjs';
import { createStore } from '../lib/store.mjs';
import { createServer, loadConfig, decodeImage } from '../server.mjs';
import { parseArticle, serializeArticle, cleanArticle, cleanBanners, cleanServices } from '../lib/content.mjs';
import { createOrders, parseOrderFiles } from '../lib/orders.mjs';

const root = new URL('../../', import.meta.url);
const rawFiles = Object.fromEntries(Object.entries(FILES).map(([k, p]) => [k, readFileSync(new URL(p, root), 'utf8')]));
const fresh = () => ({ catalog: JSON.parse(rawFiles.catalog), heatPumps: JSON.parse(rawFiles.heatPumps), settings: JSON.parse(rawFiles.settings) });

test('файли в репозиторії вже у форматі, який пише адмінка (мінімальні диффи)', () => {
  const d = fresh();
  assert.equal(toJson(d.catalog), rawFiles.catalog);
  assert.equal(toJson(d.heatPumps), rawFiles.heatPumps);
  assert.equal(toJson(d.settings), rawFiles.settings);
});

test('список товарів: усі з обох файлів, ціна в грн за курсом або фіксована', () => {
  const d = fresh();
  const list = listProducts(d, categories);
  const total = Object.values(d.catalog.categories).flatMap((c) => Object.values(c)).flat().length + d.heatPumps.items.length;
  assert.equal(list.length, total);
  assert.equal(new Set(list.map((p) => p.code)).size, total, 'коди унікальні');
  const ac = list.find((p) => !p.local && p.priceUsd > 0);
  assert.equal(ac.uah, Math.round(ac.priceUsd * d.settings.rate));
  const hp = list.find((p) => p.local && p.priceUah > 0);
  assert.equal(hp.uah, hp.priceUah);
});

test('курс, монтаж, ціна, залишок, приховування', () => {
  const d = fresh();
  const [a] = listProducts(d, categories).filter((p) => !p.local);
  const log = applyChanges(d, categories, {
    settings: { rate: 44.5, installPrice: 9000 },
    update: [{ code: a.code, set: { priceUsd: '600', stock: 3, hidden: true } }],
  });
  assert.equal(d.settings.rate, 44.5);
  assert.equal(d.settings.installPrice, 9000);
  const after = listProducts(d, categories).find((p) => p.code === a.code);
  assert.equal(after.priceUsd, 600);
  assert.equal(after.uah, Math.round(600 * 44.5));
  assert.equal(after.hidden, true);
  assert.ok(log.some((l) => l.includes('курс')));
  // показати знову: поле hidden зникає з файлу
  applyChanges(d, categories, { update: [{ code: a.code, set: { hidden: false } }] });
  const item = Object.values(d.catalog.categories).flatMap((c) => Object.values(c)).flat().find((m) => m.code === a.code);
  assert.equal('hidden' in item, false);
});

test('фіксована ціна в грн для кондиціонера і повернення до курсу', () => {
  const d = fresh();
  const [a] = listProducts(d, categories).filter((p) => !p.local && p.priceUsd > 0);
  applyChanges(d, categories, { update: [{ code: a.code, set: { priceUah: 30000 } }] });
  assert.equal(listProducts(d, categories).find((p) => p.code === a.code).uah, 30000);
  applyChanges(d, categories, { update: [{ code: a.code, set: { priceUah: 0 } }] });
  assert.equal(listProducts(d, categories).find((p) => p.code === a.code).uah, Math.round(a.priceUsd * d.settings.rate));
});

test('у теплових насосів не можна задати ціну в $', () => {
  const d = fresh();
  const hp = listProducts(d, categories).find((p) => p.local);
  assert.throws(() => applyChanges(d, categories, { update: [{ code: hp.code, set: { priceUsd: 100 } }] }), ValidationError);
});

test('додавання товару в серію і в теплові насоси, повтор не дублює', () => {
  const d = fresh();
  const code = nextCode(d, categories);
  assert.ok(code >= 700001);
  const changes = {
    add: [
      { code, set: { name: 'CH-S09TEST', category: 'nastinni-kondytsionery', series: 'vital', priceUsd: 500, stock: 2, description: 'Розмір приміщення, м²: 25;', functions: 'Охолодження: так;', image: '/img/site/no-photo.webp' } },
      { code: code + 1, set: { name: 'Тепловий насос TEST', model: 'CH-HPTEST', category: 'teplovi-nasosy', series: 'unitherm-2', priceUah: 150000, stock: 1 } },
    ],
  };
  applyChanges(d, categories, structuredClone(changes));
  applyChanges(d, categories, structuredClone(changes));
  const vital = d.catalog.categories['nastinni-kondytsionery'].vital;
  assert.equal(vital.filter((m) => m.code === code).length, 1);
  const added = vital.find((m) => m.code === code);
  assert.equal(added.category, 'Wall Conditioners');
  assert.equal(added.subcategory, 'Vital');
  const hp = d.heatPumps.items.find((m) => m.code === code + 1);
  assert.equal(hp.series, 'unitherm-2');
  assert.equal(hp.model, 'CH-HPTEST');
  assert.equal(hp.priceUah, 150000);
  assert.equal(nextCode(d, categories), code + 2);
});

test('видалення, перенесення в іншу серію, помилки введення', () => {
  const d = fresh();
  const vital = d.catalog.categories['nastinni-kondytsionery'].vital;
  const first = vital[0];
  const second = vital[1];
  applyChanges(d, categories, { remove: [first.code], update: [{ code: second.code, set: { series: 'veritas' } }] });
  assert.equal(vital.some((m) => m.code === first.code), false);
  assert.ok(d.catalog.categories['nastinni-kondytsionery'].veritas.some((m) => m.code === second.code));
  assert.throws(() => applyChanges(d, categories, { update: [{ code: second.code, set: { priceUsd: -1 } }] }), ValidationError);
  assert.throws(() => applyChanges(d, categories, { update: [{ code: second.code, set: { name: '  ' } }] }), ValidationError);
  assert.throws(() => applyChanges(d, categories, { update: [{ code: second.code, set: { image: '/img/../../etc/passwd.png' } }] }), ValidationError);
  assert.throws(() => applyChanges(d, categories, { update: [{ code: second.code, set: { series: 'nope' } }] }), ValidationError);
  assert.throws(() => applyChanges(d, categories, { update: [{ code: 1, set: { stock: 1 } }] }), ValidationError);
  assert.throws(() => applyChanges(d, categories, { settings: { rate: 0 } }), ValidationError);
});

test('паролі і сесії', () => {
  const hash = hashPassword('very-long-password');
  assert.ok(verifyPassword('very-long-password', hash));
  assert.equal(verifyPassword('wrong', hash), false);
  assert.equal(verifyPassword('x', 'garbage'), false);
  const users = parseUsers(`Viktor:${hash}, bad user:${hash},anna:${hashPassword('another-password-1')}`);
  assert.deepEqual([...users.keys()], ['viktor', 'anna']);
  let now = 0;
  const auth = createAuth({ users, ttlMs: 1000, now: () => now });
  assert.equal(auth.login('viktor', 'wrong', '1.1.1.1'), null);
  const t = auth.login('VIKTOR', 'very-long-password', '1.1.1.1');
  assert.equal(auth.session(t).user, 'viktor');
  now = 2000;
  assert.equal(auth.session(t), null, 'сесія закінчилась');
  for (let i = 0; i < 10; i++) auth.login('viktor', 'wrong', '2.2.2.2');
  assert.equal(auth.allowed('2.2.2.2'), false);
  assert.equal(auth.allowed('3.3.3.3'), true);
});

test('перебір паролів з багатьох IP не закриває вхід для своєї IP', () => {
  const users = parseUsers(`viktor:${hashPassword('very-long-password')}`);
  let now = 0;
  const auth = createAuth({ users, now: () => now });
  assert.ok(auth.login('viktor', 'very-long-password', '1.1.1.1'));
  for (let ip = 0; ip < 60; ip++) auth.login('viktor', 'wrong', `10.0.0.${ip}`);
  assert.equal(auth.allowed('9.9.9.9'), false, 'загальний ліміт для нових IP');
  assert.equal(auth.allowed('1.1.1.1'), true, 'IP, з якої вже входили, пускає');
  for (let i = 0; i < 10; i++) auth.login('viktor', 'wrong', '1.1.1.1');
  assert.equal(auth.allowed('1.1.1.1'), false, 'ліміт на свою IP лишається');
  now = 16 * 60_000;
  assert.equal(auth.allowed('9.9.9.9'), true, 'через 15 хв знову можна');
});

/** GitHub у пам'яті: репозиторій = мапа файлів + історія комітів зі знімками. */
function fakeGitHub(repos, { conflictOnce = false } = {}) {
  const commits = [];
  let conflict = conflictOnce;
  let clock = Date.parse('2026-12-18T10:00:00Z');
  const filesAt = (r, ref) => r.snap?.[ref] ?? r.files;
  return {
    done: commits,
    async head(repo) { return repos[repo].sha; },
    async read(repo, path, ref) { return filesAt(repos[repo], ref)[path] ?? null; },
    async list(repo, dir, ref) {
      const files = filesAt(repos[repo], ref);
      return Object.keys(files).filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/'))
        .map((p) => ({ name: p.slice(dir.length + 1), path: p, type: 'file', sha: `${p}@${files[p].length}:${String(files[p]).slice(0, 40)}` }));
    },
    async commits(repo, branch, path) {
      return (repos[repo].log || []).filter((c) => c.paths.some((p) => p === path || p.startsWith(`${path}/`))).slice().reverse()
        .map((c) => ({ sha: c.sha, message: c.message, title: c.message.split('\n')[0], author: c.author?.name || 'dev', date: c.date }));
    },
    async commitInfo(repo, sha) {
      const c = repos[repo].log.find((x) => x.sha === sha);
      return { sha, title: c.message.split('\n')[0], author: c.author?.name || 'dev', date: c.date, parents: [c.parent], files: c.paths };
    },
    async commit(repo, branch, parent, files, message, author) {
      const r = repos[repo];
      if (conflict) { conflict = false; r.sha += 'x'; throw Object.assign(new Error('not fast forward'), { status: 422 }); }
      if (parent !== r.sha) throw Object.assign(new Error('not fast forward'), { status: 422 });
      r.snap ??= {};
      r.snap[parent] ??= { ...r.files };
      for (const f of files) {
        if (f.content === null) delete r.files[f.path];
        else r.files[f.path] = f.content;
      }
      const sha = createHash('sha1').update(`${parent}${message}${commits.length}`).digest('hex');
      r.sha = sha;
      r.snap[sha] = { ...r.files };
      clock += 60_000;
      (r.log ??= []).push({ sha, parent, message, author, paths: files.map((f) => f.path), date: new Date(clock).toISOString() });
      commits.push({ repo, message, author, paths: files.map((f) => f.path), contents: Object.fromEntries(files.map((f) => [f.path, f.content])) });
      return sha;
    },
  };
}
const ARTICLE = readFileSync(new URL('src/content/articles/chystka-kondytsionera.md', root), 'utf8');
const repoWith = () => ({ sha: 'a', files: {
  ...Object.fromEntries(Object.entries(FILES).map(([k, p]) => [p, rawFiles[k]])),
  'src/data/banners.json': '{\n "items": []\n}\n',
  'src/data/services.json': readFileSync(new URL('src/data/services.json', root), 'utf8'),
  'src/content/articles/chystka-kondytsionera.md': ARTICLE,
} });

test('збереження: коміт в обидва репозиторії, фото, повтор при зміні гілки, сигнал збірки', async () => {
  const repos = { 'o/lviv': repoWith(), 'o/tr': repoWith() };
  const gh = fakeGitHub(repos, { conflictOnce: true });
  const saved = [];
  const store = createStore({
    gh, categories, log: { warn() {} },
    targets: [{ repo: 'o/lviv', name: 'lviv' }, { repo: 'o/tr', name: 'tr' }],
    processImage: async (b) => Buffer.concat([Buffer.from('WEBP'), b]),
    onSaved: (t, sha) => saved.push([t.name, sha]),
  });
  const data = await store.load();
  const code = data.nextCode;
  const r = await store.save({
    settings: { rate: 45, installPrice: 8500 },
    add: [{ code, set: { name: 'CH-NEW', category: 'kanalni-kondytsionery', series: null, priceUsd: 900, stock: 1, image: 'upload:u1' } }],
  }, { u1: Buffer.from('img') }, 'viktor');
  assert.deepEqual(r.results.map((x) => x.site), ['lviv', 'tr']);
  assert.ok(r.results.every((x) => x.sha && !x.error));
  assert.equal(gh.done.length, 2);
  assert.match(gh.done[0].message, /курс 46 → 45/);
  assert.match(gh.done[0].message, /Змінив: viktor/);
  const img = gh.done[0].paths.find((p) => p.startsWith('public/img/p/a/'));
  assert.match(img, new RegExp(`^public/img/p/a/${code}-[0-9a-f]{10}\\.webp$`));
  for (const repo of Object.values(repos)) {
    assert.equal(JSON.parse(repo.files['src/data/settings.json']).rate, 45);
    const duct = JSON.parse(repo.files['src/data/catalog.json']).categories['kanalni-kondytsionery']._all;
    assert.equal(duct.find((m) => m.code === code).image, img.replace(/^public/, ''));
  }
  assert.deepEqual(saved.map((s) => s[0]), ['lviv', 'tr']);
  // Повторне збереження тих самих змін нічого не комітить
  const again = await store.save({ settings: { rate: 45, installPrice: 8500 } }, {}, 'viktor');
  assert.ok(again.results.every((x) => x.unchanged));
  assert.equal(gh.done.length, 2);
});

test('сервер: вхід, захист від CSRF, дані, збереження', async () => {
  const users = parseUsers(`viktor:${hashPassword('very-long-password')}`);
  const repos = { 'o/lviv': repoWith() };
  const store = createStore({ gh: fakeGitHub(repos), categories, targets: [{ repo: 'o/lviv', name: 'lviv' }], processImage: async (b) => b });
  const config = { ...loadConfig({ TARGETS: 'o/lviv', ORIGIN: 'https://shop.test' }), cookieSecure: false };
  const server = createServer(config, { store, auth: createAuth({ users }) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://shop.test', ...headers }, body: JSON.stringify(body) });
  try {
    const page = await fetch(`${base}/admin/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    assert.equal((await fetch(`${base}/admin/api/data`)).status, 401);
    assert.equal((await post('/admin/api/login', { login: 'viktor', password: 'nope' })).status, 401);
    assert.equal((await post('/admin/api/login', { login: 'viktor', password: 'very-long-password' }, { Origin: 'https://evil.test' })).status, 403);
    const ok = await post('/admin/api/login', { login: 'viktor', password: 'very-long-password' });
    assert.equal(ok.status, 200);
    const cookie = ok.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    const sid = cookie.split(';')[0];
    const data = await (await fetch(`${base}/admin/api/data`, { headers: { Cookie: sid } })).json();
    assert.ok(data.products.length > 100);
    assert.equal(data.settings.rate, 46);
    // Без правильного Origin зміни не приймаються навіть із сесією
    assert.equal((await post('/admin/api/save', { changes: {} }, { Cookie: sid, Origin: 'https://evil.test' })).status, 403);
    const bad = await post('/admin/api/save', { changes: { settings: { rate: -5 } } }, { Cookie: sid });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /Курс/);
    const saved = await post('/admin/api/save', { changes: { settings: { rate: 47, installPrice: 8500 } } }, { Cookie: sid });
    assert.equal(saved.status, 200);
    assert.equal(JSON.parse(repos['o/lviv'].files['src/data/settings.json']).rate, 47);
    await post('/admin/api/logout', {}, { Cookie: sid });
    assert.equal((await fetch(`${base}/admin/api/data`, { headers: { Cookie: sid } })).status, 401);
  } finally {
    server.close();
  }
});

test('фото: лише зображення з data URL', () => {
  assert.equal(decodeImage(`data:image/png;base64,${Buffer.from('x').toString('base64')}`).toString(), 'x');
  assert.throws(() => decodeImage('data:text/html;base64,PGI+'), ValidationError);
  assert.throws(() => decodeImage('https://example.com/a.png'), ValidationError);
});

// ---------- вхід через Google ----------
import { createGoogleLogin, parseEmails } from '../lib/google.mjs';

const jwt = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
function fakeGoogle(claimsFor) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const body = new URLSearchParams(opts.body);
    calls.push(Object.fromEntries(body));
    return { ok: true, json: async () => ({ id_token: jwt(claimsFor(body)) }) };
  };
  return { fetchImpl, calls };
}

test('Google: доступ лише зі списку, перевірка state, nonce, aud і PKCE', async () => {
  assert.deepEqual([...parseEmails(' Admin@Gmail.com, bad, b@x.ua ')], ['admin@gmail.com', 'b@x.ua']);
  let email = 'admin@gmail.com';
  let nonce;
  const f = fakeGoogle(() => ({ iss: 'https://accounts.google.com', aud: 'cid', nonce, exp: Date.now() / 1000 + 60, email, email_verified: true }));
  const g = createGoogleLogin({ clientId: 'cid', clientSecret: 'sec', redirectUri: 'https://shop.test/admin/auth/google/callback', emails: parseEmails('admin@gmail.com'), fetchImpl: f.fetchImpl });
  assert.equal(g.enabled, true);
  let s = g.start();
  const u = new URL(s.url);
  nonce = u.searchParams.get('nonce');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('client_id'), 'cid');
  assert.equal(await g.finish({ code: 'c1', state: s.state, cookieState: s.state }), 'admin@gmail.com');
  assert.ok(f.calls[0].code_verifier.length >= 43);
  // state одноразовий і має збігатися з cookie
  await assert.rejects(g.finish({ code: 'c1', state: s.state, cookieState: s.state }), { code: 'expired' });
  s = g.start(); nonce = new URL(s.url).searchParams.get('nonce');
  await assert.rejects(g.finish({ code: 'c', state: s.state, cookieState: 'other' }), { code: 'expired' });
  // чужий email
  s = g.start(); nonce = new URL(s.url).searchParams.get('nonce'); email = 'someone@gmail.com';
  await assert.rejects(g.finish({ code: 'c', state: s.state, cookieState: s.state }), { code: 'denied' });
  // токен з іншим nonce або для іншого клієнта
  s = g.start(); nonce = 'wrong'; email = 'admin@gmail.com';
  await assert.rejects(g.finish({ code: 'c', state: s.state, cookieState: s.state }), { code: 'google' });
  assert.equal(createGoogleLogin({ clientId: 'cid', clientSecret: '', emails: parseEmails('a@b.cc') }).enabled, false);
});

test('сервер: повний вхід через Google, сесія з ім\'ям без домену для комітів', async () => {
  let nonce;
  const f = fakeGoogle(() => ({ iss: 'accounts.google.com', aud: 'cid', nonce, exp: Date.now() / 1000 + 60, email: 'admin@gmail.com', email_verified: true }));
  const google = createGoogleLogin({ clientId: 'cid', clientSecret: 'sec', redirectUri: 'https://shop.test/admin/auth/google/callback', emails: parseEmails('admin@gmail.com'), fetchImpl: f.fetchImpl });
  const repos = { 'o/lviv': repoWith() };
  const gh = fakeGitHub(repos);
  const store = createStore({ gh, categories, targets: [{ repo: 'o/lviv', name: 'lviv' }], processImage: async (b) => b });
  const config = { ...loadConfig({ TARGETS: 'o/lviv', ORIGIN: 'https://shop.test' }), cookieSecure: false };
  const server = createServer(config, { store, auth: createAuth({ users: new Map() }), google });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepEqual(await (await fetch(`${base}/admin/api/methods`)).json(), { google: true, password: false });
    const start = await fetch(`${base}/admin/auth/google`, { redirect: 'manual' });
    assert.equal(start.status, 302);
    const to = new URL(start.headers.get('location'));
    assert.equal(to.host, 'accounts.google.com');
    nonce = to.searchParams.get('nonce');
    const state = to.searchParams.get('state');
    const oauthCookie = start.headers.get('set-cookie').split(';')[0];
    assert.match(start.headers.get('set-cookie'), /SameSite=Lax/);
    // без cookie браузера (чужий вхід) не пускає
    const forged = await fetch(`${base}/admin/auth/google/callback?code=x&state=${state}`, { redirect: 'manual' });
    assert.equal(forged.headers.get('location'), '/admin/?error=expired');

    const start2 = await fetch(`${base}/admin/auth/google`, { redirect: 'manual' });
    const to2 = new URL(start2.headers.get('location'));
    nonce = to2.searchParams.get('nonce');
    const cb = await fetch(`${base}/admin/auth/google/callback?code=x&state=${to2.searchParams.get('state')}`, { redirect: 'manual', headers: { Cookie: start2.headers.get('set-cookie').split(';')[0] } });
    assert.equal(cb.headers.get('location'), '/admin/');
    const sid = cb.headers.getSetCookie().find((c) => c.startsWith('ch_admin=')).split(';')[0];
    assert.equal((await (await fetch(`${base}/admin/api/me`, { headers: { Cookie: sid } })).json()).user, 'admin@gmail.com');
    const saved = await fetch(`${base}/admin/api/save`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://shop.test', Cookie: sid }, body: JSON.stringify({ changes: { settings: { rate: 41, installPrice: 8500 } } }) });
    assert.equal(saved.status, 200);
    assert.match(gh.done[0].message, /Змінив: admin$/);
    assert.doesNotMatch(gh.done[0].message + gh.done[0].author.name, /gmail/);
    // скасування на боці Google
    const cancel = await fetch(`${base}/admin/auth/google/callback?error=access_denied`, { redirect: 'manual', headers: { Cookie: oauthCookie } });
    assert.equal(cancel.headers.get('location'), '/admin/?error=cancelled');
    // пароль вимкнено: вхід за паролем не працює
    const pw = await fetch(`${base}/admin/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://shop.test' }, body: JSON.stringify({ login: 'x', password: 'y' }) });
    assert.equal(pw.status, 401);
  } finally {
    server.close();
  }
});

test('адмінка на двох доменах: Origin і адреса повернення Google за доменом', async () => {
  const google = createGoogleLogin({ clientId: 'cid', clientSecret: 'sec', emails: parseEmails('a@b.cc'), fetchImpl: async () => ({ ok: false }) });
  const store = createStore({ gh: fakeGitHub({ 'o/lviv': repoWith() }), categories, targets: [{ repo: 'o/lviv', name: 'lviv' }], processImage: async (b) => b });
  const config = { ...loadConfig({ TARGETS: 'o/lviv', ORIGIN: 'https://lviv.test, https://tr.test/' }), cookieSecure: false };
  const users = parseUsers(`viktor:${hashPassword('very-long-password')}`);
  const server = createServer(config, { store, auth: createAuth({ users }), google });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // fetch не дає підмінити Host, тому звичайний http.request (так приходить запит від nginx)
    const { request } = await import('node:http');
    const locationFor = (host) => new Promise((resolve, reject) => {
      request(`${base}/admin/auth/google`, { headers: { Host: host } }, (r) => { r.resume(); resolve(r.headers.location); }).on('error', reject).end();
    });
    for (const host of ['lviv.test', 'tr.test']) {
      assert.equal(new URL(await locationFor(host)).searchParams.get('redirect_uri'), `https://${host}/admin/auth/google/callback`);
    }
    const login = (origin) => fetch(`${base}/admin/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ login: 'viktor', password: 'very-long-password' }) });
    assert.equal((await login('https://tr.test')).status, 200);
    assert.equal((await login('https://lviv.test')).status, 200);
    assert.equal((await login('https://evil.test')).status, 403);
  } finally {
    server.close();
  }
});

test('статті: розбір і запис у тому ж форматі, перевірка полів', () => {
  const a = parseArticle(ARTICLE);
  assert.equal(a.data.date, '2026-12-16');
  assert.ok(a.data.title.startsWith('Чистка'));
  // Розібрана і записана назад стаття не змінюється по суті
  const again = parseArticle(serializeArticle(a));
  assert.deepEqual(again, a);
  const ok = { slug: 'nova-stattia', data: { ...a.data, title: "Кондиціонер у дитячій: що важливо", draft: true }, body: '## Розділ\n\nТекст' };
  assert.equal(cleanArticle(ok, categories).data.title, "Кондиціонер у дитячій: що важливо");
  assert.match(serializeArticle(cleanArticle(ok, categories)), /title: 'Кондиціонер у дитячій: що важливо'\n[\s\S]*draft: true\n---\n\n## Розділ/);
  assert.throws(() => cleanArticle({ ...ok, slug: 'Нова стаття' }, categories), /Адреса/);
  assert.throws(() => cleanArticle({ ...ok, data: { ...ok.data, description: 'коротко' } }, categories), /щонайменше 70/);
  assert.throws(() => cleanArticle({ ...ok, data: { ...ok.data, category: 'nastinni-kondytsionery', series: ['nema'] } }, categories), /Немає серії/);
  assert.throws(() => cleanArticle({ ...ok, body: 'текст\n---\nще' }, categories), /---/);
  // Апостроф у заголовку не ламає YAML
  const q = serializeArticle(cleanArticle({ ...ok, data: { ...ok.data, title: "Обслуговування: м'який старт" } }, categories));
  assert.equal(parseArticle(q).data.title, "Обслуговування: м'який старт");
});

test('банери: перевірка посилань, сайтів і дат', () => {
  const [b] = cleanBanners([{ title: ' Знижка на монтаж ', link: '/catalog/', sites: ['ternopil', 'x'], from: '2026-12-01', to: '2026-12-31' }]);
  assert.equal(b.title, 'Знижка на монтаж');
  assert.deepEqual(b.sites, ['ternopil']);
  assert.equal(b.linkText, 'Детальніше');
  assert.ok(b.id);
  assert.throws(() => cleanBanners([{ title: 'x', link: 'javascript:alert(1)' }]), /посилання/);
  assert.throws(() => cleanBanners([{ title: 'x', sites: [] }]), /сайт/);
  assert.throws(() => cleanBanners([{ title: 'x', from: '2026-12-31', to: '2026-12-01' }]), /раніше/);
  assert.throws(() => cleanBanners([{ title: '' }]), /Заповни/);
});

test('статті, банери, історія і відкат в обох репозиторіях', async () => {
  const repos = { 'o/lviv': repoWith(), 'o/tr': repoWith() };
  const gh = fakeGitHub(repos);
  const store = createStore({ gh, categories, targets: [{ repo: 'o/lviv', name: 'lviv' }, { repo: 'o/tr', name: 'tr' }], processImage: async (b) => b, log: { warn() {} } });
  const list = await store.articles();
  assert.equal(list.articles.length, 1);
  assert.ok(list.articles[0].editable);

  const data = { title: 'Як вибрати кондиціонер для спальні', description: 'Тиха робота, потужність і нічний режим: на що дивитися при виборі кондиціонера для спальні, щоб добре спати.', excerpt: 'Коротко про головне.', date: '2026-12-18', image: 'upload:i1', imageAlt: 'Спальня', category: 'nastinni-kondytsionery', series: [], draft: false };
  const r1 = await store.saveArticle({ slug: 'kondytsioner-dlia-spalni', isNew: true, data, body: 'Текст статті.' }, { i1: Buffer.from('img') }, 'andy');
  assert.ok(r1.results.every((x) => x.sha));
  for (const repo of Object.values(repos)) {
    const f = repo.files['src/content/articles/kondytsioner-dlia-spalni.md'];
    assert.match(f, /image: \/img\/articles\/kondytsioner-dlia-spalni-[0-9a-f]{10}\.webp/);
    assert.ok(Object.keys(repo.files).some((p) => p.startsWith('public/img/articles/kondytsioner-dlia-spalni-')));
  }
  await assert.rejects(store.saveArticle({ slug: 'kondytsioner-dlia-spalni', isNew: true, data: { ...data, image: '' }, body: 'x' }, {}, 'andy'), /вже є/);

  const r2 = await store.saveBanners([{ title: 'Монтаж у подарунок', link: '/catalog/', sites: ['lviv'] }], {}, 'andy');
  assert.ok(r2.results.every((x) => x.sha));
  assert.equal(JSON.parse(repos['o/tr'].files['src/data/banners.json']).items[0].title, 'Монтаж у подарунок');
  assert.match(gh.done.at(-1).message, /новий банер «Монтаж у подарунок»/);

  await store.save({ settings: { rate: 44, installPrice: 8500 } }, {}, 'andy');
  await store.save({ settings: { rate: 43, installPrice: 9000 } }, {}, 'viktor');

  const h = await store.history();
  assert.equal(h.items.length, 4);
  assert.equal(h.items[0].who, 'viktor');
  assert.match(h.items[0].title, /курс 44 → 43/);

  // Відкат першої зміни курсу: пізніша зміна тих самих даних теж скасується
  const first = h.items[1];
  const plan = await store.rollbackPlan(first.sha);
  assert.deepEqual(plan.files.map((f) => f.label), ['курс і монтаж']);
  assert.equal(plan.later.length, 1);
  const rb = await store.rollback(first.sha, 'andy');
  assert.ok(rb.results.every((x) => x.sha));
  for (const repo of Object.values(repos)) assert.equal(JSON.parse(repo.files['src/data/settings.json']).rate, 46);
  // Банер і стаття лишилися
  assert.ok(repos['o/lviv'].files['src/content/articles/kondytsioner-dlia-spalni.md']);

  // Відкат нової статті видаляє її з обох сайтів
  const art = (await store.history()).items.find((c) => c.title.includes('нова стаття'));
  await store.rollback(art.sha, 'andy');
  for (const repo of Object.values(repos)) assert.equal(repo.files['src/content/articles/kondytsioner-dlia-spalni.md'], undefined);

  const del = await store.deleteArticle('chystka-kondytsionera', 'andy');
  assert.ok(del.results.every((x) => x.sha));
  assert.equal((await store.articles()).articles.length, 0);
  await assert.rejects(store.rollbackPlan('nope'), /Невірна/);
});

test('журнал заявок: читання з кількох сайтів і статуси', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'orders-'));
  const lviv = join(dir, 'l.jsonl');
  writeFileSync(lviv, `${JSON.stringify({ id: 'a1', at: '2026-12-18T08:00:00Z', kind: 'order', name: 'Олена', phone: '+380671234567', items: [], total: 0 })}\n{обірваний\n`);
  const files = parseOrderFiles(`cooperandhunter:${lviv},cooperandhunter-tr:${join(dir, 'nema.jsonl')}`);
  assert.equal(files.length, 2);
  const orders = createOrders({ files, statusFile: join(dir, 'status.json') });
  let r = await orders.list();
  assert.equal(r.orders.length, 1);
  assert.equal(r.orders[0].status, 'new');
  assert.deepEqual(r.problems, []);
  await orders.setStatus('cooperandhunter:a1', 'done', 'передзвонили', 'andy');
  r = await orders.list();
  assert.equal(r.orders[0].status, 'done');
  assert.equal(r.orders[0].statusBy, 'andy');
  assert.equal(r.orders[0].note, 'передзвонили');
  await assert.rejects(orders.setStatus('cooperandhunter:a1', 'bogus', '', 'andy'), /статус/);
});

test('послуги: перевірка і збереження в обидва репозиторії', async () => {
  const c = cleanServices({ install: { includes: [' 3 метри траси ', ''], extras: [{ title: 'Додатковий метр траси', price: '1 200', unit: 'за метр' }] }, service: [{ title: 'Чистка', price: '' }] });
  assert.deepEqual(c.install.includes, ['3 метри траси']);
  assert.deepEqual(c.install.extras[0], { title: 'Додатковий метр траси', price: 1200, unit: 'за метр' });
  assert.equal(c.service[0].price, 0);
  assert.throws(() => cleanServices({ install: { includes: [] }, service: [{ title: 'x' }] }), /монтаж/);
  assert.throws(() => cleanServices({ install: { includes: ['x'] }, service: [{ title: 'x', price: -5 }] }), /ціна/);
  assert.throws(() => cleanServices({ install: { includes: ['x'] }, service: [{ title: '' }] }), /Заповни/);

  const repos = { 'o/lviv': repoWith(), 'o/tr': repoWith() };
  const gh = fakeGitHub(repos);
  const store = createStore({ gh, categories, targets: [{ repo: 'o/lviv', name: 'lviv' }, { repo: 'o/tr', name: 'tr' }], processImage: async (b) => b, log: { warn() {} } });
  const cur = await store.services();
  assert.ok(cur.supported);
  cur.data.install.extras.push({ title: 'Штробування', price: 500, unit: 'за метр' });
  cur.data.service[0].price = 1500;
  const r = await store.saveServices(cur.data, 'andy');
  assert.ok(r.results.every((x) => x.sha && !x.error));
  for (const repo of Object.values(repos)) {
    const d = JSON.parse(repo.files['src/data/services.json']);
    assert.equal(d.install.extras[0].title, 'Штробування');
    assert.equal(d.service[0].price, 1500);
  }
  assert.match(gh.done.at(-1).message, /додаткові роботи: додано «Штробування»/);
  const h = await store.history();
  assert.ok(h.items.some((x) => /послуги|Штробування/.test(x.title)));
});

test('перейменування товару в адмінці зберігає першу назву для старих адрес', () => {
  const data = { catalog: JSON.parse(rawFiles.catalog), heatPumps: JSON.parse(rawFiles.heatPumps), settings: JSON.parse(rawFiles.settings) };
  const item = Object.values(data.catalog.categories['nastinni-kondytsionery']).flat().find((m) => !m.oldName);
  const first = item.name;
  applyChanges(data, categories, { update: [{ code: item.code, set: { name: 'CH-TEST-1' } }] });
  applyChanges(data, categories, { update: [{ code: item.code, set: { name: 'CH-TEST-2' } }] });
  assert.equal(item.name, 'CH-TEST-2');
  assert.equal(item.oldName, first);
});

test('перебір паролів з однієї мережі IPv6 /64 рахується разом', () => {
  const auth = createAuth({ users: new Map([['anna', hashPassword('correct horse battery')]]) });
  for (let i = 1; i <= 10; i++) {
    assert.equal(auth.allowed(`2001:db8:1:2::${i}`), true);
    assert.equal(auth.login('anna', 'wrong', `2001:db8:1:2::${i}`), null);
  }
  assert.equal(auth.allowed('2001:db8:1:2::99'), false);
  assert.equal(auth.allowed('2001:db8:1:3::1'), true);
});

test('стаття: перенос рядка в полях не ламає файл, код у тексті не проходить', () => {
  const data = { title: 'Як вибрати', description: 'опис '.repeat(20), excerpt: 'Перший рядок\nдругий\r\n---\nтретій', date: '2026-12-21' };
  const a = cleanArticle({ slug: 'yak-vybraty', data, body: 'Текст' }, categories);
  assert.equal(parseArticle(serializeArticle(a)).data.excerpt, 'Перший рядок другий --- третій');
  const body = (b) => () => cleanArticle({ slug: 'yak-vybraty', data, body: b }, categories);
  for (const bad of ['<script>x</script>', '<img src=x onerror=alert(1)>', '<img src="x"onerror=alert(1)>', '[тут](javascript:alert(1))', '[тут](JavaScript&#58;alert(1))', '<iframe srcdoc="x"></iframe>']) {
    assert.throws(body(bad), ValidationError, bad);
  }
  for (const good of ['**Жирний** [каталог](/catalog/)', 'Температура < 5 і режим on = так', '<div class="note">Порада</div>']) assert.doesNotThrow(body(good), good);
  assert.throws(() => cleanArticle({ slug: 'a', data: { ...data, image: '/img/../../x.png' }, body: 'x' }, categories), ValidationError);
  assert.throws(() => cleanBanners([{ title: 'x', link: '//evil.example' }]), ValidationError);
});

test('назва товару: без літер або задовга для адреси не приймається', () => {
  const set = (name) => () => applyChanges(fresh(), categories, { settings: {}, add: [{ code: 799001, set: { name, category: 'nastinni-kondytsionery', series: categories.find((c) => c.slug === 'nastinni-kondytsionery').series[0].slug } }] });
  assert.throws(set('+++'), ValidationError);
  assert.throws(set('щ'.repeat(150)), ValidationError);
  assert.doesNotThrow(set('Кондиціонер CH-S09TEST'));
});

test('журнал заявок: пошкоджений файл статусів не затирається', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'orders-'));
  const file = join(dir, 'orders.jsonl');
  const statusFile = join(dir, 'status.json');
  writeFileSync(file, `${JSON.stringify({ id: 'a1', at: '2026-12-21T10:00:00Z', kind: 'backcall', name: 'Іван' })}\n`);
  writeFileSync(statusFile, '{"обірвано');
  const orders = createOrders({ files: [{ site: 's', path: file }], statusFile });
  const l = await orders.list();
  assert.equal(l.orders.length, 1);
  assert.equal(l.problems.length, 1);
  await assert.rejects(orders.setStatus('s:a1', 'done', '', 'anna'));
  assert.equal(readFileSync(statusFile, 'utf8'), '{"обірвано');
  await assert.rejects(orders.setStatus('s:a1', 'constructor', '', 'anna'), ValidationError);
});
