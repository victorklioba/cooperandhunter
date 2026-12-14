# Структура сайту cooperandhunter.lviv.ua

Дата аналізу: 14.12.2026. Джерела: живий сайт, sitemap.xml, вихідний код фронтенду (публічний source map) і публічний API каталогу.

## 1. Загальна інформація

| Параметр | Значення |
|---|---|
| Назва | Cooper&Hunter фірмовий магазин (Львів) |
| Title | Cooper&Hunter \| Кондиціонери у Львові \| Cooperandhunter |
| Оператор | Компанія "Еко-СТ", офіційний дистриб'ютор Cooper&Hunter, Львівська та Тернопільська області |
| Адреса | м. Львів, вул. Калнишевського, 16/1 |
| Телефони в шапці | +38 (068) 310-15-65, +38 (032) 245-58-83, +38 (032) 232-42-61 |
| Сервісна лінія | (097) 310-15-65, (096) 310-15-65, пн-пт 9:00-17:00 |
| Технологія | React SPA (Create React App, react-router, Redux, Tailwind, react-intl, Swiper), бекенд API на api.cooperandhunter.lviv.ua |
| Аналітика | Google Analytics G-PV1BBVV1MN, Google Tag Manager GTM-NH9G9Q5K |
| Мова | українська (є заготовка англійської локалі) |
| Обсяг каталогу | 7 категорій, 18 серій, 110 моделей (62 у наявності) |

## 2. Карта сайту (маршрути)

```
/                                   Головна (вітальний текст + новинний блок)
├── /catalog                        те саме, що головна
├── /catalog/:категорія             список моделей категорії
│   ├── /catalog/:категорія/:серія           список моделей серії
│   │   └── /catalog/:категорія/:серія/:модель   картка товару
│   └── /catalog/:категорія/subcategory/:модель  картка товару (для категорій без серій)
├── /about                          Про компанію C&H
├── /installation                   Монтаж
├── /warranty                       Гарантія та сервіс
├── /contacts                       Контакти
├── /articles                       Статті (1 стаття)
├── /backcall                       Зворотний зв'язок (форма)
├── /cart                           Кошик і оформлення замовлення
└── /shipping                       Доставка (прихована, немає в меню)
```

sitemap.xml містить лише 8 URL: `/`, `/backcall`, `/articles`, `/contacts`, `/warranty`, `/installation`, `/about`, `/catalog/Wall_Conditioners`. Серії та картки товарів у sitemap відсутні.

## 3. Наскрізні елементи (на кожній сторінці)

**Шапка**
- Логотип "Cooper&Hunter фірмовий магазин" (посилання на `/`)
- Блок з трьома телефонами
- Іконка кошика з лічильником товарів (`/cart`)
- Головне меню: Фірмовий магазин (`/catalog/Wall_Conditioners`), Про компанію C&H, Монтаж, Гарантія та сервіс, Контакти, Статті, Зворотній звязок

**Ліве бічне меню каталогу (десктоп)**
- Настінні кондиціонери (розгортається): Vital, Veritas, Arctic, Daytona, Supreme Continental, Majesty, VIP, Supreme, Nature, Консольні
- Мульти-спліт системи (розгортається): Зовнішні блоки, Vital(I), Veritas(I), Daytona(I), Supreme Continental(I), Касетні, Консольні, Канальні внутрішні блоки
- Теплові насоси
- Канальні кондиціонери
- Касетні кондиціонери
- Підлогово-стелеві
- Осушувачі повітря
- Банер "Каталог 2025" з посиланням на PDF-каталог
- Приховані в коді (закоментовані): серії Alpha, ICY III, Avalon, Imperial; категорії Air purifiers, Air humidifiers, Heaters, Dehumidifiers

**Мобільна навігація**: кнопка "Каталог" (те саме бічне меню), кнопка дзвінка `tel:+380683101565`, бургер з головним меню, кошик.

**Слайдер** (десктоп): 3 промо-банери з автопрокруткою.

**Новинний блок** внизу контенту: "Глобальні Новини Cooper&Hunter" (cooperandhunter.com/en/news) і "Наша Facebook спільнота" (facebook.com/ecost.lv).

**Футер** (десктоп): дубль головного меню, текст "Cooperandhunter.net is a branded online store of Cooper&Hunter Ukraine.", кнопка "Log in as Admin".

## 4. Інформаційні сторінки

### 4.1 Головна `/`
- H: "Фірмовий магазин Cooper&Hunter в Україні!"
- Текст про "Еко-СТ" як офіційного дистриб'ютора, монтаж у Львівській і Тернопільській областях, повний цикл від підбору до сервісу; посилання на `/about`, `/catalog/Wall_Conditioners`, `/warranty`

### 4.2 Про компанію `/about`
- H1 "Про компанію Cooper&Hunter"
- Розділи: історія бренду (1916, США); асортимент; перехід на R-410 і R-32; виробництво в Джухаї (GREE, Daikin); контроль якості; сертифікати (ISO 9001, ISO 14000, CE, UL, УКРСЕПРО, OHSAS18000); відео YouTube; компресори японських виробників; в Україні з 2002 року; гарантія 2 роки; нові серії 2017-2018 (Veritas, Arctic, Supreme)

### 4.3 Монтаж `/installation`
- H1 "Монтаж кондиціонерів Cooper&Hunter"
- Гарантія 2 роки, розширена 5 років при платному сервісі 1 раз на рік
- Блок ціни: стандартний монтаж (09, 12) 8500 грн (3 м траси, 1 отвір, кронштейни)
- Що таке магістраль, штробування, монтаж у 2 етапи
- "Стандарт" vs "Нестандарт"
- Підготовка приміщення, монтаж техніки, купленої деінде

### 4.4 Гарантія та сервіс `/warranty`
- H1 "Авторизований сервісний центр COOPER&HUNTER"
- Інфоблок: замовлення сервісу (чистка, дренаж, заправка фреоном), телефони, графік, адреса
- Google Maps
- Сервісний центр у Львівській та Тернопільській областях
- H2 "Сервісне обслуговування кондиціонерів Cooper&Hunter" (рекомендація: двічі на рік)

### 4.5 Контакти `/contacts`
- H1 "Фірмовий магазин Cooper&Hunter в Україні"
- Адреса, телефон (068) 310-15-65, Google Maps

### 4.6 Статті `/articles`
- Одна стаття: "Інверторні кондиціонери, переваги та причини популярності сьогодні"
- Розділи: що таке інвертор, енергоефективність A++ (економія 30-40%), робота на обігрів до -15/-25 °C, Wi-Fi, серії за температурним діапазоном, як підібрати потужність (сонячна сторона, техніка, люди), чому купити у нас, CTA з посиланням на `/installation/`

### 4.7 Зворотний зв'язок `/backcall`
- Форма: Ім'я, Телефон, Email, Повідомлення, Google reCAPTCHA, кнопка відправки
- Відправка на `POST /api/v1/BackcallMail`

### 4.8 Кошик `/cart`
- Список товарів (кошик зберігається в localStorage), кнопки "Видалити", "Оформити замовлення", загальна вартість
- Форма замовлення "Моє замовлення": Name, Phone, Email, notes + приховані поля Products, Products_price, Products_code; кнопки "Підтвердити", "Назад"
- Відправка на `POST /api/v1/sendOrderSuccessMail`. Онлайн-оплати немає, це заявка

### 4.9 Доставка `/shipping` (прихована)
- Маршрут існує, але в меню закоментований; показує текст-заглушку з локалі

## 5. Шаблони сторінок каталогу

**Список моделей серії/категорії**: заголовок серії, сітка карток (фото, назва-посилання, площа приміщення за потужністю 07/09: до 25 м², 12: до 35 м², 18: до 50 м², 24: до 70 м², статус "В наявності"/"Закінчився", ціна в грн).

**Картка товару**: назва (H2), фото, ціна, виробник, вага, посилання на PDF-інструкцію серії (крім мульти-спліт), орієнтовна площа, наявність, кнопка "Додати в корзину", блок "Основні функції" (фільтрування, охолодження, осушення, обігрів, вентиляція, іонізація), блок "Основні характеристики" (фреон, потужність, SEER/SCOP, рівень шуму, габарити тощо).

Ціни зберігаються в API в USD і перераховуються на фронтенді за фіксованим курсом 46 грн/$.

## 6. API (бекенд)

| Метод | Призначення |
|---|---|
| `POST /api/v1/getProducts` `{name}` | товари категорії |
| `POST /api/v1/getModels` `{subcategory}` | товари серії |
| `POST /api/v1/getModelsname` `{name}` | одна модель |
| `POST /api/v1/sendOrderSuccessMail` | заявка з кошика |
| `POST /api/v1/BackcallMail` | форма зворотного зв'язку |
| `POST /api/v1/login`, `POST /api/v1/createModels` | адмінка (вхід і додавання товарів) |

Поля товару: name, ItemCode, ParentCode, category, subcategory, Price, Available_in_stock, location, Manufacturer, Product_Weight, main_functions, description.

## 7. Каталог: повний перелік

| Категорія | Серій | Моделей |
|---|---|---|
| Настінні кондиціонери | 10 | 36 |
| Мульти-спліт системи | 8 | 31 |
| Теплові насоси (UNITERM) | 1 | 6 |
| Канальні кондиціонери | 1 | 19 |
| Касетні кондиціонери | 1 | 5 |
| Підлогово-стелеві | 1 | 4 |
| Осушувачі повітря | 1 | 9 |
| **Разом** | | **110** |

Ціна в таблицях: як на сайті (USD × 46), залишок станом на 14.12.2026.

### 3.1 Настінні кондиціонери


#### 3.1.1 Vital  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital`  
Моделей: 5

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXF2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital/CH-S09FTXF2-NG) | 5401 | 23 920 | 167 | 33 |
| [CH-S24FTXF2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital/CH-S24FTXF2-NG) | 5448 | 50 140 | 34 | 59.5 |
| [Кондиціонер CH-S18FTXF2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital/%D0%9A%D0%BE%D0%BD%D0%B4%D0%B8%D1%86%D1%96%D0%BE%D0%BD%D0%B5%D1%80%20CH-S18FTXF2-NG) | 6012 | 34 040 | 70 | 38.5 |
| [CH-S07FTXF2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital/CH-S07FTXF2-NG) | 6016 | 20 700 | 65 | 30 |
| [CH-S12FTXF2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Vital/CH-S12FTXF2-NG) | 6049 | 26 450 | 107 | 34 |

#### 3.1.2 Veritas  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas`  
Моделей: 5

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S24FTXQ2-NG(WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas/CH-S24FTXQ2-NG%28WI-FI%29) | 4956 | 59 340 | 17 | 69 |
| [CH-S07FTXQ2-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas/CH-S07FTXQ2-NG) | 5752 | 25 070 | 34 | 29 |
| [CH-S12FTXQ2-NG(WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas/CH-S12FTXQ2-NG%28WI-FI%29) | 6013 | 30 820 | 79 | 36 |
| [CH-S18FTXQ2-NG (WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas/CH-S18FTXQ2-NG%20%28WI-FI%29) | 6017 | 39 560 | 46 | 47.5 |
| [CH-S09FTXQ2-NG WI-FI](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Veritas/CH-S09FTXQ2-NG%20WI-FI) | 6053 | 29 440 | 77 | 38.5 |

#### 3.1.3 Arctic  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Arctic`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXLA2-NG (WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Arctic/CH-S09FTXLA2-NG%20%28WI-FI%29) | 5805 | 31 280 | 87 | 34 |
| [CH-S12FTXLA2-NG (WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Arctic/CH-S12FTXLA2-NG%20%28WI-FI%29) | 5806 | 34 040 | 59 | 35 |
| [CH-S18FTXLA2-NG (WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Arctic/CH-S18FTXLA2-NG%20%28WI-FI%29) | 5807 | 47 380 | 33 | 44 |
| [CH-S24FTXLA2-NG (WI-FI)](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Arctic/CH-S24FTXLA2-NG%20%28WI-FI%29) | 5808 | 61 180 | 19 | 58 |

#### 3.1.4 Daytona  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Daytona`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXD2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Daytona/CH-S09FTXD2-WP) | 4614 | 32 660 | 2 | 38 |
| [CH-S12FTXD2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Daytona/CH-S12FTXD2-WP) | 4615 | 35 420 | 1 | 42 |
| [CH-S18FTXD2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Daytona/CH-S18FTXD2-WP) | 4617 | 47 840 | 2 | 59 |
| [CH-S24FTXD2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Daytona/CH-S24FTXD2-WP) | 4618 | 61 640 | 2 | 71 |

#### 3.1.5 Supreme Continental  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme%20Continental`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S12FTXAL2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme%20Continental/CH-S12FTXAL2-WP) | 5404 | 36 800 | 17 | 39.5 |
| [CH-S24FTXAL2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme%20Continental/CH-S24FTXAL2-WP) | 5406 | 65 320 | 4 | 58.5 |
| [CH-S18FTXAL2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme%20Continental/CH-S18FTXAL2-WP) | 6035 | 51 520 | 3 | 55 |
| [CH-S09FTXAL2-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme%20Continental/CH-S09FTXAL2-WP) | 6068 | 34 960 | 25 | 37.5 |

#### 3.1.6 Majesty  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Majesty`  
Моделей: 2

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXAM-SC](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Majesty/CH-S09FTXAM-SC) | 6141 | 33 580 | 2 | 34.5 |
| [CH-S09FTXAM-GD](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Majesty/CH-S09FTXAM-GD) | 6149 | 33 580 | 2 | 34.5 |

#### 3.1.7 VIP  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/VIP`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXHV-B-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/VIP/CH-S09FTXHV-B-NG) | 1845 | 58 650 | 0 | 36 |
| [CH-S12FTXHV-B-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/VIP/CH-S12FTXHV-B-NG) | 4481 | 60 260 | 1 | 39 |
| [CH-S18FTXHV-B-NG](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/VIP/CH-S18FTXHV-B-NG) | 4580 | 67 390 | 0 | 64 |

#### 3.1.8 Supreme  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXAM2S-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme/CH-S09FTXAM2S-WP) | 4720 | 47 380 | 1 | 57.5 |
| [CH-S12FTXAM2S-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme/CH-S12FTXAM2S-WP) | 4721 | 49 220 | 0 | 58 |
| [CH-S18FTXAM2S-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme/CH-S18FTXAM2S-WP) | 4722 | 63 940 | 0 | 81 |
| [CH-S24FTXAM2S-WP](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Supreme/CH-S24FTXAM2S-WP) | 4723 | 73 140 | 5 | 81 |

#### 3.1.9 Nature  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Nature`  
Моделей: 2

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-12FTXAN-BL](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Nature/CH-12FTXAN-BL) | 6347 | 37 490 | 1 | 44.5 |
| [Модуль подачі свіжого повітря для кондиціонерів серії NATURE Cooper&Hunter CH-HRV030S-BL FRESH AIR Kit BLACK](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Nature/%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C%20%D0%BF%D0%BE%D0%B4%D0%B0%D1%87%D1%96%20%D1%81%D0%B2%D1%96%D0%B6%D0%BE%D0%B3%D0%BE%20%D0%BF%D0%BE%D0%B2%D1%96%D1%82%D1%80%D1%8F%20%D0%B4%D0%BB%D1%8F%20%D0%BA%D0%BE%D0%BD%D0%B4%D0%B8%D1%86%D1%96%D0%BE%D0%BD%D0%B5%D1%80%D1%96%D0%B2%20%D1%81%D0%B5%D1%80%D1%96%D1%97%20NATURE%20Cooper%26Hunter%20CH-HRV030S-BL%20FRESH%20AIR%20Kit%20BLACK) | 6348 | 9 660 | 1 | 1.8 |

#### 3.1.10 Консольні  
URL: `https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Consol`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FVX-NG WI-FI](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Consol/CH-S09FVX-NG%20WI-FI) | 4589 | 37 260 | 7 | 43 |
| [CH-S18FVX-NG  WI-FI](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Consol/CH-S18FVX-NG%20%20WI-FI) | 4926 | 55 200 | 4 | 61.5 |
| [CH-S12FVX2-NG WI-FI](https://cooperandhunter.lviv.ua/catalog/Wall_Conditioners/Consol/CH-S12FVX2-NG%20WI-FI) | 6334 | 39 560 | 3 | 46 |

### 3.2 Мульти-спліт системи


#### 3.2.1 Зовнішні блоки  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External`  
Моделей: 7

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [Зовнішній блок CHML-U21RK3-NG](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U21RK3-NG) | 4476 | 68 080 | 15 | 52 |
| [Зовнішній блок CHML-U18RK2-NG																](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U18RK2-NG%09%09%09%09%09%09%09%09%09%09%09%09%09%09%09%09) | 4538 | 51 060 | 27 | 50 |
| [Зовнішній блок CHML-U42RK5](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U42RK5) | 4539 | 110 400 | 5 | 94 |
| [Зовнішній блок CHML-U24RK3-NG](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U24RK3-NG) | 4540 | 74 980 | 26 | 68 |
| [Зовнішній блок CHML-U28RK4-NG](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U28RK4-NG) | 4557 | 78 660 | 22 | 55.5 |
| [Зовнішній блок CHML-U14RK2-NG															](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U14RK2-NG%09%09%09%09%09%09%09%09%09%09%09%09%09%09%09) | 4570 | 48 300 | 19 | 43 |
| [Зовнішній блок CHML-U36RK4](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/External/%D0%97%D0%BE%D0%B2%D0%BD%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20CHML-U36RK4) | 4928 | 105 800 | 4 | 94 |

#### 3.2.2 Vital(I)  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Vital%28I%29`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S18FTXF-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Vital%28I%29/CH-S18FTXF-NG%28I%29) | 5465 | 16 560 | 0 | 13.5 |
| [CH-S12FTXF-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Vital%28I%29/CH-S12FTXF-NG%28I%29) | 5466 | 14 030 | 15 | 8 |
| [CH-S09FTXF2-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Vital%28I%29/CH-S09FTXF2-NG%28I%29) | 6027 | 11 960 | 62 | 8.5 |

#### 3.2.3 Veritas(I)  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29`  
Моделей: 5

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S12FTXQ-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29/CH-S12FTXQ-NG%28I%29) | 4989 | 14 260 | 22 | 12.5 |
| [CHML-S18FTXQ-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29/CHML-S18FTXQ-NG%28I%29) | 4990 | 17 480 | 2 | 16 |
| [ CH-S07FTXQ(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29/%20CH-S07FTXQ%28I%29) | 5927 | 12 650 | 7 | 9.7 |
| [ CH-S09FTXQ2-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29/%20CH-S09FTXQ2-NG%28I%29) | 6076 | 13 340 | 80 | 9.5 |
| [ CH-S24FTXQ2-NG(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Veritas%28I%29/%20CH-S24FTXQ2-NG%28I%29) | 6123 | 20 700 | 0 | 19 |

#### 3.2.4 Daytona(I)  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Daytona%28I%29`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXD-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Daytona%28I%29/CH-S09FTXD-WP%28I%29) | 5688 | 19 320 | 2 | 11 |
| [CH-S12FTXD-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Daytona%28I%29/CH-S12FTXD-WP%28I%29) | 5944 | 20 240 | 1 | 11 |
| [CH-S18FTXD-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Daytona%28I%29/CH-S18FTXD-WP%28I%29) | 6052 | 24 840 | 0 | 13.5 |

#### 3.2.5 Supreme Continental(I)  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Supreme%20Continental%28I%29`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-S09FTXAL2-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Supreme%20Continental%28I%29/CH-S09FTXAL2-WP%28I%29) | 5972 | 20 700 | 0 | 10.5 |
| [CH-S12FTXAL2-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Supreme%20Continental%28I%29/CH-S12FTXAL2-WP%28I%29) | 6098 | 21 620 | 5 | 10.5 |
| [CH-S18FTXAL2-WP(I)](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Supreme%20Continental%28I%29/CH-S18FTXAL2-WP%28I%29) | 6273 | 25 760 | 0 | 0 |

#### 3.2.6 Касетні внутрішні блоки  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Cassette%20air%20conditioners%28I%29`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [В. б. касетного типу CHML- IC18RK2+TF05](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Cassette%20air%20conditioners%28I%29/%D0%92.%20%D0%B1.%20%D0%BA%D0%B0%D1%81%D0%B5%D1%82%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-%20IC18RK2%2BTF05) | 6062 | 30 820 | 0 | 0 |
| [В. б. касетного типу CHML- ІС24RK2+TF06](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Cassette%20air%20conditioners%28I%29/%D0%92.%20%D0%B1.%20%D0%BA%D0%B0%D1%81%D0%B5%D1%82%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-%20%D0%86%D0%A124RK2%2BTF06) | 6064 | 37 720 | 0 | 0 |
| [В. б. касетного типу CHML- ІС12RK2+TF05](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Cassette%20air%20conditioners%28I%29/%D0%92.%20%D0%B1.%20%D0%BA%D0%B0%D1%81%D0%B5%D1%82%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-%20%D0%86%D0%A112RK2%2BTF05) | 6329 | 28 290 | 0 | 0 |

#### 3.2.7 Консольні внутрішні блоки  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Consol%28I%29`  
Моделей: 3

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [Внутрішній блок консольного типу CHML-IK09RK](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Consol%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%BE%D0%BD%D1%81%D0%BE%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-IK09RK) | 5525 | 19 320 | 2 | 0 |
| [Внутрішній блок консольного типу CHML-IK18RK](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Consol%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%BE%D0%BD%D1%81%D0%BE%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-IK18RK) | 5536 | 26 220 | 0 | 0 |
| [Внутрішній блок консольного типу CHML-IK12RK](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Consol%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%BE%D0%BD%D1%81%D0%BE%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-IK12RK) | 5557 | 21 160 | 2 | 0 |

#### 3.2.8 Канальні внутрішні блоки  
URL: `https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Duct%20air%20conditioners%28I%29`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [Внутрішній блок канального типу CHML-ID24RK](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Duct%20air%20conditioners%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-ID24RK) | 6026 | 32 844 | 0 | 0 |
| [Внутрішній блок канального типу CHML-ID09RK2](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Duct%20air%20conditioners%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-ID09RK2) | 6097 | 22 540 | 0 | 0 |
| [Внутрішній блок канального типу CHML-ID12RK2](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Duct%20air%20conditioners%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-ID12RK2) | 6103 | 23 920 | 1 | 0 |
| [Внутрішній блок канального типу CHML-ID18RK2](https://cooperandhunter.lviv.ua/catalog/Multi_split_Systems/Duct%20air%20conditioners%28I%29/%D0%92%D0%BD%D1%83%D1%82%D1%80%D1%96%D1%88%D0%BD%D1%96%D0%B9%20%D0%B1%D0%BB%D0%BE%D0%BA%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%BE%D0%B3%D0%BE%20%D1%82%D0%B8%D0%BF%D1%83%20CHML-ID18RK2) | 6228 | 29 440 | 0 | 0 |

### 3.3 Теплові насоси
URL: `https://cooperandhunter.lviv.ua/catalog/Heat_pumps`  
Моделей: 6

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [Тепловий насос CH-HP8.0SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP8.0SIRK4) | 5524 | 215 280 | 0 | 144 |
| [Тепловий насос CH-HP6.0SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP6.0SIRK4) | 5757 | 204 240 | 0 | 117 |
| [Тепловий насос CH-HP12SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP12SIRK4) | 6024 | 226 320 | 0 | 172 |
| [Тепловий насос CH-HP16SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP16SIRK4) | 6060 | 237 360 | 1 | 172 |
| [Тепловий насос CH-HP10SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP10SIRK4) | 6211 | 220 800 | 0 | 144 |
| [Тепловий насос CH-HP14SIRK4](https://cooperandhunter.lviv.ua/catalog/Heat_pumps/subcategory/%D0%A2%D0%B5%D0%BF%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9%20%D0%BD%D0%B0%D1%81%D0%BE%D1%81%20CH-HP14SIRK4) | 6343 | 231 840 | 0 | 172 |

### 3.4 Канальні кондиціонери
URL: `https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners`  
Моделей: 19

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [канальний інвертер CH-IDH140PNK|CH-IU140NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH140PNK%7CCH-IU140NM) | 5090 | 161 460 | 0 | 0 |
| [канальний інвертер CH-IDS035PNK|CH-IU035NK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDS035PNK%7CCH-IU035NK) | 5130 | 63 020 | 0 | 0 |
| [канальний інвертер CH-IDH100PNK|CH-IU100NK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH100PNK%7CCH-IU100NK) | 5146 | 138 920 | 0 | 0 |
| [канальний інвертер CH-IDS071PNK|CH-IU071NK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDS071PNK%7CCH-IU071NK) | 5147 | 95 220 | 0 | 0 |
| [канальний інвертер CH-IDH50PNK|CH-IU50NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH50PNK%7CCH-IU50NM) | 5170 | 74 382 | 0 | 0 |
| [канальний інвертер CH-IDH160PNK|CH-IU160NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH160PNK%7CCH-IU160NM) | 5296 | 183 080 | 0 | 0 |
| [ канальний інвертер CH-IDH125PNK|CH-IU125NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH125PNK%7CCH-IU125NM) | 5574 | 146 280 | 0 | 0 |
| [канальний інвертер CH-IDH160PRK|CH-IU160RM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH160PRK%7CCH-IU160RM) | 5167 | 184 000 | 0 | 0 |
| [канальний інвертер CH-IDH100PRK|CH-IU100RM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH100PRK%7CCH-IU100RM) | 5316 | 149 040 | 0 | 0 |
| [канальний інвертер CH-IDH071PRK|CH-IU071RK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH071PRK%7CCH-IU071RK) | 5523 | 97 796 | 0 | 0 |
| [канальний інвертер CH-IDS035PRK|CH-IU035RK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDS035PRK%7CCH-IU035RK) | 5874 | 64 400 | 3 | 0 |
| [ канальний вис.інвертер CH-IDH160PRK2|CH-IU160RM2](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%B2%D0%B8%D1%81.%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH160PRK2%7CCH-IU160RM2) | 6125 | 184 000 | 0 | 0 |
| [ канальний вис.інвертер CH-IDH140PRK2|CH-IU140RM2](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%B2%D0%B8%D1%81.%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH140PRK2%7CCH-IU140RM2) | 6131 | 167 900 | 0 | 0 |
| [ канальний вис.інвертер CH-IDH100PRK2|CH-IU100RM2](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%B2%D0%B8%D1%81.%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IDH100PRK2%7CCH-IU100RM2) | 6235 | 152 720 | 2 | 0 |
| [ канальний CH-DH100PNK|CH-U100NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-DH100PNK%7CCH-U100NM) | 5168 | 86 250 | 0 | 0 |
| [ канальний CH-D071PNK|CH-U071NK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-D071PNK%7CCH-U071NK) | 5616 | 71 760 | 0 | 0 |
| [ канальний CH-DH140PNK|CH-U140NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-DH140PNK%7CCH-U140NM) | 5622 | 111 228 | 0 | 0 |
| [ канальний CH-DH160PNK|CH-U160NM](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-DH160PNK%7CCH-U160NM) | 5926 | 133 860 | 0 | 0 |
| [ канальний CH-D050PNK|CH-U050NK](https://cooperandhunter.lviv.ua/catalog/Duct_air_conditioners/subcategory/%20%D0%BA%D0%B0%D0%BD%D0%B0%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-D050PNK%7CCH-U050NK) | 5962 | 56 534 | 0 | 0 |

### 3.5 Касетні кондиціонери
URL: `https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners`  
Моделей: 5

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [CH-IC071RK2|CH-IU071RK2](https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners/subcategory/CH-IC071RK2%7CCH-IU071RK2) | 6043 | 110 400 | 11 | 0 |
| [CH- IC100RK2|CH-IU100RM2](https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners/subcategory/CH-%20IC100RK2%7CCH-IU100RM2) | 5970 | 151 800 | 6 | 0 |
| [CH- IC160RK2|CH-IU160RM2](https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners/subcategory/CH-%20IC160RK2%7CCH-IU160RM2) | 5984 | 180 320 | 14 | 0 |
| [CH-IC050RK2|CH-IU050RK2](https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners/subcategory/CH-IC050RK2%7CCH-IU050RK2) | 6015 | 86 480 | 4 | 0 |
| [CH- IC035RK2|CH-IU035RK2](https://cooperandhunter.lviv.ua/catalog/Cassette_air_conditioners/subcategory/CH-%20IC035RK2%7CCH-IU035RK2) | 6059 | 71 300 | 3 | 0 |

### 3.6 Підлогово-стелеві
URL: `https://cooperandhunter.lviv.ua/catalog/Floor_to_ceiling`  
Моделей: 4

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [п|стельовий інвертер CH-IF160RK2|CH-IU160RM2](https://cooperandhunter.lviv.ua/catalog/Floor_to_ceiling/subcategory/%D0%BF%7C%D1%81%D1%82%D0%B5%D0%BB%D1%8C%D0%BE%D0%B2%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IF160RK2%7CCH-IU160RM2) | 6051 | 177 100 | 0 | 0 |
| [п|стельовий інвертер CH-IF100RK2|CH-IU100RM2](https://cooperandhunter.lviv.ua/catalog/Floor_to_ceiling/subcategory/%D0%BF%7C%D1%81%D1%82%D0%B5%D0%BB%D1%8C%D0%BE%D0%B2%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IF100RK2%7CCH-IU100RM2) | 6101 | 156 400 | 0 | 0 |
| [п|стельовий інвертер CH-IF071RK2|CH-IU071RK2](https://cooperandhunter.lviv.ua/catalog/Floor_to_ceiling/subcategory/%D0%BF%7C%D1%81%D1%82%D0%B5%D0%BB%D1%8C%D0%BE%D0%B2%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IF071RK2%7CCH-IU071RK2) | 6291 | 112 700 | 0 | 0 |
| [п|стельовий інвертер CH-IF140RK2|CH-IU140RM2](https://cooperandhunter.lviv.ua/catalog/Floor_to_ceiling/subcategory/%D0%BF%7C%D1%81%D1%82%D0%B5%D0%BB%D1%8C%D0%BE%D0%B2%D0%B8%D0%B9%20%D1%96%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80%20CH-IF140RK2%7CCH-IU140RM2) | 6350 | 171 120 | 0 | 0 |

### 3.7 Осушувачі повітря
URL: `https://cooperandhunter.lviv.ua/catalog/Air_dryers`  
Моделей: 9

| Модель | Код | Ціна, грн | Залишок | Вага, кг |
|---|---|---|---|---|
| [Осушувач мобільний СH-D025WD NEW (60л|доба)](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D025WD%20NEW%20%2860%D0%BB%7C%D0%B4%D0%BE%D0%B1%D0%B0%29) | 4515 | 106 996 | 0 | 50 |
| [Осушувач мобільний СH-D042WD NEW (120л|доба)](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D042WD%20NEW%20%28120%D0%BB%7C%D0%B4%D0%BE%D0%B1%D0%B0%29) | 4516 | 107 686 | 1 | 55 |
| [Осушувач мобільний СH-D060WD NEW (144л|доба)](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D060WD%20NEW%20%28144%D0%BB%7C%D0%B4%D0%BE%D0%B1%D0%B0%29) | 4517 | 0 | 0 | 95 |
| [Осушувач мобільний СH-D105WD(3ф) NEW (252л|доба)](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D105WD%283%D1%84%29%20NEW%20%28252%D0%BB%7C%D0%B4%D0%BE%D0%B1%D0%B0%29) | 4521 | 263 120 | 0 | 105 |
| [Осушувач мобільний СH-D155WD(3ф) NEW (372л|доба)](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D155WD%283%D1%84%29%20NEW%20%28372%D0%BB%7C%D0%B4%D0%BE%D0%B1%D0%B0%29) | 4522 | 355 028 | 0 | 115 |
| [Осушувач мобільний CH-D009WD8-20LD](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-D009WD8-20LD) | 5096 | 15 042 | 2 | 10.5 |
| [Осушувач мобільний CH-D005WD8-12LD](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20CH-D005WD8-12LD) | 5097 | 12 190 | 0 | 10.5 |
| [Осушувач мобільний СH-D014WD8-30LD](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20%D0%BC%D0%BE%D0%B1%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D0%B9%20%D0%A1H-D014WD8-30LD) | 5982 | 20 516 | 1 | 15.5 |
| [Осушувач CH-D90FP](https://cooperandhunter.lviv.ua/catalog/Air_dryers/subcategory/%D0%9E%D1%81%D1%83%D1%88%D1%83%D0%B2%D0%B0%D1%87%20CH-D90FP) | 6036 | 109 342 | 0 | 60 |

## 8. Технічні та SEO-спостереження

1. **Немає SEO-рендерингу**: сайт віддає порожній `<div id="root">`, весь контент через JavaScript. Пошуковики й соцмережі бачать лише загальні meta.
2. **Sitemap неповний**: 8 URL з понад 140 реальних сторінок (серії + 110 карток товарів).
3. **На продакшені dev-збірка** (`/static/js/bundle.js` 18 МБ) з публічним source map: весь вихідний код фронтенду доступний будь-кому, сторінки вантажаться повільно.
4. **Кнопка "Log in as Admin" у футері** відкрита для всіх відвідувачів.
5. **Курс 46 грн/$ зашитий у код**, ціни не оновлюються автоматично.
6. **Биті та чужі посилання**: `/prodazha/konditsionery-bytovye/...` (такого маршруту немає), посилання на сторонній сайт cooper-hunter.com.ua.
7. **Розбіжності в контактах**: у сервісі текст "(096) 310-15-65", а посилання tel: на 097; у футері "Cooperandhunter.net"; у тексті монтажу згадано "виїзд за межі Києва".
8. **Дрібні помилки**: "Косольні", "Зворотній звязок", `lang="ua"` замість `uk`, у Title однаковий текст на сторінках каталогу.
9. **Помилки в даних**: одна модель зі словом "Кондиціонер" у назві, серія осушувачів з кириличною "С" у коді `СH-D014WD8-30LD`.
