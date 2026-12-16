// Ціна стандартного монтажу настінного кондиціонера (грн): кнопка "Купити з монтажем", кошик і звірка в листі.
// Змінюється в адмінці (src/data/settings.json, installPrice).
import settings from './settings.json' with { type: 'json' };
export const INSTALL_PRICE = Number(settings.installPrice) || 8500;
/** "8 500 грн" для текстів (звичайні пробіли, як у решті текстів сайту). */
export const INSTALL_PRICE_TEXT = `${INSTALL_PRICE.toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, ' ')} грн`;
