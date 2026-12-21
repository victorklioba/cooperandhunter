// Адмінка каталогу: товари, ціни, залишки, фото, курс USD і ціна монтажу.
// Слухає лише 127.0.0.1, ззовні до неї веде nginx (/admin/). Зміни зберігаються комітом
// у репозиторії сайтів на GitHub (Львів і Тернопіль), після чого VPS збирає сайти.
//
// Налаштування в оточенні (на VPS: /etc/cooperandhunter-admin.env, див. deploy/admin.env.example):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET  вхід через Google (OAuth-клієнт Web application)
//   ADMIN_EMAILS    email через кому, кому дозволено вхід через Google
//   ADMIN_USERS     (необов'язково, запасний вхід) логін:хеш через кому (хеш: node admin/passwd.mjs)
//   GITHUB_TOKEN    fine-grained token, Contents: Read and write на репозиторії з TARGETS
//   TARGETS         owner/repo:/var/www/<сайт> через кому, перший основний
//   ORIGIN          адреси сайтів, з яких відкривають адмінку, через кому (перевірка Origin)
//   REBUILD_DIR     куди писати сигнал на збірку (systemd *.path)
//   ORDERS_FILES    журнали заявок від пошти сайтів: сайт:/шлях/orders.jsonl через кому
//   ORDERS_STATUS_FILE  де зберігати статуси заявок (Нова, В роботі, ...)
//   PORT, HOST, BRANCH, COOKIE_SECURE
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createAuth, parseUsers } from './lib/auth.mjs';
import { createGoogleLogin, parseEmails } from './lib/google.mjs';
import { github } from './lib/github.mjs';
import { createStore } from './lib/store.mjs';
import { ValidationError } from './lib/catalog.mjs';
import { createOrders, parseOrderFiles } from './lib/orders.mjs';

const PUBLIC = new URL('./public/', import.meta.url);
const MAX_LOGIN = 4 * 1024;
const MAX_SAVE = 30 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const COOKIE = 'ch_admin';
const OAUTH_COOKIE = 'ch_admin_oauth';

export function loadConfig(env = process.env) {
  const targets = String(env.TARGETS || 'victorklioba/cooperandhunter:/var/www/cooperandhunter')
    .split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => {
      const [repo, webRoot = ''] = s.split(':');
      return { repo, name: basename(repo), webRoot };
    });
  return {
    port: Number(env.PORT || 8789),
    host: env.HOST || '127.0.0.1',
    // Адмінку можна відкривати на кількох доменах (Львів, Тернопіль): той самий сервіс за nginx кожного сайту
    origins: String(env.ORIGIN || 'https://cooperandhunter.lviv.ua').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    users: parseUsers(env.ADMIN_USERS),
    google: { clientId: env.GOOGLE_CLIENT_ID || '', clientSecret: env.GOOGLE_CLIENT_SECRET || '', emails: parseEmails(env.ADMIN_EMAILS) },
    token: env.GITHUB_TOKEN || '',
    branch: env.BRANCH || 'main',
    targets,
    rebuildDir: env.REBUILD_DIR || '',
    // Журнали заявок від пошти сайтів (сайт:шлях через кому) і де зберігати статуси обробки
    orderFiles: parseOrderFiles(env.ORDERS_FILES),
    statusFile: env.ORDERS_STATUS_FILE || '',
    cookieSecure: env.COOKIE_SECURE !== 'false',
  };
}

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2));

/** data:image/...;base64,... -> Buffer (тільки jpeg/png/webp/heic) */
export function decodeImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp|heic|heif|avif);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new ValidationError('Фото: потрібен файл JPG, PNG, WEBP або HEIC');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE) throw new ValidationError('Фото завелике (до 8 МБ)');
  return buf;
}

const STATIC = { '/admin/': ['index.html', 'text/html; charset=utf-8'], '/admin/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/admin/more.js': ['more.js', 'text/javascript; charset=utf-8'], '/admin/app.css': ['app.css', 'text/css; charset=utf-8'] };

export function createServer(config, { store, auth, google = null, orders = null, deployed = async () => ({}) }) {
  const secure = config.cookieSecure ? '; Secure' : '';
  const sessionCookie = (t) => `${COOKIE}=${t}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=43200${secure}`;
  const staticCache = new Map();
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      const ip = req.headers['x-real-ip'] || req.socket.remoteAddress || '';

      if (req.method === 'GET' && STATIC[path]) {
        const [file, type] = STATIC[path];
        if (!staticCache.has(file)) staticCache.set(file, readFileSync(new URL(file, PUBLIC)));
        return send(res, 200, staticCache.get(file), { 'Content-Type': type });
      }
      if (path === '/admin') return send(res, 301, '', { Location: '/admin/' });
      // Вхід через Google: /admin/auth/google -> Google -> /admin/auth/google/callback
      if (path === '/admin/auth/google' && req.method === 'GET') {
        if (!google?.enabled) return send(res, 302, '', { Location: '/admin/?error=google-off' });
        // Повертаємось на той самий домен (у Google Cloud мають бути зареєстровані адреси обох)
        const origin = config.origins.find((o) => new URL(o).host === req.headers.host) ?? config.origins[0];
        const { url: to, state } = google.start(`${origin}/admin/auth/google/callback`);
        // Lax: cookie має повернутися разом із переходом з accounts.google.com
        return send(res, 302, '', { Location: to, 'Set-Cookie': `${OAUTH_COOKIE}=${state}; Path=/admin/auth; HttpOnly; SameSite=Lax; Max-Age=600${secure}` });
      }
      if (path === '/admin/auth/google/callback' && req.method === 'GET') {
        const clear = `${OAUTH_COOKIE}=; Path=/admin/auth; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
        if (!google?.enabled) return send(res, 302, '', { Location: '/admin/?error=google-off', 'Set-Cookie': clear });
        if (url.searchParams.get('error')) return send(res, 302, '', { Location: '/admin/?error=cancelled', 'Set-Cookie': clear });
        try {
          const email = await google.finish({ code: url.searchParams.get('code'), state: url.searchParams.get('state'), cookieState: cookies(req)[OAUTH_COOKIE] });
          const t = auth.startSession(email, email.split('@')[0]);
          return send(res, 302, '', { Location: '/admin/', 'Set-Cookie': [clear, sessionCookie(t)] });
        } catch (e) {
          console.warn(`google login: ${e.message}`);
          return send(res, 302, '', { Location: `/admin/?error=${e.code || 'google'}`, 'Set-Cookie': clear });
        }
      }
      if (path === '/admin/api/methods' && req.method === 'GET') {
        return send(res, 200, { google: Boolean(google?.enabled), password: config.users.size > 0 });
      }
      if (!path.startsWith('/admin/api/')) return send(res, 404, 'Not found');

      // Захист від CSRF: запити зі змінами лише з нашого сайту і лише JSON
      if (req.method === 'POST') {
        if (!config.origins.includes(req.headers.origin)) {
          console.warn(`відхилено запит з ${String(req.headers.origin || 'без Origin').slice(0, 100)}: його немає в ORIGIN`);
          return send(res, 403, { error: 'Невірне джерело запиту', code: 'origin' });
        }
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'Потрібен JSON' });
      }

      const token = cookies(req)[COOKIE];
      const session = auth.session(token);

      if (path === '/admin/api/login' && req.method === 'POST') {
        if (!auth.allowed(ip)) return send(res, 429, { error: 'Забагато спроб. Спробуй через 15 хвилин.' });
        let body;
        try { body = JSON.parse((await readBody(req, MAX_LOGIN)).toString('utf8')); } catch { return send(res, 400, { error: 'Невірний запит' }); }
        if (typeof body?.login !== 'string' || typeof body.password !== 'string') return send(res, 400, { error: 'Невірний запит' });
        const t = auth.login(body.login, body.password, ip);
        if (!t) return send(res, 401, { error: 'Невірний логін або пароль' });
        return send(res, 200, { user: auth.session(t).user }, { 'Set-Cookie': sessionCookie(t) });
      }
      if (path === '/admin/api/logout' && req.method === 'POST') {
        auth.logout(token);
        return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0` });
      }

      if (!session) return send(res, 401, { error: 'Потрібно увійти' });

      if (path === '/admin/api/me' && req.method === 'GET') return send(res, 200, { user: session.user });
      if (path === '/admin/api/data' && req.method === 'GET') return send(res, 200, await store.load());
      if (path === '/admin/api/status' && req.method === 'GET') return send(res, 200, await deployed());
      // Тіло запиту зі змінами: JSON і фото з форми (data URL)
      const body = async () => {
        let b;
        try { b = JSON.parse((await readBody(req, MAX_SAVE)).toString('utf8')); } catch (e) {
          throw Object.assign(new Error('bad body'), { status: e.status === 413 ? 413 : 400 });
        }
        if (!b || typeof b !== 'object' || Array.isArray(b)) throw Object.assign(new Error('bad body'), { status: 400 });
        const uploads = {};
        for (const [id, dataUrl] of Object.entries(b.uploads || {})) {
          if (!/^[\w-]{1,40}$/.test(id)) throw new ValidationError('Невірний запит');
          uploads[id] = decodeImage(dataUrl);
        }
        return { b, uploads };
      };
      // У коміти (публічний репозиторій) йде лише ім'я без домену пошти
      const user = session.label || session.user;
      const saved = (result) => send(res, result.results.every((r) => r.error) ? 502 : 200, result);

      if (req.method === 'POST' && path === '/admin/api/save') {
        const { b, uploads } = await body();
        return saved(await store.save(b.changes || {}, uploads, user));
      }
      if (req.method === 'GET' && path === '/admin/api/articles') return send(res, 200, await store.articles());
      if (req.method === 'POST' && path === '/admin/api/articles/save') {
        const { b, uploads } = await body();
        return saved(await store.saveArticle(b.article || {}, uploads, user));
      }
      if (req.method === 'POST' && path === '/admin/api/articles/delete') {
        const { b } = await body();
        return saved(await store.deleteArticle(b.slug, user));
      }
      if (req.method === 'GET' && path === '/admin/api/banners') return send(res, 200, await store.banners());
      if (req.method === 'POST' && path === '/admin/api/banners/save') {
        const { b, uploads } = await body();
        return saved(await store.saveBanners(b.items, uploads, user));
      }
      if (req.method === 'GET' && path === '/admin/api/services') return send(res, 200, await store.services());
      if (req.method === 'POST' && path === '/admin/api/services/save') {
        const { b } = await body();
        return saved(await store.saveServices(b.data, user));
      }
      if (req.method === 'GET' && path === '/admin/api/history') return send(res, 200, await store.history());
      if (req.method === 'POST' && path === '/admin/api/history/plan') {
        const { b } = await body();
        return send(res, 200, await store.rollbackPlan(b.sha));
      }
      if (req.method === 'POST' && path === '/admin/api/history/rollback') {
        const { b } = await body();
        return saved(await store.rollback(b.sha, user));
      }
      if (req.method === 'GET' && path === '/admin/api/orders') {
        return send(res, 200, orders ? await orders.list() : { orders: [], total: 0, statuses: {}, problems: [], configured: false });
      }
      if (req.method === 'POST' && path === '/admin/api/orders/status' && orders) {
        const { b } = await body();
        return send(res, 200, await orders.setStatus(b.key, b.status, b.note, user));
      }
      return send(res, 404, { error: 'Not found' });
    } catch (e) {
      if (e instanceof ValidationError) return send(res, 400, { error: e.message });
      if (e.status === 413) return send(res, 413, { error: 'Забагато даних: зберігай фото по кілька' });
      if (e.status === 400) return send(res, 400, { error: 'Невірний запит' });
      console.error(e);
      return send(res, 500, { error: 'Помилка сервера. Спробуй ще раз або подивись журнал: journalctl -u cooperandhunter-admin' });
    }
  });
}

/** Яка версія (коміт) зараз опублікована на кожному сайті: <webRoot>/current/.commit */
export function deployedReader(targets) {
  return async () => {
    const out = {};
    for (const t of targets) {
      if (!t.webRoot) continue;
      out[t.name] = (await readFile(join(t.webRoot, 'current', '.commit'), 'utf8').catch(() => '')).trim();
    }
    return { deployed: out };
  };
}

async function main() {
  const config = loadConfig();
  const google = createGoogleLogin(config.google);
  if (!google.enabled && !config.users.size) {
    throw new Error('Немає способу входу: задай GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET і ADMIN_EMAILS (або ADMIN_USERS), див. docs/ADMIN.md');
  }
  const { default: sharp } = await import('sharp');
  const { categories } = await import('../src/data/categories.mjs');
  const store = createStore({
    gh: github({ token: config.token }),
    targets: config.targets,
    branch: config.branch,
    categories,
    // Фото товару: до 1200 px по довшій стороні, webp
    processImage: (buf) => sharp(buf, { failOn: 'error', limitInputPixels: 50_000_000 }).rotate()
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
      .catch(() => { throw new ValidationError('Не вдалося прочитати фото'); }),
    // Сигнал для systemd (<сайт>-admin-rebuild.path): зібрати сайт зараз, не чекаючи таймера
    onSaved: async (t) => {
      if (!config.rebuildDir) return;
      await mkdir(config.rebuildDir, { recursive: true });
      await writeFile(join(config.rebuildDir, t.name), `${new Date().toISOString()}\n`);
    },
  });
  const auth = createAuth({ users: config.users });
  const orders = config.orderFiles.length && config.statusFile ? createOrders({ files: config.orderFiles, statusFile: config.statusFile }) : null;
  createServer(config, { store, auth, google, orders, deployed: deployedReader(config.targets) })
    .listen(config.port, config.host, () => console.log(`admin: http://${config.host}:${config.port}/admin/ (${config.targets.map((t) => t.repo).join(', ')})`));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
