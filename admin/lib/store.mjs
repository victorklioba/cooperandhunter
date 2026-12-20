// Збереження змін з адмінки: один коміт у кожен репозиторій сайту (Львів, Тернопіль),
// потім сигнал на VPS зібрати сайт. Дані читаються з першого репозиторію.
import { createHash } from 'node:crypto';
import { FILES, applyChanges, listProducts, categoryTree, nextCode, toJson, ValidationError } from './catalog.mjs';
import { ARTICLES_DIR, BANNERS_FILE, SERVICES_FILE, parseArticle, cleanArticle, serializeArticle, articlePath, cleanBanners, bannersJson, cleanServices, servicesJson } from './content.mjs';

const fail = (m) => { throw new ValidationError(m); };

const RETRIES = 3;

async function readData(gh, repo, ref) {
  const [catalog, heatPumps, settings] = await Promise.all(Object.values(FILES).map((p) => gh.read(repo, p, ref)));
  if (!catalog || !heatPumps) throw new Error(`У ${repo} немає файлів каталогу`);
  return {
    catalog: JSON.parse(catalog),
    heatPumps: JSON.parse(heatPumps),
    // Репозиторій без settings.json (до оновлення сайту): курс і монтаж за замовчуванням
    settings: settings ? JSON.parse(settings) : { rate: 46, installPrice: 8500 },
    raw: { catalog, heatPumps, settings },
  };
}

/**
 * targets: [{ repo: 'owner/name', name: 'cooperandhunter' }], перший основний (з нього читаються дані)
 * processImage(buffer) -> Promise<Buffer webp>; onSaved(target, sha) після успішного коміту
 */
export function createStore({ gh, targets, branch = 'main', categories, processImage, onSaved = () => {}, log = console }) {
  const tree = categoryTree(categories);
  let queue = Promise.resolve();
  const lock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  async function load() {
    const main = targets[0];
    const sha = await gh.head(main.repo, branch);
    const data = await readData(gh, main.repo, sha);
    return {
      sha,
      settings: data.settings,
      categories: tree,
      products: listProducts(data, categories),
      nextCode: nextCode(data, categories),
      sites: targets.map((t) => t.name),
    };
  }

  /**
   * Один коміт у кожен репозиторій сайту з повторами, якщо гілку щойно змінили.
   * build(target, parent, read) -> { files: [{ path, content }], lines: [...] } або null (нічого міняти).
   * Файли, що вже такі самі, пропускаються; Buffer (фото) йдуть лише разом із текстовими змінами.
   */
  async function commitEach(build, user, titleOf) {
    const results = [];
    let summary = [];
    for (const t of targets) {
      let lastErr = null;
      for (let attempt = 1; attempt <= RETRIES; attempt++) {
        try {
          const parent = await gh.head(t.repo, branch);
          const read = (path) => gh.read(t.repo, path, parent);
          const r = await build(t, parent, read);
          const files = [];
          for (const f of r?.files || []) {
            if (Buffer.isBuffer(f.content)) continue;
            const now = 'old' in f ? f.old : await read(f.path);
            if (now !== f.content) files.push({ path: f.path, content: f.content });
          }
          if (!files.length) {
            results.push({ site: t.name, sha: parent, unchanged: true });
            lastErr = null;
            break;
          }
          files.push(...r.files.filter((f) => Buffer.isBuffer(f.content)));
          const lines = r.lines || [];
          if (!summary.length) summary = lines;
          const title = titleOf(lines);
          const message = `${title.slice(0, 120)}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\nЗмінив: ${user}`;
          const sha = await gh.commit(t.repo, branch, parent, files, message, { name: `Адмінка сайту (${user})`, email: 'admin@cooperandhunter.lviv.ua' });
          results.push({ site: t.name, sha });
          await onSaved(t, sha);
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (e instanceof ValidationError) throw e;
          // 409/422: гілку щойно змінили (інший коміт), пробуємо ще раз від нової версії
          if (![409, 422].includes(e.status) || attempt === RETRIES) break;
          log.warn?.(`${t.repo}: ${e.message}, повтор ${attempt}`);
        }
      }
      if (lastErr) results.push({ site: t.name, error: lastErr.message });
    }
    return { results, summary };
  }

  const listTitle = (prefix, fallback) => (lines) => `${prefix}${lines.slice(0, 3).join('; ') || fallback}${lines.length > 3 ? ` і ще ${lines.length - 3}` : ''}`;

  /** Фото з форми -> webp у public/img/<dir>/<name>-<hash>.webp */
  async function images(uploads, dir, nameOf) {
    const paths = {};
    const files = [];
    for (const [id, buf] of Object.entries(uploads || {})) {
      const webp = await processImage(buf);
      const hash = createHash('sha256').update(webp).digest('hex').slice(0, 10);
      const path = `/img/${dir}/${nameOf(id)}-${hash}.webp`;
      paths[id] = path;
      files.push({ path: `public${path}`, content: webp });
    }
    return { paths, files };
  }

  /** uploads: { id: Buffer } фото з форми; changes див. applyChanges */
  async function save(changes, uploads, user) {
    return lock(async () => {
      // Фото: назва з коду товару і хешу вмісту (однакова в обох репозиторіях)
      const img = await images(uploads, 'p/a', (id) => {
        const owner = [...(changes.add || []), ...(changes.update || [])].find((x) => x.set?.image === `upload:${id}`);
        return String(owner?.code ?? 'p').replace(/\D/g, '') || 'p';
      });
      const r = await commitEach(async (t, parent) => {
        const data = await readData(gh, t.repo, parent);
        const lines = applyChanges(data, categories, structuredClone(changes), img.paths);
        const out = { catalog: toJson(data.catalog), heatPumps: toJson(data.heatPumps), settings: toJson(data.settings) };
        const files = Object.entries(FILES).map(([k, path]) => ({ path, content: out[k], old: data.raw[k] }));
        return { files: [...files, ...img.files], lines };
      }, user, listTitle('Адмінка: ', 'зміни каталогу'));
      return { ...r, images: img.paths };
    });
  }

  // ---------- статті ----------
  const articleCache = new Map(); // sha вмісту -> розібрана стаття

  async function articles() {
    const main = targets[0];
    const sha = await gh.head(main.repo, branch);
    const files = (await gh.list(main.repo, ARTICLES_DIR, sha)).filter((f) => f.type === 'file' && f.name.endsWith('.md'));
    const out = await Promise.all(files.map(async (f) => {
      if (!articleCache.has(f.sha)) {
        const raw = await gh.read(main.repo, f.path, sha);
        let a;
        try { a = { ...parseArticle(raw), editable: true }; } catch (e) { a = { data: { title: f.name }, body: '', editable: false, problem: e.message }; }
        articleCache.set(f.sha, a);
      }
      return { slug: f.name.replace(/\.md$/, ''), ...articleCache.get(f.sha) };
    }));
    out.sort((a, b) => String(b.data.date || '').localeCompare(String(a.data.date || '')));
    return { sha, articles: out, categories: tree };
  }

  /** input: { slug, isNew, data, body }; uploads: { id: Buffer } (фото статті) */
  async function saveArticle(input, uploads, user) {
    const a = cleanArticle(input, categories);
    return lock(async () => {
      const img = await images(uploads, 'articles', () => a.slug);
      if (a.data.image.startsWith('upload:')) {
        a.data.image = img.paths[a.data.image.slice(7)] ?? fail('Фото статті не завантажилось, вибери його ще раз');
      }
      const path = articlePath(a.slug);
      const content = serializeArticle(a);
      return commitEach(async (t, parent, read) => {
        const old = await read(path);
        if (input.isNew && old != null) fail(`Стаття з адресою ${a.slug} вже є. Обери іншу адресу.`);
        return { files: [{ path, content, old }, ...img.files], lines: [`${old == null ? 'нова стаття' : 'стаття'} «${a.data.title}»${a.data.draft ? ' (чернетка)' : ''}`] };
      }, user, listTitle('Адмінка: ', 'стаття'));
    });
  }

  async function deleteArticle(slug, user) {
    if (!/^[a-z0-9-]{1,80}$/.test(String(slug))) fail('Невірна адреса статті');
    const path = articlePath(slug);
    return lock(() => commitEach(async (t, parent, read) => {
      const old = await read(path);
      if (old == null) return null;
      let title = slug;
      try { title = parseArticle(old).data.title || slug; } catch { /* лишаємо адресу */ }
      return { files: [{ path, content: null, old }], lines: [`видалено статтю «${title}»`] };
    }, user, listTitle('Адмінка: ', 'видалено статтю')));
  }

  // ---------- банери ----------
  async function banners() {
    const main = targets[0];
    const sha = await gh.head(main.repo, branch);
    const raw = await gh.read(main.repo, BANNERS_FILE, sha);
    return { sha, items: raw ? (JSON.parse(raw).items || []) : [], supported: raw != null };
  }

  /** items: увесь список банерів; uploads: { id: Buffer } */
  async function saveBanners(items, uploads, user) {
    const clean = cleanBanners(items);
    return lock(async () => {
      const img = await images(uploads, 'promo', () => 'banner');
      for (const b of clean) {
        if (b.image.startsWith('upload:')) b.image = img.paths[b.image.slice(7)] ?? fail('Фото банера не завантажилось, вибери його ще раз');
      }
      const content = bannersJson(clean);
      return commitEach(async (t, parent, read) => {
        const old = await read(BANNERS_FILE);
        if (old == null) fail(`На сайті ${t.name} ще немає банерів: спершу онови код сайту`);
        const before = JSON.parse(old).items || [];
        const lines = [];
        for (const b of clean) {
          const o = before.find((x) => x.id === b.id);
          if (!o) lines.push(`новий банер «${b.title}»`);
          else if (JSON.stringify(o) !== JSON.stringify(b)) lines.push(`банер «${b.title}»${o.enabled !== b.enabled ? (b.enabled ? ' увімкнено' : ' вимкнено') : ''}`);
        }
        for (const o of before) if (!clean.some((b) => b.id === o.id)) lines.push(`видалено банер «${o.title}»`);
        if (!lines.length) lines.push('порядок банерів');
        return { files: [{ path: BANNERS_FILE, content, old }, ...img.files], lines };
      }, user, listTitle('Адмінка: ', 'банери'));
    });
  }

  // ---------- послуги ----------
  async function services() {
    const main = targets[0];
    const sha = await gh.head(main.repo, branch);
    const raw = await gh.read(main.repo, SERVICES_FILE, sha);
    return { sha, data: raw ? JSON.parse(raw) : null, supported: raw != null };
  }

  /** data: увесь вміст services.json з форми */
  async function saveServices(data, user) {
    const clean = cleanServices(data);
    const content = servicesJson(clean);
    return lock(() => commitEach(async (t, parent, read) => {
      const old = await read(SERVICES_FILE);
      if (old == null) fail(`На сайті ${t.name} ще немає послуг: спершу онови код сайту`);
      const before = JSON.parse(old);
      const lines = [];
      const diff = (a = [], b = [], label) => {
        const key = (x) => (typeof x === 'string' ? x : x.title);
        for (const x of b) {
          const o = a.find((y) => key(y) === key(x));
          if (!o) lines.push(`${label}: додано «${key(x)}»`);
          else if (JSON.stringify(o) !== JSON.stringify(x)) lines.push(`${label}: «${key(x)}»${o.price !== x.price ? ` ${o.price || 'без ціни'} → ${x.price || 'без ціни'} грн` : ''}`);
        }
        for (const o of a) if (!b.some((x) => key(x) === key(o))) lines.push(`${label}: видалено «${key(o)}»`);
      };
      diff(before.install?.includes, clean.install.includes, 'монтаж');
      diff(before.install?.extras, clean.install.extras, 'додаткові роботи');
      diff(before.service, clean.service, 'сервіс');
      if (!lines.length) lines.push('порядок послуг');
      return { files: [{ path: SERVICES_FILE, content, old }], lines };
    }, user, listTitle('Адмінка: ', 'послуги')));
  }

  // ---------- історія і відкат ----------
  const MANAGED = [...Object.values(FILES), BANNERS_FILE, SERVICES_FILE];
  const isManaged = (p) => MANAGED.includes(p) || (p.startsWith(`${ARTICLES_DIR}/`) && p.endsWith('.md'));
  const who = (author) => /^Адмінка сайту \((.+)\)$/.exec(author)?.[1] ?? author;
  const historyCache = { at: 0, sha: '', list: null };

  /** Останні зміни даних сайту (каталог, курс, банери, статті) з основного репозиторію */
  async function history() {
    const main = targets[0];
    const head = await gh.head(main.repo, branch);
    if (historyCache.sha === head && Date.now() - historyCache.at < 60_000) return historyCache.list;
    const lists = await Promise.all([...MANAGED, ARTICLES_DIR].map((p) => gh.commits(main.repo, branch, p, 30)));
    const map = new Map();
    for (const c of lists.flat()) if (!map.has(c.sha)) map.set(c.sha, c);
    const list = [...map.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50).map((c) => ({
      sha: c.sha, date: c.date, title: c.title, who: who(c.author), admin: c.author.startsWith('Адмінка сайту'),
      lines: c.message.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2)).slice(0, 20),
    }));
    Object.assign(historyCache, { at: Date.now(), sha: head, list: { head, items: list } });
    return historyCache.list;
  }

  const FILE_LABELS = { [FILES.catalog]: 'кондиціонери', [FILES.heatPumps]: 'теплові насоси', [FILES.settings]: 'курс і монтаж', [BANNERS_FILE]: 'банери', [SERVICES_FILE]: 'послуги' };
  const fileLabel = (p) => FILE_LABELS[p] || `стаття ${p.slice(ARTICLES_DIR.length + 1).replace(/\.md$/, '')}`;

  /** Що відкотить кнопка: файли зміни і пізніші зміни тих самих файлів (вони теж скасуються) */
  async function rollbackPlan(sha) {
    if (!/^[0-9a-f]{40}$/.test(String(sha))) fail('Невірна зміна');
    const main = targets[0];
    const c = await gh.commitInfo(main.repo, sha);
    if (!c.parents.length) fail('Це найперша версія, відкочувати нікуди');
    const files = c.files.filter(isManaged);
    if (!files.length) fail('У цій зміні немає даних, які редагує адмінка (лише код сайту)');
    const later = new Map();
    for (const p of files) {
      for (const x of await gh.commits(main.repo, branch, p, 30)) {
        if (x.sha === sha) break;
        if (!later.has(x.sha)) later.set(x.sha, { sha: x.sha, date: x.date, title: x.title, who: who(x.author) });
      }
    }
    return {
      sha, title: c.title, who: who(c.author), date: c.date, parent: c.parents[0],
      files: files.map((path) => ({ path, label: fileLabel(path) })),
      later: [...later.values()].sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  /** Повертає файли зміни sha до стану перед нею (в обох репозиторіях) */
  async function rollback(sha, user) {
    const plan = await rollbackPlan(sha);
    const main = targets[0];
    const before = {};
    for (const f of plan.files) before[f.path] = await gh.read(main.repo, f.path, plan.parent);
    return lock(() => commitEach(async () => ({
      files: plan.files.map((f) => ({ path: f.path, content: before[f.path] })),
      lines: [`відкат зміни «${plan.title}» (${plan.who}, ${plan.date.slice(0, 10)})`, ...plan.files.map((f) => `повернуто: ${f.label}`)],
    }), user, () => `Адмінка: відкат «${plan.title.replace(/^Адмінка: /, '')}»`));
  }

  return { load, save, articles, saveArticle, deleteArticle, banners, saveBanners, services, saveServices, history, rollbackPlan, rollback };
}
