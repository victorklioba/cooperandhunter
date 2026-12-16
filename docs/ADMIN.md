# Адмінка каталогу

Сторінка **https://cooperandhunter.lviv.ua/admin/** (і та сама на **https://cooperandhunter.ternopil.ua/admin/**), вхід через Google: товари, ціни, залишки, фото, курс долара і ціна монтажу.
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

Зміни копляться в чернетці і зберігаються кнопкою **«Зберегти й опублікувати»**. Після збереження вгорі видно стан кожного сайту: «збирається…» → «опубліковано ✓».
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
3. **Вхід через Google** (розділ нижче): отримати Client ID і Client secret.
4. **Вписати в налаштування:**
   ```bash
   sudo nano /etc/cooperandhunter-admin.env
   # GOOGLE_CLIENT_ID=....apps.googleusercontent.com
   # GOOGLE_CLIENT_SECRET=GOCSPX-...
   # ADMIN_EMAILS=адмін@gmail.com,менеджер@gmail.com
   # GITHUB_TOKEN=github_pat_...
   # ORIGIN=https://cooperandhunter.lviv.ua,https://cooperandhunter.ternopil.ua
   sudo systemctl restart cooperandhunter-admin
   ```
5. Відкрити https://cooperandhunter.lviv.ua/admin/ або https://cooperandhunter.ternopil.ua/admin/ і натиснути «Увійти через Google».

Адмінка одна (сервіс `cooperandhunter-admin` на VPS), тернопільський nginx веде `/admin/` на неї ж. Каталог, ціни і курс спільні: зберігаєш на будь-якому домені, оновлюються обидва сайти.

## Google: OAuth-клієнт (10 хвилин, безкоштовно)

1. https://console.cloud.google.com → угорі вибір проєкту → **New project** → назва `Cooper&Hunter admin` → Create.
2. Меню → **Google Auth Platform** (або APIs & Services → OAuth consent screen) → **Get started**:
   - App name: `Cooper&Hunter адмінка`, User support email: твоя пошта → Next;
   - Audience: **External** → Next; Contact information: твоя пошта → Next → погодитись → **Create**.
3. **Audience** → Publishing status → **Publish app** (In production). Адмінка просить лише email, тому перевірки Google не потрібно. Хто саме може увійти, вирішує не Google, а список `ADMIN_EMAILS` на сервері.
4. **Clients** → **Create client**:
   - Application type: **Web application**, Name: `admin`;
   - **Authorized redirect URIs** → додати обидві адреси:
     - `https://cooperandhunter.lviv.ua/admin/auth/google/callback`
     - `https://cooperandhunter.ternopil.ua/admin/auth/google/callback`
   - **Create** → скопіювати **Client ID** і **Client secret** у `/etc/cooperandhunter-admin.env`.

Додати людину: дописати її Gmail в `ADMIN_EMAILS` через кому і `sudo systemctl restart cooperandhunter-admin`. Забрати доступ: прибрати email і перезапустити (усі сесії скидаються).

**Запасний вхід за паролем** (необов'язково, якщо Google недоступний): `sudo -u cooperandhunter node /opt/cooperandhunter/admin-app/admin/passwd.mjs viktor`, рядок `viktor:s1....` вписати в `ADMIN_USERS` і перезапустити. Поки `ADMIN_USERS` порожній, вхід лише через Google.

## Безпека

- Вхід через Google (OpenID Connect з PKCE, перевірка state, nonce, адресата токена і підтвердженого email), доступ лише для email з `ADMIN_EMAILS`. Діє захист самого акаунта Google (2FA). Пароль Google адмінка не бачить.
- Сесія 12 годин у cookie `HttpOnly; Secure; SameSite=Strict`, окрема для кожного домену.
- Запасний вхід за паролем (хеш scrypt) лише якщо заданий `ADMIN_USERS`. Ліміт спроб: 10 за хвилину в nginx, 10 невдалих за 15 хв з однієї IP і 50 загалом у сервісі (не діє на IP, з якої за останні 30 днів уже входили).
- Запити зі змінами приймаються лише з адрес у `ORIGIN` (захист від CSRF), сторінки адмінки з суворим CSP і `noindex`.
- У коміти (репозиторії публічні) потрапляє лише ім'я до `@`, а не повна адреса.
- Токен GitHub і Client secret лише в `/etc/cooperandhunter-admin.env` (root, 600). Токен має доступ тільки до двох репозиторіїв і тільки до файлів.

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
- Опис моделі для теплових насосів (блоки «Про модель» з сайту виробника) в адмінці не редагується.
