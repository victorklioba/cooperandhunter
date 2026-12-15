# Пошта для заявок (SMTP)

Замовлення з кошика і запити "Передзвоніть мені" надсилає листом невеликий сервіс `mailer/` на тому ж VPS, що й сайт. Старий бекенд для листів більше не потрібен (каталог і ціни, як і раніше, беруться з `api.cooperandhunter.lviv.ua`).

```
Браузер ──POST /api/mail/order, /api/mail/backcall──> nginx ──> mailer (127.0.0.1:8787) ──SMTP──> Zoho ──> manager@
```

- Пароль SMTP лежить лише у файлі `/etc/cooperandhunter-mail.env` на сервері (права 600, власник root). У репозиторії його немає і бути не повинно: репозиторій публічний.
- Якщо сервіс ще не налаштований, вимкнений або SMTP не відповідає, браузер сам відправляє заявку на старий бекенд, як раніше.
- Код сервісу оновлюється разом із сайтом (таймер раз на 10 хвилин), після оновлення systemd перезапускає його сам.

## Захист від спаму

- Приймаються лише заявки з браузера на сайті (`SITE_URL`, www і `ALLOWED_ORIGINS`).
- Приховане поле-пастка і мінімальний час заповнення форми (2,5 с).
- Не більше 5 заявок з однієї IP за 10 хвилин і 60 від усіх разом за годину (`RATE_MAX`, `RATE_MAX_TOTAL`), плюс ліміт nginx 10 запитів на хвилину з IP. За Cloudflare IP береться з `CF-Connecting-IP`.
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
curl -s http://127.0.0.1:8787/api/mail/health            # {"ok":true,"configured":true}
```

Відповіді сервісу: `200` надіслано, `400` помилка в полях або спам, `403` чужий сайт, `429` забагато заявок, `502` SMTP не прийняв лист (дивись журнал), `503` не задано SMTP_HOST, MAIL_FROM чи MAIL_TO.

## GitHub Pages

На GitHub Pages сервера немає. Щоб копія сайту там теж слала листи через VPS, задай у репозиторії змінну `MAIL_ENDPOINT=https://cooperandhunter.lviv.ua/api/mail` (Settings → Secrets and variables → Actions → Variables) і перезапусти деплой. Адреса `https://victorklioba.github.io` уже дозволена в `ALLOWED_ORIGINS`. Без змінної форми на Pages шлють заявки на старий бекенд.

## Вимкнути

У `/etc/cooperandhunter.env` додай рядок `MAIL_ENDPOINT=` (порожньо) і перезбери сайт (`sudo systemctl start cooperandhunter-build`): форми повернуться на старий бекенд.

## Файли

| Файл | Що це |
|---|---|
| `mailer/server.mjs` | HTTP-сервіс і відправка через nodemailer |
| `mailer/lib.mjs` | перевірка полів, текст листа, ліміти |
| `mailer/test/` | тести (`cd mailer && npm ci && npm test`), з тестовим SMTP-сервером |
| `deploy/mail.env.example` | шаблон `/etc/cooperandhunter-mail.env` |
| `deploy/mail-check.sh` | перевірка SMTP і пробний лист |
| `deploy/systemd/cooperandhunter-mailer*.{service,path}` | сервіс і автоперезапуск після оновлення |
| `src/scripts/forms.ts` | відправка з браузера і запасний варіант через старий бекенд |
