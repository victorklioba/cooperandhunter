# Cooper&Hunter Львів: новий сайт

Новий фронтенд фірмового магазину [cooperandhunter.lviv.ua](https://cooperandhunter.lviv.ua). Статичний сайт на **Astro + Tailwind CSS**, mobile-first, публікується на **GitHub Pages**. Бекенд (`api.cooperandhunter.lviv.ua`) залишається попереднім.

## Що змінилося порівняно зі старим сайтом

- Кожна сторінка (146 шт.) генерується як готовий HTML: пошуковики бачать весь контент, а не порожній `<div id="root">`.
- Повний `sitemap-index.xml` (усі категорії, серії, 110 моделей), `robots.txt`, canonical, Open Graph, JSON-LD (Product, BreadcrumbList, HVACBusiness).
- Адаптивний дизайн: мобільне меню, нижня панель дій (Каталог, Подзвонити, Кошик), без горизонтального скролу.
- Ціна і наявність підтягуються з API при збірці та ще раз оновлюються в браузері при відкритті сторінки.
- Кошик з кількістю товарів (localStorage), оформлення замовлення і форма зворотного зв'язку відправляються на ті самі ендпоінти бекенду.
- Прибрано публічну кнопку «Log in as Admin», зайвий JS (18 МБ dev-бандл замість ~10 КБ скриптів).
- Фото переведено у WebP (2,7 МБ на 110 товарів), PDF-інструкції стиснуто з 327 до 75 МБ.
- Для старих URL (`/catalog/Wall_Conditioners/Vital/...`) створено сторінки-переадресації.

## Дизайн

Візуальна мова «шоурум + технічний паспорт»: теплий світлий фон, чорнильний текст, тонкі лінії замість тіней, реальні фото салону на Калнишевського. Шрифти Onest (український гротеск) і IBM Plex Mono для кодів моделей, цін і характеристик. Синій і червоний з логотипу C&H використовуються як холод і тепло (шкала обігріву серій на головній). Токени кольорів у `src/styles/global.css`.

## Структура

```
src/data/categories.mjs   категорії і серії, мапінг на назви в API
src/data/catalog.json     знімок каталогу (оновлюється при кожній збірці)
src/lib/                  SITE-константи (телефони, курс), робота з каталогом
src/pages/                сторінки: головна, каталог, товар, монтаж, сервіс, контакти, статті, кошик
src/scripts/              клієнтський JS: кошик, live-ціни, форми, меню
scripts/fetch-catalog.mjs завантаження каталогу з API
scripts/postbuild.mjs     redirect-сторінки, robots.txt, manifest
public/img, public/docs   фото товарів і PDF-інструкції
site-analysis/            аналіз структури старого сайту
```

## Команди

```bash
npm ci
npm run dev            # локально: http://localhost:4321/cooperandhunter/
npm run build          # свіжий каталог з API + збірка у dist/
npm run build:offline  # збірка з наявного знімка catalog.json
```

## Деплой

`.github/workflows/deploy.yml` збирає і публікує сайт при push у `main`, щодня о 05:00 UTC (оновлення цін і наявності) і вручну (Actions → Run workflow).

У налаштуваннях репозиторію: **Settings → Pages → Source: GitHub Actions**.

### Власний домен

1. Settings → Pages → Custom domain: `cooperandhunter.lviv.ua`, DNS: CNAME на `victorklioba.github.io` (або A-записи GitHub Pages).
2. Settings → Secrets and variables → Actions → Variables: `SITE_URL=https://cooperandhunter.lviv.ua`, `BASE_PATH=/`.

## Налаштування

- Курс USD→UAH (ціни в API в доларах): `rate` у `src/lib/site.ts` (зараз 46, як на старому сайті).
- Телефони, адреса, графік: `SITE` у `src/lib/site.ts`.
- Нова серія: додати в `src/data/categories.mjs` (поле `api` має збігатися з `subcategory` у бекенді).
