// Генерує JPG 1200x630 для og:image з усіх зображень, на які посилаються сторінки в dist.
// WebP не показують LinkedIn і частина месенджерів, тому прев'ю завжди JPG.
import { readdir, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const dist = new URL('../dist/', import.meta.url).pathname;
const pub = new URL('../public/', import.meta.url).pathname;
const W = 1200, H = 630;
const PHOTOS = new Set(['site__showroom-wall', 'site__showroom-lounge', 'site__store', 'site__store1', 'site__interior']);

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await htmlFiles(p)));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const keys = new Set();
const info = new Map(); // для товарів: назва і ціна на картинці
const unesc = (t) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
for (const f of await htmlFiles(dist)) {
  const html = await readFile(f, 'utf8');
  const m = html.match(/property="og:image" content="[^"]*\/og\/([^"/]+)\.jpg"/);
  if (!m) continue;
  keys.add(m[1]);
  if (f.includes('/product/') && !info.has(m[1])) {
    const title = unesc(html.match(/property="og:title" content="([^"]*)"/)?.[1] || '').replace(/ купити у Львові$/, '');
    const price = html.match(/ціна ([\d\s ]+грн)/)?.[1]?.replace(/\s+/g, ' ');
    info.set(m[1], { title, price });
  }
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function wrap(text, max) {
  const lines = [''];
  for (const w of text.split(' ')) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + ' ' + w).length > max) lines.push(w); else lines[lines.length - 1] = cur ? cur + ' ' + w : w;
  }
  return lines.slice(0, 4);
}
function textSvg({ title, price }) {
  const lines = wrap(title, 20);
  const fs = 40, lh = 50, top = 200;
  const t = lines.map((l, i) => `<text x="0" y="${top + i * lh}" font-size="${fs}" font-weight="700" fill="#161b26">${esc(l)}</text>`).join('');
  const p = price ? `<text x="0" y="${top + lines.length * lh + 50}" font-size="52" font-weight="800" fill="#e3262d">${esc(price)}</text>` : '';
  return Buffer.from(`<svg width="520" height="560" xmlns="http://www.w3.org/2000/svg" font-family="Onest, DejaVu Sans, Arial, sans-serif">${t}${p}<text x="0" y="${top + lines.length * lh + 110}" font-size="26" fill="#4a5163">Монтаж і сервіс у Львові</text></svg>`);
}

const logo = await sharp(join(pub, 'img/site/ch-logo.png')).resize({ height: 64 }).png().toBuffer();
await mkdir(join(dist, 'og'), { recursive: true });
let n = 0;
for (const key of keys) {
  const rel = key.replace(/__/g, '/');
  const files = await readdir(join(pub, 'img', rel.split('/').slice(0, -1).join('/')));
  const name = rel.split('/').pop();
  const file = files.find((f) => f.replace(/\.\w+$/, '') === name);
  if (!file) { console.warn('og: no source for', key); continue; }
  const src = join(pub, 'img', rel.split('/').slice(0, -1).join('/'), file);
  const out = join(dist, 'og', `${key}.jpg`);
  if (PHOTOS.has(key)) {
    await sharp(src).resize(W, H, { fit: 'cover' }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  } else {
    const txt = info.get(key);
    const img = await sharp(src).resize(txt ? 600 : 760, 520, { fit: 'inside', background: '#ffffff' }).flatten({ background: '#ffffff' }).toBuffer();
    const meta = await sharp(img).metadata();
    await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
      .composite([
        { input: logo, left: 56, top: 48 },
        ...(txt ? [{ input: textSvg(txt), left: 56, top: 0 }] : []),
        { input: img, left: W - 56 - meta.width, top: Math.round((H - meta.height) / 2) },
        { input: Buffer.from(`<svg width="${W}" height="10"><rect width="${W / 2}" height="10" fill="#1d4fa0"/><rect x="${W / 2}" width="${W / 2}" height="10" fill="#e3262d"/></svg>`), left: 0, top: H - 10 },
      ])
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(out);
  }
  n++;
}
console.log(`og images: ${n}`);
