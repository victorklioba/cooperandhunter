// Поточні ціни в грн за кодом товару зі знімка каталогу. Кошик звіряє з ними збережені ціни,
// а поштовий сервіс (mailer/, PRICES_FILE) позначає в листі ціни, що відрізняються від сайту.
import { products } from '../lib/catalog';
import { INSTALL_PRICE } from '../data/install.mjs';

export function GET() {
  const items: Record<string, number> = {};
  for (const p of products) if (p.code > 0) items[String(p.code)] = p.price > 0 ? p.price : 0;
  return new Response(JSON.stringify({ install: INSTALL_PRICE, items }), { headers: { 'Content-Type': 'application/json' } });
}
