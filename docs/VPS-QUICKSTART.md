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
   **Cloudflare:** SSL/TLS → Overview → **Full (strict)**, інакше буде "забагато переспрямувань". Перший сертифікат отримуй із сірою хмаркою (DNS only), потім вмикай помаранчеву. Деталі в [VPS.md](VPS.md#якщо-домен-у-cloudflare).
2. **Встановлення** (на VPS, одна команда):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
     | sudo DOMAIN=cooperandhunter.lviv.ua EMAIL=твоя@пошта bash
   ```
3. **Пошта для заявок:** впиши пароль SMTP у `/etc/cooperandhunter-mail.env` і перевір `sudo /opt/cooperandhunter/src/deploy/mail-check.sh --test-mail`. Деталі в [MAIL.md](MAIL.md).
4. **Перевірка:** відкрий https://cooperandhunter.lviv.ua, кошик і форму "Передзвоніть мені".
5. **Готово.** Сайт сам оновлюється: щодня о 05:00 UTC (ціни, наявність) і протягом 10 хвилин після коміту в `main`.

## Щоденні команди

```bash
sudo systemctl start cooperandhunter-build                 # перезібрати зараз
journalctl -u cooperandhunter-build -u cooperandhunter-pull -n 100   # логи
systemctl list-timers 'cooperandhunter-*'                  # коли наступне оновлення
sudo -u cooperandhunter /opt/cooperandhunter/src/deploy/rollback.sh   # відкат на попередню версію
```
