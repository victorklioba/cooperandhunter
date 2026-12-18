// Спільні налаштування для сайту (src/lib/site.ts) і скриптів збірки (scripts/*.mjs).
// Курс USD і ціна монтажу зберігаються в settings.json: їх змінює адмінка (admin/), а не код.
// Ціни кондиціонерів у catalog.json в USD (як на попередньому сайті), у грн рахуються за цим курсом.
import settings from './settings.json' with { type: 'json' };
export const RATE = Number(settings.rate) || 46;

// Поштовий сервіс для форм (mailer/, лист через SMTP). На VPS deploy.sh задає /api/mail (той самий домен),
// інші збірки (GitHub Pages, локально) шлють заявки на сервіс львівського VPS.
export const MAIL = ((typeof process !== 'undefined' && process.env.MAIL_ENDPOINT) || 'https://cooperandhunter.lviv.ua/api/mail').replace(/\/$/, '');

// Статті однакові на обох сайтах. Порожньо: canonical на себе. На другому сайті тут адреса першого,
// щоб пошуковики не вважали копії дублями (src/pages/articles/[slug].astro).
/** @type {string} */
export const ARTICLES_CANONICAL = '';

// Який це сайт для акційних банерів (src/data/banners.json, поле sites): 'lviv' або 'ternopil'.
export const SITE_KEY = 'lviv';
