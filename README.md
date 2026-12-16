# Cooper&Hunter Львів: новий сайт

Новий фронтенд фірмового магазину [cooperandhunter.lviv.ua](https://cooperandhunter.lviv.ua). Статичний сайт на **Astro + Tailwind CSS**, mobile-first. Публікується на **GitHub Pages** або на **власному VPS** (nginx). Каталог береться зі знімка `src/data/catalog.json` (старий бекенд `api.cooperandhunter.lviv.ua` вимкнено), заявки з форм надсилає листом `mailer/` на VPS. Товари, ціни, залишки, фото і курс змінюються в адмінці `/admin/` ([docs/ADMIN.md](docs/ADMIN.md)).

- Запуск на VPS: [коротка інструкція](docs/VPS-QUICKSTART.md) і [детальна інструкція](docs/VPS.md)
- Оновлення сайту на VPS: [docs/VPS.md, розділ 6](docs/VPS.md#6-як-оновити-сайт-на-vps)
- Публікація на GitHub Pages: розділ [Деплой на GitHub Pages](#деплой-на-github-pages)

## Що змінилося порівняно зі старим сайтом

- Кожна сторінка (146 шт.) генерується як готовий HTML: пошуковики бачать весь контент, а не порожній `<div id="root">`.
- Повний `sitemap-index.xml` (усі категорії, серії і моделі), `robots.txt`, `llms.txt`, canonical, Open Graph з JPG-прев'ю, JSON-LD (Product, BreadcrumbList, HVACBusiness, FAQPage, BlogPosting). Статті в `src/content/articles/*.md` з RSS, як додати нову: [docs/ARTICLES.md](docs/ARTICLES.md).
- Адаптивний дизайн: мобільне меню, нижня панель дій (Каталог, Подзвонити, Кошик), без горизонтального скролу.
- Ціни й наявність з `src/data/catalog.json` (кондиціонери) і `src/data/heat-pumps.json` (теплові насоси), курс і монтаж з `src/data/settings.json`; усе це редагує адмінка `admin/` ([docs/ADMIN.md](docs/ADMIN.md)). Кошик звіряє збережені ціни з `/prices.json`.
- Кошик з кількістю товарів (localStorage). Замовлення і форма зворотного зв'язку надсилаються листом через SMTP сервісом `mailer/` на VPS ([docs/MAIL.md](docs/MAIL.md)).
- Прибрано публічну кнопку «Log in as Admin», зайвий JS (18 МБ dev-бандл замість ~10 КБ скриптів).
- Фото переведено у WebP, PDF-інструкції стиснуто з 327 до 75 МБ.
- Для старих URL (`/catalog/Wall_Conditioners/Vital/...`) створено сторінки-переадресації.

## Дизайн

Інтерфейс сучасного інтернет-магазину (за аналізом Vencon, Comfy, Hotline, Епіцентр, Foxtrot): білий фон, фірмові синій і червоний C&H, шрифт Onest. Пошук у шапці з підказками, фільтри в сайдбарі (площа, обігрів при морозі, Wi-Fi, наявність, серія), картки з ключовими характеристиками і червоною кнопкою «Купити». Відмінність від конкурентів: кнопка «Купити з монтажем» (+8 500 грн) для настінних моделей до 35 м². Токени кольорів у `src/styles/global.css`.

## Залежності

| Що | Версія | Де зафіксовано |
|---|---|---|
| Node.js | ≥ 22.23.4 (лінія 22 LTS) | `.nvmrc`, `package.json` → `engines` |
| npm | ≥ 10 | `package.json` → `engines` |
| npm-пакети | точні версії | `package-lock.json` (ставити через `npm ci`) |

Основні пакети: `astro`, `tailwindcss` + `@tailwindcss/vite`, `@astrojs/sitemap`, `@fontsource-variable/onest`. Для збірки також потрібен `sharp` (OG-картинки), тому `npm ci` без `--omit=dev`.

Для VPS додатково: nginx, certbot, git, systemd. Повний список і вимоги до сервера: [docs/VPS.md](docs/VPS.md#2-вимоги-до-vps).

## Структура

```
src/data/categories.mjs   категорії і серії, мапінг на назви в API
src/data/catalog.json     кондиціонери (ціни в USD або фіксовані грн, залишки), редагує адмінка
src/data/heat-pumps.json  теплові насоси: моделі й ціни (грн), спершу з cooperhunter-centre.com.ua, далі в адмінці
src/data/settings.json    курс USD→UAH і ціна монтажу (адмінка)
src/data/items.mjs        спільні правила: прихований товар, ціна в грн
src/data/config.mjs       курс для сайту і скриптів (з settings.json), адреса пошти
admin/                    адмінка /admin/ на VPS (docs/ADMIN.md)
src/data/faq.mjs          питання і відповіді (FAQ на головній + FAQPage)
src/lib/                  SITE-константи (телефони, адреса), робота з каталогом
src/pages/                сторінки: головна, каталог, товар, монтаж, сервіс, контакти, статті, кошик
src/scripts/              клієнтський JS: кошик, live-ціни, пошук, форми, меню
scripts/fetch-catalog.mjs завантаження каталогу зі старого API (вручну: npm run fetch:catalog; API вимкнено)
scripts/import-heat-pumps.mjs  оновлення теплових насосів: npm run import:heat-pumps
scripts/postbuild.mjs     redirect-сторінки, robots.txt, manifest, llms.txt
scripts/og-images.mjs     JPG-прев'ю для соцмереж
public/img, public/docs   фото товарів і PDF-інструкції
deploy/                   запуск на VPS: setup, збірка, відкат, nginx, systemd
docs/                     інструкції
site-analysis/            аналіз структури старого сайту
```

## Команди

```bash
npm ci
npm run dev            # локально: http://localhost:4321/cooperandhunter/
npm run check          # перевірка типів
npm run build          # збірка у dist/ (каталог зі знімка в репозиторії)
npm run fetch:catalog  # вручну: знімок зі старого API (зараз вимкнено)
```

Для збірки під власний домен: `SITE_URL=https://cooperandhunter.lviv.ua BASE_PATH=/ npm run build`.

## Деплой на GitHub Pages

`.github/workflows/deploy.yml` збирає і публікує сайт при push у `main` і вручну (Actions → Run workflow).

У налаштуваннях репозиторію: **Settings → Pages → Source: GitHub Actions**.

Власний домен на Pages:

1. Settings → Pages → Custom domain: `cooperandhunter.lviv.ua`, DNS: CNAME на `victorklioba.github.io` (або A-записи GitHub Pages).
2. Settings → Secrets and variables → Actions → Variables: `SITE_URL=https://cooperandhunter.lviv.ua`, `BASE_PATH=/`.

## Деплой на VPS

Одна команда на чистому Ubuntu/Debian сервері:

```bash
curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
  | sudo DOMAIN=cooperandhunter.lviv.ua EMAIL=твоя@пошта bash
```

Оновити сайт зараз (нові коміти в `main` і так з'являються самі за ~10 хв):

```bash
sudo systemctl start cooperandhunter-build
```

Деталі: [docs/VPS-QUICKSTART.md](docs/VPS-QUICKSTART.md), [docs/VPS.md](docs/VPS.md) (оновлення: розділ 6).

## Налаштування

- Курс USD→UAH (ціни кондиціонерів у catalog.json у доларах) і ціна монтажу: `src/data/settings.json`, змінюються в адмінці (вкладка «Курс і монтаж»).
- Телефони, адреса, графік: `SITE` у `src/lib/site.ts`.
- Нова серія: додати в `src/data/categories.mjs` (поле `api` має збігатися з `subcategory` у бекенді).
