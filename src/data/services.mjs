// Послуги (src/data/services.json, редагує адмінка, вкладка «Послуги»): що входить у стандартний монтаж,
// додаткові роботи з цінами і роботи сервісного центру. Ціна стандартного монтажу в settings.json.
import data from './services.json' with { type: 'json' };

/** @typedef {{ title: string, price: number, unit: string }} PricedItem */

const fmt = (n) => `${Number(n).toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, ' ')} грн`;

/** Ціна для показу: "від 1 200 грн за метр" або "" (ціна 0: не показуємо, уточнюйте). */
export function servicePrice(/** @type {PricedItem} */ s) {
  if (!(Number(s.price) > 0)) return '';
  return `від ${fmt(s.price)}${s.unit ? ` ${s.unit}` : ''}`;
}

/** @type {string[]} */
export const INSTALL_INCLUDES = data.install?.includes ?? [];
/** @type {PricedItem[]} */
export const INSTALL_EXTRAS = data.install?.extras ?? [];
/** @type {PricedItem[]} */
export const SERVICES = data.service ?? [];
