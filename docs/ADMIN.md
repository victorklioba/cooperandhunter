# Адмінка каталогу

Сторінка **https://cooperandhunter.lviv.ua/admin/**: товари, ціни, залишки, фото, курс долара і ціна монтажу.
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

1. **Оновити налаштування сервера** (створить `/etc/cooperandhunter-admin.env`, встановить адмінку і systemd):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.lviv.ua bash
   ```
2. **Токен GitHub.** github.com → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:
   - Repository access: *Only select repositories* → `cooperandhunter` і `cooperandhunter-tr`;
   - Repository permissions → **Contents: Read and write** (більше нічого);
   - термін дії: рік (нагадування в календар, щоб оновити).
3. **Користувач і пароль** (пароль від 12 символів, вводиться приховано):
   ```bash
   sudo -u cooperandhunter node /opt/cooperandhunter/admin-app/admin/passwd.mjs viktor
   ```
   Команда виведе рядок `viktor:s1....`. Для менеджера окремий логін: ще раз з іншим іменем.
4. **Вписати в налаштування:**
   ```bash
   sudo nano /etc/cooperandhunter-admin.env
   # ADMIN_USERS=viktor:s1....,manager:s1....
   # GITHUB_TOKEN=github_pat_...
   sudo systemctl restart cooperandhunter-admin
   ```
5. Відкрити https://cooperandhunter.lviv.ua/admin/ і увійти.

Тернопільський сервер окремо нічого не потребує, крім оновлення його налаштувань (`setup-vps.sh` з репозиторію cooperandhunter-tr): так з'явиться `cooperandhunter-tr-admin-rebuild.path`, і Тернопіль збиратиметься одразу після збереження, а не за таймером (до 10 хв).

## Безпека

- Вхід лише за логіном і паролем (хеш scrypt), сесія 12 годин у cookie `HttpOnly; Secure; SameSite=Strict`.
- Ліміт спроб входу: 10 за хвилину в nginx, 10 невдалих за 15 хв з однієї IP і 50 загалом у сервісі. Загальний ліміт не діє на IP, з якої за останні 30 днів уже входили, тож перебір паролів з багатьох адрес не закриє адмінку для своїх.
- Запити зі змінами приймаються лише з `ORIGIN` (захист від CSRF), сторінки адмінки з суворим CSP і `noindex`.
- Токен GitHub і хеші паролів лише в `/etc/cooperandhunter-admin.env` (root, 600). Токен має доступ тільки до двох репозиторіїв і тільки до файлів.
- Додатково можна закрити `/admin/` через Cloudflare Access (Zero Trust → Access → Applications, безкоштовно до 50 користувачів): тоді перед паролем ще буде код на пошту.
- Забрати доступ: прибрати рядок користувача з `ADMIN_USERS` і `sudo systemctl restart cooperandhunter-admin` (усі сесії скидаються).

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
