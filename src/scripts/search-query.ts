// Розбір пошукового запиту: коди моделей, серії кирилицею, площа, потреба («тихий», «обігрів»), сторінки сайту.
// Без DOM і мережі, щоб легко перевіряти.

export interface Item {
  n: string; s: string; c: number; p: number; i: string; t: string; k: number;
  /** категорія, slug категорії, площа м², мін. температура обігріву, мін. шум дБ */
  g: string; gs: string; a: number | null; h: number | null; d: number | null;
}
export interface PageHit { title: string; href: string }
export interface Result { items: Item[]; pages: PageHit[]; exact: boolean }

const WALL = 'nastinni-kondytsionery';
const norm = (s: string) => s.toLowerCase().replace(/с/g, 'c').replace(/н/g, 'h').replace(/і/g, 'i').replace(/[\s\-_/()|.]+/g, '');

// Назви серій, як їх пишуть кирилицею
const SERIES: [RegExp, string][] = [
  [/^аркт[іи]к/, 'arctic'], [/^в[іи]тал/, 'vital'], [/^вер[іи]тас/, 'veritas'], [/^д[ае][йі]тон/, 'daytona'],
  [/^с[уа]пр[іи]м/, 'supreme'], [/^контин[еє]нтал/, 'continental'], [/^мадж[еє]ст/, 'majesty'], [/^(нейчер|нейче|натур)/, 'nature'],
  [/^юн[іи]терм/, 'unitherm'], [/^екопауер/, 'ecopower'], [/^ев[іи]пауер/, 'evipower'], [/^г[аі]йперпауер/, 'hyperpower'],
];
const CATEGORY: [RegExp, string][] = [
  [/^(мульти|мульті)/, 'multy-split-systemy'], [/^(насос|теплов)/, 'teplovi-nasosy'], [/^канальн/, 'kanalni-kondytsionery'],
  [/^касетн/, 'kasetni-kondytsionery'], [/^(підлог|стельов)/, 'pidlohovo-steli'], [/^настінн/, WALL],
];
const PAGES: [RegExp, PageHit][] = [
  [/^(монтаж|встановл|установ)/, { title: 'Монтаж: ціна і що входить', href: '/installation/' }],
  [/^(гарант|серв[іи]с|ремонт|чистк|заправк|дренаж)/, { title: 'Гарантія і сервіс', href: '/warranty/' }],
  [/^(контакт|адрес|телефон|графік|магазин|салон|офіс)/, { title: 'Контакти і графік роботи', href: '/contacts/' }],
];
const QUIET = /^(тих|тиш|безшумн|спальн|дитяч)/;
const HEAT = /^(обігр|опален|зим|взимк|мороз|тепл[оеаи]$)/;
const CHEAP = /^(дешев|недорог|бюджет)/;
const WIFI = /^(wi-?fi|вай-?фай)$/;
// Слова, які не звужують вибір
const NOISE = /^(кондиц[іи]онер|купити|ціна|cooper|hunter|купер|хантер|інвертор|львів|львов|тернопіл|кімнат|квартир|площ|метр|квадрат|(для|до|на|з|із|в|у|і|та|по|м2|м²|м|кв|кв\.м)$)/;

// Спершу наявні, далі настінні (готові комплекти, а не окремі блоки), далі дешевші
const byPrice = (a: Item, b: Item) => b.k - a.k || Number(a.gs !== WALL) - Number(b.gs !== WALL) || (a.p || Infinity) - (b.p || Infinity);

export function search(query: string, index: Item[]): Result {
  let q = query.trim().toLowerCase();
  const nq = norm(q);
  const ready = () => index.filter((it) => it.gs === WALL && it.k && !/модуль/i.test(it.n)).sort(byPrice);
  if (q.split(/\s+/).every((w) => NOISE.test(w))) return { items: ready(), pages: [], exact: true };
  // Код моделі: латиниця або цифри, також з розкладкою «сн» замість «ch»
  const direct = nq.length > 1 && /[a-z\d]/.test(nq) ? index.filter((it) => norm(it.n).includes(nq)).sort(byPrice) : [];
  if (direct.length) return { items: direct, pages: [], exact: true };

  let area: number | null = null;
  q = q.replace(/(\d{1,3})\s*(?:м²|м2|m2|м\.?\s?кв|кв\.?\s*м|квадрат\S*|метр\S*|м(?=\s|$))\S*/, (_, n) => { area = Number(n); return ' '; });

  const pages: PageHit[] = [];
  const tests: ((it: Item) => boolean)[] = [];
  let sort = byPrice;
  let unknown = false;
  let known = area != null;
  let category = false;
  let wallOnly = area != null;
  for (const w of q.split(/[\s,;]+/).filter(Boolean)) {
    const page = PAGES.find(([re]) => re.test(w));
    if (page) { if (!pages.includes(page[1])) pages.push(page[1]); continue; }
    if (WIFI.test(w)) { tests.push((it) => /wi-?fi/i.test(`${it.n} ${it.t}`)); known = true; continue; }
    const cat = CATEGORY.find(([re]) => re.test(w));
    if (cat) { tests.push((it) => it.gs === cat[1]); known = category = true; continue; }
    if (QUIET.test(w)) { tests.push((it) => it.d != null); sort = (a, b) => b.k - a.k || a.d! - b.d! || byPrice(a, b); known = wallOnly = true; continue; }
    if (HEAT.test(w)) { tests.push((it) => it.h != null && it.h <= -25); known = wallOnly = true; continue; }
    if (CHEAP.test(w)) { known = wallOnly = true; continue; }
    const series = SERIES.find(([re]) => re.test(w));
    const word = series ? series[1] : w;
    if (index.some((it) => `${it.n} ${it.t} ${it.g}`.toLowerCase().includes(word)) && !NOISE.test(w)) {
      tests.push((it) => `${it.n} ${it.t} ${it.g}`.toLowerCase().includes(word)); known = true; continue;
    }
    if (!NOISE.test(w)) unknown = true;
  }
  if (area != null) {
    const need = area;
    tests.push((it) => it.a != null && it.a >= need);
    // Найближча достатня потужність важливіша за ціну; тихіші вище, якщо про це просили
    const inner = sort;
    sort = (a, b) => b.k - a.k || a.a! - b.a! || inner(a, b);
  }
  if (wallOnly && !category) tests.push((it) => it.gs === WALL);
  const hits = known ? index.filter((it) => tests.every((t) => t(it))).sort(sort) : [];
  if (hits.length || pages.length) return { items: hits, pages, exact: !unknown };
  return { items: ready(), pages, exact: false };
}
