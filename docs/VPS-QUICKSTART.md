# Запуск на VPS: коротко

Повна інструкція з поясненнями: [VPS.md](VPS.md).

## Що потрібно

| | Мінімум | Рекомендовано |
|---|---|---|
| ОС | Ubuntu 22.04 / 24.04 або Debian 12 | Ubuntu 24.04 LTS |
| CPU / RAM | 1 vCPU / 1 ГБ (+ swap, скрипт додасть сам) | 1-2 vCPU / 2 ГБ |
| Диск | 5 ГБ вільних | 10 ГБ SSD |
| Доступ | SSH з sudo, відкриті порти 22, 80, 443 | |
| Домен | A-записи `cooperandhunter.lviv.ua` і `www` на IP сервера | |

Скрипт сам поставить: Node.js 22 (≥ 22.23.4), npm, git, nginx, certbot.

## 5 кроків

1. **DNS.** У реєстратора домену: A-запис `@` і `www` на IP VPS. Запис `api` не чіпати (це бекенд).
   **Cloudflare:** SSL/TLS → Overview → **Full (strict)**, інакше буде "забагато переспрямувань". Перший сертифікат отримуй із сірою хмаркою (DNS only), потім вмикай помаранчеву. Режим діє і на `api`: якщо після переключення кошик не надсилає замовлення, додай Configuration Rule `Hostname equals api.cooperandhunter.lviv.ua` → SSL Flexible. Деталі в [VPS.md](VPS.md#якщо-домен-у-cloudflare).
2. **Встановлення** (на VPS, одна команда):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.lviv.ua EMAIL=твоя@пошта bash
   ```
3. **Пошта для заявок:** впиши пароль SMTP у `/etc/cooperandhunter-mail.env` і перевір `sudo /opt/cooperandhunter/src/deploy/mail-check.sh --test-mail`. Деталі в [MAIL.md](MAIL.md).
4. **Перевірка:** відкрий https://cooperandhunter.lviv.ua, кошик і форму "Передзвоніть мені".
5. **Готово.** Сайт сам оновлюється: щодня о 05:00 UTC (ціни, наявність) і протягом 10 хвилин після коміту в `main`.

## Як оновити сайт

Нові коміти в `main` з'являються на сайті самі за ~10 хвилин, ціни й наявність оновлюються щодня о 05:00 UTC. Команди нижче потрібні, лише щоб зробити це одразу або в особливих випадках. Детально: [VPS.md, розділ 6](VPS.md#6-як-оновити-сайт-на-vps).

```bash
# Оновити зараз (код з main + свіжі ціни), 1-3 хв
sudo systemctl start cooperandhunter-build
journalctl -u cooperandhunter-build -n 30 --no-pager     # в кінці "Опубліковано: ..."

# Яка версія на сайті
cat /var/www/cooperandhunter/current/.commit

# Змінилися deploy/nginx, deploy/systemd або setup-vps.sh: повторити встановлення
curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
  | sudo DOMAIN=cooperandhunter.lviv.ua bash

# Після відкату, коли main виправлено: зняти паузу і зібрати
sudo rm /var/www/cooperandhunter/HOLD
sudo systemctl start cooperandhunter-build
```

## Щоденні команди

```bash
journalctl -u cooperandhunter-build -u cooperandhunter-pull -n 100   # логи
systemctl list-timers 'cooperandhunter-*'                  # коли наступне оновлення
sudo -u cooperandhunter /opt/cooperandhunter/src/deploy/rollback.sh   # відкат на попередню версію
```
