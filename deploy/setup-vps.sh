#!/usr/bin/env bash
# Одноразове налаштування чистого VPS (Ubuntu 22.04/24.04, Debian 12) для сайту.
# Запускати від root:
#
#   curl -fsSL https://raw.githubusercontent.com/victorklioba/cooperandhunter/main/deploy/setup-vps.sh \
#     | sudo DOMAIN=cooperandhunter.lviv.ua EMAIL=you@example.com bash
#
# Змінні:
#   DOMAIN       домен сайту (типово cooperandhunter.lviv.ua)
#   EMAIL        пошта для Let's Encrypt; без неї HTTPS треба буде ввімкнути вручну
#   ENABLE_UFW=1 увімкнути фаєрвол (дозволить лише SSH 22, HTTP, HTTPS)
#   FORCE=1      продовжити, навіть якщо в nginx вже є конфіг з цим доменом
#   REPO_URL, BRANCH  звідки брати код
#
# Скрипт можна запускати повторно: він нічого не ламає, лише оновлює налаштування.
set -euo pipefail

DOMAIN="${DOMAIN:-cooperandhunter.lviv.ua}"
EMAIL="${EMAIL:-}"
REPO_URL="${REPO_URL:-https://github.com/victorklioba/cooperandhunter.git}"
BRANCH="${BRANCH:-main}"
APP_USER=cooperandhunter
APP_DIR=/opt/cooperandhunter
WEB_ROOT=/var/www/cooperandhunter
ENV_FILE=/etc/cooperandhunter.env
MAIL_ENV=/etc/cooperandhunter-mail.env
ADMIN_ENV=/etc/cooperandhunter-admin.env
NODE_MIN=22.23.4

# Домен проксується через Cloudflare? (відповідь з заголовком server: cloudflare)
behind_cloudflare() {
  curl -sI --max-time 10 "http://$DOMAIN/" 2>/dev/null | grep -qi '^server: *cloudflare'
}
step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mПомилка: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "запусти через sudo"
command -v apt-get >/dev/null || die "потрібен Ubuntu або Debian (apt)"

step "Перевірка nginx на конфлікти з $DOMAIN"
if [[ -d /etc/nginx ]] && [[ "${FORCE:-0}" != 1 ]]; then
  if grep -rlsE "server_name[^;]*[[:space:]]${DOMAIN//./\\.}([[:space:]]|;)" /etc/nginx \
       | grep -v 'cooperandhunter.conf$' >/dev/null; then
    die "у /etc/nginx вже є сайт з доменом $DOMAIN (можливо, старий сайт). Перевір: grep -rn '$DOMAIN' /etc/nginx. Запусти з FORCE=1, якщо його можна замінити."
  fi
fi

step "Системні пакети"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl git nginx certbot python3-certbot-nginx

step "Node.js $NODE_MIN+ (NodeSource 22.x)"
node_ok() {
  command -v node >/dev/null && node -e "
    const [a,b,c]=process.versions.node.split('.').map(Number),[x,y,z]='$NODE_MIN'.split('.').map(Number);
    process.exit(a>x||(a===x&&(b>y||(b===y&&c>=z)))?0:1)"
}
if ! node_ok; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
node_ok || die "Node.js $(node -v 2>/dev/null) замалий, потрібен $NODE_MIN+"
echo "node $(node -v), npm $(npm -v)"

step "Swap (збірці потрібно ~500 МБ RAM)"
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if (( mem_mb < 1800 )) && ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Додано swap 2 ГБ (RAM ${mem_mb} МБ)"
else
  echo "RAM ${mem_mb} МБ, swap не потрібен або вже є"
fi

step "Користувач $APP_USER і папки"
id "$APP_USER" &>/dev/null || useradd --system --home-dir "$APP_DIR" --create-home --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" "$APP_DIR" "$WEB_ROOT" "$WEB_ROOT/releases"

step "Налаштування $ENV_FILE"
if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<CONF
SITE_URL=https://$DOMAIN
BASE_PATH=/
REPO_URL=$REPO_URL
BRANCH=$BRANCH
KEEP_RELEASES=5
CONF
  echo "Створено"
else
  echo "Вже існує, не чіпаю"
fi

step "Код з GitHub"
if [[ ! -d "$APP_DIR/src/.git" ]]; then
  sudo -u "$APP_USER" git clone --quiet --branch "$BRANCH" "$REPO_URL" "$APP_DIR/src"
else
  sudo -u "$APP_USER" git -C "$APP_DIR/src" fetch --quiet origin "$BRANCH"
  sudo -u "$APP_USER" git -C "$APP_DIR/src" reset --hard --quiet FETCH_HEAD
fi
SRC="$APP_DIR/src/deploy"

if [[ ! -f "$MAIL_ENV" ]]; then
  # Шаблон без пароля; пароль SMTP вписується вручну (див. docs/MAIL.md)
  sed -e "s#^SITE_URL=.*#SITE_URL=https://$DOMAIN#" "$SRC/mail.env.example" > "$MAIL_ENV"
  chown root:root "$MAIL_ENV"
  chmod 600 "$MAIL_ENV"
  echo "Створено $MAIL_ENV: впиши SMTP_PASS і перевір MAIL_TO (sudo nano $MAIL_ENV)"
else
  echo "$MAIL_ENV вже існує, не чіпаю"
fi

if [[ ! -f "$ADMIN_ENV" ]]; then
  # Шаблон без токена і користувачів; їх вписують вручну (див. docs/ADMIN.md). З цим файлом deploy.sh ставить адмінку.
  sed -e "s#^ORIGIN=https://cooperandhunter.lviv.ua,#ORIGIN=https://$DOMAIN,#" "$SRC/admin.env.example" > "$ADMIN_ENV"
  chown root:root "$ADMIN_ENV"
  chmod 600 "$ADMIN_ENV"
  echo "Створено $ADMIN_ENV: для адмінки впиши GITHUB_TOKEN і ADMIN_USERS (docs/ADMIN.md)"
else
  # Файл зі старішої версії: дописуємо нові порожні рядки для входу через Google, решту не чіпаємо
  for key in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET ADMIN_EMAILS; do
    grep -qE "^${key}=" "$ADMIN_ENV" || echo "${key}=" >> "$ADMIN_ENV"
  done
  # Адмінка тепер відкривається і на тернопільському домені
  # (будь-який наявний рядок ORIGIN без Тернополя доповнюємо, без рядка дописуємо обидва домени)
  if ! grep -qE "^ORIGIN=" "$ADMIN_ENV"; then
    echo "ORIGIN=https://$DOMAIN,https://cooperandhunter.ternopil.ua" >> "$ADMIN_ENV"
  elif ! grep -qE "^ORIGIN=.*https://cooperandhunter\.ternopil\.ua" "$ADMIN_ENV"; then
    sed -i -E "s#^(ORIGIN=.*[^,[:space:]])[[:space:]]*\$#\1,https://cooperandhunter.ternopil.ua#" "$ADMIN_ENV"
    echo "ORIGIN доповнено тернопільським доменом: перезапусти адмінку (systemctl restart cooperandhunter-admin)"
  fi
  echo "$ADMIN_ENV вже існує, значення не чіпаю"
fi

step "Перша збірка (1-3 хвилини)"
sudo -u "$APP_USER" env HOME="$APP_DIR" CONFIG="$ENV_FILE" bash "$SRC/deploy.sh"

step "nginx"
sed -e "s/cooperandhunter\.lviv\.ua/$DOMAIN/g" \
  "$SRC/nginx/cooperandhunter.conf" > /etc/nginx/sites-available/cooperandhunter.conf
ln -sfn /etc/nginx/sites-available/cooperandhunter.conf /etc/nginx/sites-enabled/cooperandhunter.conf
# Стандартна сторінка "Welcome to nginx" не потрібна. Але часто в default дописують інші
# сайти або проксі на бекенд, тому вимикаємо його, лише якщо він справді стандартний.
default_site=/etc/nginx/sites-enabled/default
if [[ -L "$default_site" ]] && [[ "$(readlink -f "$default_site")" == /etc/nginx/sites-available/default ]]; then
  if grep -qE '^[[:space:]]*(proxy_pass|fastcgi_pass|uwsgi_pass)' "$default_site" \
     || grep -E '^[[:space:]]*server_name' "$default_site" | grep -qvE 'server_name[[:space:]]+_[[:space:]]*;'; then
    echo "sites-enabled/default змінено вручну (інший сайт або проксі), лишаю його ввімкненим."
  else
    rm "$default_site"
  fi
fi
# Конфіг щойно перезаписано, тому HTTPS від certbot з нього зник. Якщо сертифікат уже є,
# повертаємо його в конфіг (без EMAIL і без перевипуску), інакше сайт втратить HTTPS.
if [[ -d "/etc/letsencrypt/live/$DOMAIN" ]]; then
  certbot install --nginx --cert-name "$DOMAIN" --redirect -n
fi
nginx -t
systemctl enable --now nginx
systemctl reload nginx

step "Таймери оновлення"
install -m 644 "$SRC"/systemd/cooperandhunter-*.service "$SRC"/systemd/cooperandhunter-*.timer "$SRC"/systemd/cooperandhunter-*.path /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now cooperandhunter-build.timer cooperandhunter-pull.timer

step "Пошта для заявок (SMTP)"
systemctl enable --now cooperandhunter-mailer-restart.path
systemctl enable cooperandhunter-mailer.service
systemctl restart cooperandhunter-mailer.service
sleep 2
if grep -qE '^SMTP_PASS=.+' "$MAIL_ENV"; then
  bash "$SRC/mail-check.sh" || echo "Перевір налаштування в $MAIL_ENV і запусти: sudo $SRC/mail-check.sh"
else
  echo "Пароль SMTP ще не вписано. Поки його немає, заявки з сайту НЕ надсилаються:"
  echo "  sudo nano $MAIL_ENV        (рядок SMTP_PASS='...')"
  echo "  sudo systemctl restart cooperandhunter-mailer"
  echo "  sudo $SRC/mail-check.sh --test-mail"
fi

step "Адмінка каталогу (/admin/)"
systemctl enable --now cooperandhunter-admin-restart.path cooperandhunter-admin-rebuild.path
systemctl enable cooperandhunter-admin.service
if grep -qE '^GITHUB_TOKEN=.+' "$ADMIN_ENV" && { grep -qE '^ADMIN_EMAILS=.+' "$ADMIN_ENV" || grep -qE '^ADMIN_USERS=.+' "$ADMIN_ENV"; }; then
  systemctl restart cooperandhunter-admin.service
  sleep 2
  if curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:8789/admin/; then
    echo "Адмінка працює: https://$DOMAIN/admin/"
  else
    echo "Адмінка не відповідає, дивись: journalctl -u cooperandhunter-admin -n 50"
  fi
else
  echo "Адмінку ще не налаштовано. Щоб увімкнути (docs/ADMIN.md):"
  echo "  1. sudo -u $APP_USER node $APP_DIR/admin-app/admin/passwd.mjs andy   (і створи токен GitHub)"
  echo "  2. sudo nano $ADMIN_ENV        (ADMIN_USERS=... і GITHUB_TOKEN=...)"
  echo "  3. sudo systemctl restart cooperandhunter-admin"
fi

if [[ "${ENABLE_UFW:-0}" == 1 ]]; then
  step "Фаєрвол ufw"
  apt-get install -y -q ufw
  ufw allow OpenSSH
  ufw allow 'Nginx Full'
  ufw --force enable
fi

step "HTTPS (Let's Encrypt)"
if [[ -d "/etc/letsencrypt/live/$DOMAIN" ]]; then
  echo "Сертифікат для $DOMAIN уже є і підключений у nginx."
else
  server_ips=" $(hostname -I 2>/dev/null || true) "
  dns_ip=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}' || true)
  if behind_cloudflare; then
    echo "Домен іде через проксі Cloudflare (помаранчева хмарка), тому перевірити DNS звідси не вийде."
    echo "1. У Cloudflare → DNS тимчасово переключи записи @ і www на 'DNS only' (сіра хмарка)."
    echo "2. Запусти: sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --redirect -m ${EMAIL:-you@example.com} --agree-tos -n"
    echo "3. Поверни помаранчеву хмарку і в SSL/TLS → Overview обери Full (strict)."
  elif [[ -z "$EMAIL" ]]; then
    echo "EMAIL не задано. Коли DNS буде готовий, запусти:"
    echo "  sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --redirect -m you@example.com --agree-tos -n"
  elif [[ -z "$dns_ip" || "$server_ips" != *" $dns_ip "* ]]; then
    echo "DNS $DOMAIN вказує на ${dns_ip:-нічого}, а адреси цього сервера:$server_ips"
    echo "Онови A-записи і потім запусти:"
    echo "  sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --redirect -m $EMAIL --agree-tos -n"
  else
    certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --redirect -m "$EMAIL" --agree-tos -n
  fi
fi

step "Перевірка HTTPS"
https_check=$(curl -s -o /dev/null --max-time 15 -w '%{http_code} %{redirect_url}' "https://$DOMAIN/" || true)
if [[ "$https_check" == "301 https://$DOMAIN/" ]]; then
  printf '\033[1;31m%s\033[0m\n' "https://$DOMAIN перенаправляє сам на себе (петля, 'забагато переспрямувань')."
  if behind_cloudflare; then
    echo "Причина: Cloudflare у режимі SSL 'Flexible' ходить на сервер по HTTP, а nginx перенаправляє на HTTPS."
    echo "Виправлення: Cloudflare → SSL/TLS → Overview → Full (strict), потім Caching → Configuration → Purge Everything."
    echo "Увага: цей режим діє на весь домен. Піддомени без HTTPS на сервері після цього перестануть працювати:"
    echo "дай їм сертифікат (certbot --nginx -d <піддомен>.$DOMAIN) або Configuration Rule з SSL Flexible."
  fi
else
  echo "https://$DOMAIN/ відповідає: ${https_check:-немає відповіді}"
fi

step "Готово"
echo "Сайт: http://$DOMAIN"
echo "Статус оновлень: systemctl list-timers 'cooperandhunter-*'"
echo "Логи збірки:     journalctl -u cooperandhunter-build -u cooperandhunter-pull -n 100"
