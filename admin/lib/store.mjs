// Збереження змін з адмінки: один коміт у кожен репозиторій сайту (Львів, Тернопіль),
// потім сигнал на VPS зібрати сайт. Дані читаються з першого репозиторію.
import { createHash } from 'node:crypto';
import { FILES, applyChanges, listProducts, categoryTree, nextCode, toJson, ValidationError } from './catalog.mjs';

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
 * targets: [{ repo: 'owner/name', name: 'cooperandhunter' }], перший — основний (з нього читаються дані)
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

  /** uploads: { id: Buffer } фото з форми; changes див. applyChanges */
  async function save(changes, uploads, user) {
    return lock(async () => {
      // Фото: webp з обмеженим розміром, назва з коду товару і хешу вмісту (однакова в обох репозиторіях)
      const images = {};
      const imageFiles = [];
      for (const [id, buf] of Object.entries(uploads || {})) {
        const webp = await processImage(buf);
        const owner = [...(changes.add || []), ...(changes.update || [])].find((x) => x.set?.image === `upload:${id}`);
        const code = String(owner?.code ?? 'p').replace(/\D/g, '') || 'p';
        const hash = createHash('sha256').update(webp).digest('hex').slice(0, 10);
        const path = `/img/p/a/${code}-${hash}.webp`;
        images[id] = path;
        imageFiles.push({ path: `public${path}`, content: webp });
      }

      const results = [];
      let summary = [];
      for (const t of targets) {
        let lastErr;
        for (let attempt = 1; attempt <= RETRIES; attempt++) {
          try {
            const parent = await gh.head(t.repo, branch);
            const data = await readData(gh, t.repo, parent);
            const log1 = applyChanges(data, categories, structuredClone(changes), images);
            const files = [];
            const out = { catalog: toJson(data.catalog), heatPumps: toJson(data.heatPumps), settings: toJson(data.settings) };
            for (const [k, path] of Object.entries(FILES)) if (out[k] !== data.raw[k]) files.push({ path, content: out[k] });
            if (!files.length) {
              results.push({ site: t.name, sha: parent, unchanged: true });
              break;
            }
            files.push(...imageFiles);
            if (!summary.length) summary = log1;
            const title = `Адмінка: ${log1.slice(0, 3).join('; ') || 'зміни каталогу'}${log1.length > 3 ? ` і ще ${log1.length - 3}` : ''}`;
            const message = `${title.slice(0, 120)}\n\n${log1.map((l) => `- ${l}`).join('\n')}\n\nЗмінив: ${user}`;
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
      return { results, summary, images };
    });
  }

  return { load, save };
}
