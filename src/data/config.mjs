// Спільні налаштування для сайту (src/lib/site.ts) і скриптів збірки (scripts/*.mjs).
// Курс USD і ціна монтажу зберігаються в settings.json: їх змінює адмінка (admin/), а не код.
// Ціни кондиціонерів у catalog.json в USD (як на попередньому сайті), у грн рахуються за цим курсом.
import settings from './settings.json' with { type: 'json' };
export const RATE = Number(settings.rate) || 46;

// Поштовий сервіс для форм (mailer/, лист через SMTP). На VPS deploy.sh задає /api/mail (той самий домен),
// інші збірки (локально) шлють заявки на сервіс львівського VPS.
export const MAIL = ((typeof process !== 'undefined' && process.env.MAIL_ENDPOINT) || 'https://cooperandhunter.lviv.ua/api/mail').replace(/\/$/, '');

// Статті однакові на обох сайтах. Порожньо: canonical на себе. На другому сайті тут адреса першого,
// щоб пошуковики не вважали копії дублями (src/pages/articles/[slug].astro).
/** @type {string} */
export const ARTICLES_CANONICAL = '';

// Який це сайт для акційних банерів (src/data/banners.json, поле sites): 'lviv' або 'ternopil'.
export const SITE_KEY = 'lviv';

// Каталог виробника (PDF у public/docs): меню, головна, сторінка товару, llms.txt. Новий рік: поклади файл і зміни тут.
export const CATALOG_PDF = { href: '/docs/cooper-hunter-catalog-2025.pdf', year: 2025 };

// Google Analytics 4 (Measurement ID, G-...). Порожньо: аналітики на сайті немає.
export const GA_ID = 'G-PV1BBVV1MN';
