// Спільні налаштування для сайту (src/lib/site.ts) і скриптів збірки (scripts/*.mjs).
// Ціни в API зберігаються в USD, як і на попередньому сайті.
export const RATE = 46;

// Поштовий сервіс для форм (mailer/, лист через SMTP). На VPS deploy.sh задає /api/mail (той самий домен),
// інші збірки (GitHub Pages, локально) шлють заявки на сервіс львівського VPS.
export const MAIL = ((typeof process !== 'undefined' && process.env.MAIL_ENDPOINT) || 'https://cooperandhunter.lviv.ua/api/mail').replace(/\/$/, '');
