#!/usr/bin/env bash
# Збирає сайт з GitHub і атомарно публікує нову версію на VPS.
#
#   deploy.sh               повна збірка і публікація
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
  # Форми шлють заявки на поштовий сервіс на цьому ж сервері (mailer/, nginx /api/mail/)
  export MAIL_ENDPOINT="${MAIL_ENDPOINT:-/api/mail}"

  mkdir -p "$web_root/releases"

  # Не запускати дві збірки одночасно (таймери можуть збігтися)
  exec 9>"$app_dir/.deploy.lock"
  # DEPLOY_WAIT=1 (збірка після збереження в адмінці): дочекатися поточної збірки, а не пропускати
  local lock_opt=(-n)
  if [[ "${DEPLOY_WAIT:-0}" == 1 ]]; then lock_opt=(-w 1500); fi
  if ! flock "${lock_opt[@]}" 9; then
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
  # Робоча копія тільки для збірки: локальні зміни скидаються, каталог береться з src/data/catalog.json у git
  git reset --hard --quiet "$new"
  git clean -fdq -e node_modules

  install_mailer "$src" "$app_dir"
  install_admin "$src" "$app_dir"

  # --ignore-scripts: пакети не запускають свій код під час встановлення (на сервері є секрети адмінки й пошти)
  npm ci --ignore-scripts --no-audit --no-fund --loglevel=error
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

# Поштовий сервіс живе окремо від робочої копії ($app_dir/mailer), бо git clean її чистить.
# Оновлюється лише коли змінилась папка mailer/; після запису $app_dir/mailer.version
# systemd (cooperandhunter-mailer-restart.path) перезапускає сервіс. Помилка тут не зупиняє збірку сайту.
install_mailer() {
  local src="$1" app_dir="$2"
  [[ -d "$src/mailer" ]] || return 0
  local version dst="$app_dir/mailer" tmp="$app_dir/mailer.tmp"
  version="$(git -C "$src" rev-parse HEAD:mailer)"
  if [[ "$(cat "$app_dir/mailer.version" 2>/dev/null)" == "$version" && -d "$dst/node_modules" ]]; then
    return 0
  fi
  echo "Оновлюю поштовий сервіс (${version:0:7})"
  rm -rf "$tmp"
  cp -a "$src/mailer" "$tmp"
  if ! (cd "$tmp" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error); then
    echo "Увага: не вдалося встановити залежності пошти, лишаю попередню версію." >&2
    rm -rf "$tmp"
    return 0
  fi
  rm -rf "$dst.old"
  if [[ -d "$dst" ]]; then mv "$dst" "$dst.old"; fi
  mv "$tmp" "$dst"
  rm -rf "$dst.old"
  echo "$version" > "$app_dir/mailer.version"
}

# Адмінка каталогу (admin/, systemd cooperandhunter-admin) теж живе окремо від робочої копії:
# $app_dir/admin-app/admin і потрібні їй src/data/{categories,items}.mjs. Ставиться, лише якщо
# її увімкнено (є /etc/cooperandhunter-admin.env, див. docs/ADMIN.md). Після запису admin.version
# systemd (cooperandhunter-admin-restart.path) перезапускає сервіс. Помилка тут не зупиняє збірку сайту.
install_admin() {
  local src="$1" app_dir="$2"
  [[ -d "$src/admin" && -f "${ADMIN_ENV:-/etc/cooperandhunter-admin.env}" ]] || return 0
  local version dst="$app_dir/admin-app" tmp="$app_dir/admin-app.tmp"
  version="$(git -C "$src" rev-parse HEAD:admin HEAD:src/data/categories.mjs HEAD:src/data/items.mjs | sha1sum | cut -c1-40)"
  if [[ "$(cat "$app_dir/admin.version" 2>/dev/null)" == "$version" && -d "$dst/admin/node_modules" ]]; then
    return 0
  fi
  echo "Оновлюю адмінку (${version:0:7})"
  rm -rf "$tmp"
  mkdir -p "$tmp/src/data"
  cp -a "$src/admin" "$tmp/admin"
  cp -a "$src/src/data/categories.mjs" "$src/src/data/items.mjs" "$tmp/src/data/"
  if ! (cd "$tmp/admin" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error); then
    echo "Увага: не вдалося встановити залежності адмінки, лишаю попередню версію." >&2
    rm -rf "$tmp"
    return 0
  fi
  rm -rf "$dst.old"
  if [[ -d "$dst" ]]; then mv "$dst" "$dst.old"; fi
  mv "$tmp" "$dst"
  rm -rf "$dst.old"
  echo "$version" > "$app_dir/admin.version"
}

# Уся логіка у функції: bash прочитає файл повністю до того,
# як git reset оновить цей самий скрипт у робочій копії.
main "$@"
