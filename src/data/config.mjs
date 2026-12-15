// Спільні налаштування для сайту (src/lib/site.ts) і скриптів збірки (scripts/*.mjs).
// Ціни в API зберігаються в USD, як і на попередньому сайті.
export const RATE = 46;

// Поштовий сервіс для форм (mailer/, лист через SMTP). На VPS deploy.sh сам задає /api/mail,
// коли сервіс налаштовано. Порожньо: форми йдуть на старий бекенд, як раніше.
export const MAIL = ((typeof process !== 'undefined' && process.env.MAIL_ENDPOINT) || '').replace(/\/$/, '');
