#!/usr/bin/env bash
# Повертає сайт на попередню опубліковану версію (або на вказану).
#
#   rollback.sh                    на одну версію назад
#   rollback.sh 20261215-050012    на конкретну версію з releases/
#   rollback.sh --list             показати версії
set -euo pipefail

config="${CONFIG:-/etc/cooperandhunter.env}"
# shellcheck disable=SC1090
if [[ -f "$config" ]]; then source "$config"; fi
web_root="${WEB_ROOT:-/var/www/cooperandhunter}"
releases="$web_root/releases"
current="$(basename "$(readlink -f "$web_root/current")")"

mapfile -t all < <(find "$releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r)

if [[ "${1:-}" == "--list" ]]; then
  for r in "${all[@]}"; do
    mark=" "; [[ "$r" == "$current" ]] && mark="*"
    echo "$mark $r  $(cut -c1-7 "$releases/$r/.commit" 2>/dev/null || true)"
  done
  exit 0
fi

target="${1:-}"
if [[ -z "$target" ]]; then
  for i in "${!all[@]}"; do
    if [[ "${all[$i]}" == "$current" ]]; then target="${all[$((i + 1))]:-}"; break; fi
  done
fi
if [[ -z "$target" || ! -d "$releases/$target" ]]; then
  echo "Немає версії для відкату. Доступні: rollback.sh --list" >&2
  exit 1
fi

ln -sfn "$releases/$target" "$web_root/current.tmp"
mv -Tf "$web_root/current.tmp" "$web_root/current"
# Пауза автоматичних збірок, щоб таймери не повернули зламану версію з main
echo "$target" > "$web_root/HOLD"
echo "Сайт повернуто на $target (було $current)"
echo "Автоматичні збірки на паузі (ціни й наявність не оновлюються)."
echo "Коли main виправлено: rm $web_root/HOLD && sudo systemctl start cooperandhunter-build"
