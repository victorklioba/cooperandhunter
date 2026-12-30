# Пошта для заявок (SMTP)

Замовлення з кошика і запити "Передзвоніть мені" надсилає листом невеликий сервіс `mailer/` на тому ж VPS, що й сайт. Старий бекенд (`api.cooperandhunter.lviv.ua`) вимкнено.

```
Браузер ──POST /api/mail/order, /api/mail/backcall──> nginx ──> mailer (127.0.0.1:8787) ──SMTP──> Zoho ──> manager@
```

- Пароль SMTP лежить лише у файлі `/etc/cooperandhunter-mail.env` на сервері (права 600, власник root). У репозиторії його немає і бути не повинно: репозиторій публічний.
- Старого бекенду для листів більше немає. Якщо сервіс не налаштований або SMTP не відповідає, покупець бачить прохання зателефонувати, а в журналі сервісу видно причину.
- Код сервісу оновлюється разом із сайтом (таймер раз на 10 хвилин), після оновлення systemd перезапускає його сам.
- Заявки можна дублювати в Telegram: [TELEGRAM.md](TELEGRAM.md). Тоді покупець бачить помилку, лише якщо не спрацювали і лист, і Telegram.

## Захист від спаму

- Приймаються лише заявки з браузера на сайті (`SITE_URL`, www і `ALLOWED_ORIGINS`).
- Приховане поле-пастка і мінімальний час заповнення форми (2,5 с).
- Не більше 5 заявок з однієї IP за 10 хвилин і 60 від усіх разом за годину (`RATE_MAX`, `RATE_MAX_TOTAL`), плюс ліміт nginx 10 запитів на хвилину з IP. За Cloudflare IP береться з `CF-Connecting-IP`, але лише коли запит прийшов з адрес Cloudflare (`geo` у конфігу nginx), інакше заголовок можна підробити. Ще надійніше: у фаєрволі хостера пускати 80/443 лише з https://www.cloudflare.com/ips/.
- Ціни в заявці приходять з браузера, тому сервіс звіряє їх з `prices.json` зібраного сайту (`PRICES_FILE` у systemd) і дописує в лист "УВАГА: на сайті зараз ...", якщо ціна інша або товару немає в каталозі.
- Перевірка полів: ім'я, телефон, email, довжина тексту, до 50 товарів, розмір запиту до 32 КБ. Лист лише текстовий, ім'я чи email не можуть додати заголовки (Bcc тощо).

## Налаштування (один раз)

1. Онови сервер до версії з поштою (повторний запуск безпечний, він встановить сервіс і додасть `/api/mail/` у nginx):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.lviv.ua bash
   ```
2. Впиши пароль скриньки:
   ```bash
   sudo nano /etc/cooperandhunter-mail.env
   ```
   Рядок `SMTP_PASS='пароль'` (в одинарних лапках). Інші поля вже заповнені: сервер `smtppro.zoho.eu:465`, відправник `info@cooperandhunter.lviv.ua`, отримувач `manager@cooperandhunter.lviv.ua`. Кілька отримувачів пишуться через кому.
3. Перезапусти і перевір:
   ```bash
   sudo systemctl restart cooperandhunter-mailer
   sudo /opt/cooperandhunter/src/deploy/mail-check.sh               # логін у SMTP
   sudo /opt/cooperandhunter/src/deploy/mail-check.sh --test-mail   # пробний лист на MAIL_TO
   ```
4. Відкрий сайт і надішли заявку "Передзвоніть мені" з позначкою "тест".

### Пароль Zoho

Краще не основний пароль скриньки, а окремий пароль застосунку: Zoho Mail → My Account → Security → App Passwords → Generate. Якщо в Zoho увімкнена двофакторна автентифікація, інакше SMTP не пустить. Відправник (`MAIL_FROM`) має бути адресою цієї ж скриньки або її псевдонімом, інакше Zoho відхилить лист.

Скринька в регіоні EU (`smtppro.zoho.eu`). Для безкоштовного тарифу Zoho сервер `smtp.zoho.eu`. Порт 465 з `SMTP_SECURE=true` або 587 з `SMTP_SECURE=false` (STARTTLS).

## Обслуговування

```bash
systemctl status cooperandhunter-mailer                  # чи працює
journalctl -u cooperandhunter-mailer -n 50               # журнал (sent order ..., smtp error ...)
sudo systemctl restart cooperandhunter-mailer            # після зміни /etc/cooperandhunter-mail.env
curl -s http://127.0.0.1:8787/api/mail/health            # {"ok":true,"configured":true,"telegram":false}
```

Відповіді сервісу: `200` надіслано (листом або в Telegram), `400` помилка в полях або спам, `403` чужий сайт, `429` забагато заявок, `502` не прийняли ні SMTP, ні Telegram (дивись журнал), `503` не налаштовано ні SMTP, ні Telegram.

## Тернопільський сайт і GitHub Pages

Збірки на VPS шлють заявки на `/api/mail` свого домену. Збірки поза VPS (локально) шлють на `https://cooperandhunter.lviv.ua/api/mail`. Тернопільські листи мають позначку `[Сайт: Тернопіль]` у тексті. На GitHub Pages тепер лише сторінка-переадресація без форм, тому `victorklioba.github.io` в `ALLOWED_ORIGINS` можна прибрати.

## Файли

| Файл | Що це |
|---|---|
| `mailer/server.mjs` | HTTP-сервіс і відправка через nodemailer |
| `mailer/telegram.mjs` | відправка в Telegram |
| `mailer/lib.mjs` | перевірка полів, текст листа, ліміти |
| `mailer/test/` | тести (`cd mailer && npm ci && npm test`), з тестовим SMTP-сервером |
| `deploy/mail.env.example` | шаблон `/etc/cooperandhunter-mail.env` |
| `deploy/mail-check.sh` | перевірка SMTP і пробний лист |
| `deploy/systemd/cooperandhunter-mailer*.{service,path}` | сервіс і автоперезапуск після оновлення |
| `src/scripts/forms.ts` | відправка з браузера |
