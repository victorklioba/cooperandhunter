#!/usr/bin/env bash
# Збирає сайт з GitHub і атомарно публікує нову версію на VPS.
#
#   deploy.sh               повна збірка: свіжий каталог з API + публікація
#   deploy.sh --if-changed  збирає, тільки якщо в гілці з'явився новий коміт
#
# Налаштування читаються з /etc/cooperandhunter.env (див. cooperandhunter.env.example).
# Якщо збірка падає, на сайті лишається попередня версія.
set -euo pipefail

main() {
  local config="${CONFIG:-/etc/cooperandhunter.env}"
  # shellcheck disable=SC1090
  if [[ -f "$config" ]]; then source "$config"; fi

  local repo_url="${REPO_URL:-https://github.com/victorklioba/cooperandhunter.git}"
  local branch="${BRANCH:-main}"
  local app_dir="${APP_DIR:-/opt/cooperandhunter}"
  local web_root="${WEB_ROOT:-/var/www/cooperandhunter}"
  local keep="${KEEP_RELEASES:-5}"
  local mode="${1:-full}"
  local src="$app_dir/src"

  export SITE_URL="${SITE_URL:-https://cooperandhunter.lviv.ua}"
  export BASE_PATH="${BASE_PATH:-/}"
  # source не експортує змінні, а fetch-catalog.mjs читає CH_API з оточення
  # Останній вдалий знімок каталогу: запасний варіант, якщо API впаде під час збірки
  export CATALOG_FALLBACK="$app_dir/catalog.last.json"
  export CH_API="${CH_API:-https://api.cooperandhunter.lviv.ua/api/v1}"

  mkdir -p "$web_root/releases"

  # Не запускати дві збірки одночасно (таймери можуть збігтися)
  exec 9>"$app_dir/.deploy.lock"
  if ! flock -n 9; then
    echo "Інша збірка вже йде, пропускаю."
    return 0
  fi

  # Після rollback.sh автоматичні збірки на паузі, інакше таймер за 10 хвилин поверне main
  if [[ -f "$web_root/HOLD" && "${FORCE:-0}" != 1 ]]; then
    echo "Сайт закріплено на $(cat "$web_root/HOLD") після відкату, збірку пропускаю."
    echo "Зняти: rm $web_root/HOLD (або FORCE=1 deploy.sh)"
    return 0
  fi

  if [[ ! -d "$src/.git" ]]; then
    git clone --quiet --branch "$branch" "$repo_url" "$src"
  fi
  cd "$src"
  git fetch --quiet origin "$branch"
  local new deployed
  new="$(git rev-parse FETCH_HEAD)"
  deployed="$(cat "$web_root/current/.commit" 2>/dev/null || true)"

  if [[ "$mode" == "--if-changed" && "$new" == "$deployed" ]]; then
    return 0
  fi

  echo "Збираю ${new:0:7} для $SITE_URL (base $BASE_PATH)"
  # Робоча копія тільки для збірки: локальні зміни (оновлений catalog.json) скидаються
  git reset --hard --quiet "$new"
  git clean -fdq -e node_modules

  npm ci --no-audit --no-fund --loglevel=error
  npm run build

  local release
  release="$web_root/releases/$(date -u +%Y%m%d-%H%M%S)"
  cp -a dist "$release"
  echo "$new" > "$release/.commit"

  # Атомарне перемикання: nginx завжди бачить або стару, або нову версію повністю
  ln -sfn "$release" "$web_root/current.tmp"
  mv -Tf "$web_root/current.tmp" "$web_root/current"
  rm -f "$web_root/HOLD"
  echo "Опубліковано: $release"

  # Лишаємо останні $keep версій для відкату (rollback.sh)
  find "$web_root/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' \
    | sort -r | tail -n +"$((keep + 1))" \
    | while read -r old; do rm -rf "${web_root:?}/releases/$old"; done
}

# Уся логіка у функції: bash прочитає файл повністю до того,
# як git reset оновить цей самий скрипт у робочій копії.
main "$@"
