# Адмінка каталогу

Сторінка **https://cooperandhunter.lviv.ua/admin/** (і та сама на **https://cooperandhunter.ternopil.ua/admin/**), вхід за логіном і паролем: товари, ціни (зокрема з Excel), залишки, фото, курс долара і ціна монтажу, журнал заявок, статті, акційні банери, історія змін з відкатом.
Одна адмінка на обидва сайти: зміни однаково потрапляють на cooperandhunter.lviv.ua і cooperandhunter.ternopil.ua.

## Як це працює

```
браузер → nginx /admin/ → сервіс admin/ (127.0.0.1:8789)
                             │ коміт через GitHub API
                             ├─ victorklioba/cooperandhunter     src/data/*.json, public/img/p/a/*.webp
                             └─ victorklioba/cooperandhunter-tr  ті самі файли
                             │ сигнал /var/lib/cooperandhunter-admin/rebuild/<сайт>
                             └─ systemd *-admin-rebuild.path → deploy.sh → сайт оновлено за 1-3 хв
```

- Дані сайту лишаються файлами в репозиторії, тож кожна зміна видна в історії комітів («Адмінка: ...», автор «Адмінка сайту (логін)») і її можна відкотити як звичайний коміт.
- `src/data/settings.json`: курс (`rate`) і ціна стандартного монтажу (`installPrice`).
- `src/data/catalog.json`: кондиціонери, мульти-спліт, канальні, касетні, підлогово-стельові, осушувачі. Ціна `priceUsd` × курс, або фіксована `priceUah`, якщо її задано.
- `src/data/heat-pumps.json`: теплові насоси, ціна лише в грн (`priceUah`).
- `hidden: true`: товар прихований (немає сторінки, пошуку, ціни в prices.json; старі посилання ведуть у розділ).
- Нові товари отримують коди від 700001, фото зберігаються в `public/img/p/a/` (webp до 1200 px). Підходять JPG, PNG, WEBP і HEIC з iPhone: браузер перед відправкою перекодовує фото в JPG.

## Що можна робити

| Дія | Де |
| --- | --- |
| Змінити курс або ціну монтажу | вкладка «Курс і монтаж» |
| Змінити ціну, залишок, показ на сайті | прямо в списку товарів |
| Назва, серія, фото, характеристики, функції | «Детальніше» |
| Фіксована ціна в грн для кондиціонера | «Детальніше» → Ціна → «грн фіксована» |
| Нова модель | «+ Додати товар» або «Детальніше» → «Дублювати» (копія з характеристиками, спершу прихована) |
| Прибрати товар | зняти «На сайті» (можна повернути) або «Видалити» |

| Оновити багато цін одразу | «Завантажити ціни в Excel (CSV)», змінити в Excel, «Оновити ціни з Excel або CSV» (.xlsx або .csv) |
| Заявки з форм обох сайтів | вкладка «Замовлення»: статус (Нова, В роботі, Опрацьована, Скасована), примітка |
| Статті і поради | вкладка «Статті»: нова, редагування, чернетка, видалення |
| Акції на головній | вкладка «Банери»: заголовок, текст, кнопка, фото, колір, сайти (Львів/Тернопіль), дати показу |
| Хто і що змінив, відкат | вкладка «Історія»: «Відкотити» повертає дані цього запису до стану перед ним |

**Ціни з Excel.** У файлі головне колонка «Код»; беруться колонки «Ціна $», «Ціна грн (фіксована)», «Залишок», «На сайті» (так/ні), якщо вони є. Порожня клітинка: без змін, 0 у «Ціна грн»: прибрати фіксовану ціну. Перед застосуванням адмінка показує список змін і рядки, які пропущено (невідомий код, не число). Зміни потрапляють у чернетку, публікує їх звичайна кнопка.

**Замовлення.** Пошта сайту (`mailer/`) дописує кожну заявку в `/var/lib/cooperandhunter-mailer/orders.jsonl` (Тернопіль: `/var/lib/cooperandhunter-tr-mailer/orders.jsonl`), навіть якщо лист не дійшов (тоді позначка «лист не надіслано»). Статуси зберігаються в `/var/lib/cooperandhunter-admin/orders-status.json`. Дані покупців лишаються лише на сервері, у git не потрапляють. Тернопільський журнал адмінка читає через групу `cooperandhunter-tr` (drop-in ставить `setup-vps.sh` тернопільського репозиторію).

**Статті** пишуться в `src/content/articles/<адреса>.md` обох репозиторіїв (правила тексту: docs/ARTICLES.md), фото в `public/img/articles/`. **Банери** в `src/data/banners.json` (спільний файл, поле `sites` вирішує, на якому сайті показувати), фото в `public/img/promo/`. Дати банерів перевіряє збірка сайту: щоранку і після кожного збереження.

**Історія** показує останні 50 змін даних (каталог, курс, банери, статті) з репозиторію Львова, зокрема зроблені не з адмінки. Відкат пише новий коміт в обидва репозиторії; якщо після вибраної зміни ті самі дані змінювали ще, адмінка попередить, що пізніші зміни теж скасуються.

Зміни товарів і курсу копляться в чернетці і зберігаються кнопкою **«Зберегти й опублікувати»**. Після збереження вгорі видно стан кожного сайту: «збирається…» → «опубліковано ✓».
Якщо збереглося не всюди (наприклад, GitHub не відповів), натисни «Зберегти» ще раз: повтор безпечний, дублів не буде.

## Увімкнення на VPS (один раз)

1. **Оновити налаштування серверів** (створить або доповнить `/etc/cooperandhunter-admin.env`, встановить адмінку, systemd і `/admin/` в nginx обох сайтів):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.lviv.ua bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter-tr/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.ternopil.ua bash
   ```
2. **Токен GitHub.** github.com → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:
   - Repository access: *Only select repositories* → `cooperandhunter` і `cooperandhunter-tr`;
   - Repository permissions → **Contents: Read and write** (більше нічого);
   - термін дії: рік (нагадування в календар, щоб оновити).
3. **Логін і пароль** для кожного, хто працює в адмінці (пароль від 12 символів, вводиться приховано):
   ```bash
   sudo -u cooperandhunter node /opt/cooperandhunter/admin-app/admin/passwd.mjs andy
   ```
   Команда виведе рядок `andy:s1....`. Для іншої людини ще раз з іншим логіном. Пароль ніде не зберігається у відкритому вигляді, лише хеш.
4. **Вписати в налаштування:**
   ```bash
   sudo nano /etc/cooperandhunter-admin.env
   # ADMIN_USERS=andy:s1....,viktor:s1....
   # GITHUB_TOKEN=github_pat_...
   # ORIGIN=https://cooperandhunter.lviv.ua,https://cooperandhunter.ternopil.ua
   sudo systemctl restart cooperandhunter-admin
   ```
5. Відкрити https://cooperandhunter.lviv.ua/admin/ або https://cooperandhunter.ternopil.ua/admin/ і увійти.

Адмінка одна (сервіс `cooperandhunter-admin` на VPS), тернопільський nginx веде `/admin/` на неї ж. Каталог, ціни і курс спільні: зберігаєш на будь-якому домені, оновлюються обидва сайти.

Змінити пароль: знову `passwd.mjs` з тим самим логіном і замінити рядок у `ADMIN_USERS`. Забрати доступ: прибрати рядок і `sudo systemctl restart cooperandhunter-admin` (усі сесії скидаються).

## Необов'язково: вхід через Google

Зараз не використовується. Якщо колись знадобиться кнопка «Увійти через Google»: створити OAuth-клієнт (Google Cloud Console → Google Auth Platform → Clients → Web application) з адресами повернення `https://cooperandhunter.lviv.ua/admin/auth/google/callback` і `https://cooperandhunter.ternopil.ua/admin/auth/google/callback`, вписати `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` і `ADMIN_EMAILS` (email через кому) та перезапустити сервіс. Поки ці рядки порожні, кнопки Google на сторінці входу немає.

## Безпека

- Сесія 12 годин у cookie `HttpOnly; Secure; SameSite=Strict`, окрема для кожного домену.
- Вхід за логіном і паролем (хеш scrypt, `ADMIN_USERS`). Ліміт спроб: 10 за хвилину в nginx, 10 невдалих за 15 хв з однієї IP і 50 загалом у сервісі (не діє на IP, з якої за останні 30 днів уже входили).
- Запити зі змінами приймаються лише з адрес у `ORIGIN` (захист від CSRF), сторінки адмінки з суворим CSP і `noindex`.
- У коміти (репозиторії публічні) потрапляє лише ім'я до `@`, а не повна адреса.
- Токен GitHub і хеші паролів лише в `/etc/cooperandhunter-admin.env` (root, 600). Токен має доступ тільки до двох репозиторіїв і тільки до файлів.

## Обслуговування

```bash
systemctl status cooperandhunter-admin                     # стан
journalctl -u cooperandhunter-admin -n 100                 # журнал адмінки
journalctl -u cooperandhunter-admin-rebuild -n 100         # збірки після збереження
sudo systemctl restart cooperandhunter-admin               # після зміни налаштувань
```

Локально (без VPS) тести: `cd admin && npm ci && npm test`.

## Обмеження

- `npm run import:heat-pumps` і `npm run fetch:catalog` перезаписують файли каталогу повністю: зміни з адмінки в цих розділах після них треба перевірити (історія в git).
- Якщо одночасно зберігати з двох вкладок, другу зміну адмінка накладе поверх першої (вона завжди бере свіжу версію з GitHub), але в другій вкладці перед правками варто оновити сторінку.
- Адресу статті після створення змінити не можна (це зламало б посилання).
- Опис моделі для теплових насосів (блоки «Про модель» з сайту виробника) в адмінці не редагується.
