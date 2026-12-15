#!/usr/bin/env bash
# Перевірка пошти сайту на VPS.
#   sudo /opt/cooperandhunter/src/deploy/mail-check.sh              з'єднання і логін SMTP
#   sudo /opt/cooperandhunter/src/deploy/mail-check.sh --test-mail  ще й пробний лист на MAIL_TO
set -euo pipefail
ENV_FILE="${MAIL_ENV:-/etc/cooperandhunter-mail.env}"
APP_DIR="${APP_DIR:-/opt/cooperandhunter}"
[[ -r "$ENV_FILE" ]] || { echo "Немає доступу до $ENV_FILE (запусти через sudo)"; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
echo "Сервіс: $(systemctl is-active cooperandhunter-mailer 2>/dev/null || true)"
echo "Health: $(curl -s --max-time 5 "http://127.0.0.1:${PORT:-8787}/api/mail/health" || echo 'немає відповіді')"
exec node "$APP_DIR/mailer/server.mjs" "${1:---check}"
