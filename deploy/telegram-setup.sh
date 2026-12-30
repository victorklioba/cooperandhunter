#!/usr/bin/env bash
# Вмикає сповіщення про заявки в Telegram для обох сайтів на цьому сервері (Львів і Тернопіль).
#   sudo /opt/cooperandhunter/src/deploy/telegram-setup.sh          запитати токен, знайти групу, записати, перевірити
#   sudo /opt/cooperandhunter/src/deploy/telegram-setup.sh --test   лише пробне повідомлення з кожного сайту
#   sudo /opt/cooperandhunter/src/deploy/telegram-setup.sh --off    вимкнути сповіщення
# Токен вводиться прихованим і лежить лише в /etc/cooperandhunter*-mail.env (права 600). Докладно: docs/TELEGRAM.md
set -euo pipefail

SITES=()
for name in cooperandhunter cooperandhunter-tr; do
  if [[ -f "${ETC_DIR:-/etc}/$name-mail.env" ]]; then SITES+=("$name"); fi
done
MODE="${1:-setup}"
[[ "$MODE" == setup || "$MODE" == --test || "$MODE" == --off ]] || { echo "Невідомий параметр $MODE (є --test і --off)"; exit 1; }
(( ${#SITES[@]} )) || { echo "Не знайдено /etc/cooperandhunter*-mail.env, спершу запусти setup-vps.sh"; exit 1; }

env_file() { echo "${ETC_DIR:-/etc}/$1-mail.env"; }
server() { echo "${OPT_DIR:-/opt}/$1/mailer/server.mjs"; }

for name in "${SITES[@]}"; do
  [[ -r "$(env_file "$name")" && -w "$(env_file "$name")" ]] || { echo "Немає доступу до $(env_file "$name") (запусти через sudo)"; exit 1; }
  if [[ ! -f "$(dirname "$(server "$name")")/telegram.mjs" ]]; then
    echo "Сервіс $name ще без підтримки Telegram. Онови код: sudo systemctl start $name-pull"
    exit 1
  fi
done

# Записує обидва рядки, решту файлу і права не чіпає
save() {
  local file rest
  file="$(env_file "$1")"
  rest="$(grep -vE '^TELEGRAM_(BOT_TOKEN|CHAT_ID)=' "$file" || true)"
  printf '%s\nTELEGRAM_BOT_TOKEN=%s\nTELEGRAM_CHAT_ID=%s\n' "$rest" "$2" "$3" > "$file"
}

restart() { systemctl restart "$1-mailer"; }

test_all() {
  local name failed=0
  for name in "${SITES[@]}"; do
    echo "$name:"
    # shellcheck disable=SC1090
    ( set -a; source "$(env_file "$name")"; set +a; node "$(server "$name")" --test-telegram ) || failed=1
  done
  return "$failed"
}

if [[ "$MODE" == --test ]]; then test_all; exit; fi
if [[ "$MODE" == --off ]]; then
  for name in "${SITES[@]}"; do save "$name" "" ""; restart "$name"; done
  echo "Сповіщення в Telegram вимкнено"
  exit
fi

read -rsp "Токен бота від @BotFather (на екрані не видно): " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || { echo "Це не схоже на токен бота (формат 123456789:AA...)"; exit 1; }

CHATS="$(TELEGRAM_BOT_TOKEN="$TOKEN" node "$(server "${SITES[0]}")" --telegram-chats)" || exit 1
if [[ -n "$CHATS" ]]; then
  echo "Бот бачить такі чати (id, тип, назва):"
  echo "$CHATS"
else
  echo "Бот ще не бачить жодного чату. Додай його в групу, напиши там /start і запусти скрипт ще раз,"
  echo "або введи id чату вручну, якщо він відомий."
fi
DEFAULT=""
if [[ -n "$CHATS" && "$(wc -l <<< "$CHATS")" -eq 1 ]]; then DEFAULT="$(cut -f1 <<< "$CHATS")"; fi
read -rp "Id чату для сповіщень${DEFAULT:+ [$DEFAULT]}: " CHAT
CHAT="${CHAT:-$DEFAULT}"
[[ "$CHAT" =~ ^(-?[0-9]+|@[A-Za-z0-9_]+)(,(-?[0-9]+|@[A-Za-z0-9_]+))*$ ]] || { echo "Невірний id чату, нічого не змінено"; exit 1; }

for name in "${SITES[@]}"; do save "$name" "$TOKEN" "$CHAT"; restart "$name"; done
echo "Записано. Надсилаю пробні повідомлення."
test_all
