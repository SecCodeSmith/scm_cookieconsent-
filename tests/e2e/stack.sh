#!/usr/bin/env bash
# E2E stack control for scm_cookieconsent. Run inside WSL (Docker in WSL):
#
#   ./stack.sh up                 start PrestaShop 8.1 + MariaDB, wait until the shop answers
#   ./stack.sh sync [git-ref]     copy the module into the shop (working tree, or a git ref)
#   ./stack.sh install            install the module through the PrestaShop console
#   ./stack.sh uninstall          uninstall the module (ignored when it is not installed)
#   ./stack.sh upgrade            run the module upgrade scripts (after a sync of newer code)
#   ./stack.sh reset [git-ref]    up + sync (working tree or git ref) + (re)install + clear cache, a clean start
#   ./stack.sh config KEY VALUE   set SCM_COOKIE_<KEY> in ps_configuration
#   ./stack.sh sql "SQL"          run SQL against the shop database (prints tab-separated rows)
#   ./stack.sh down               stop and delete the stack (database included)
#
# The module is COPIED into the container (not bind-mounted) so PrestaShop never
# writes config.xml & co. into the working tree, and so an older git ref can be
# installed first to exercise the upgrade path.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PORT="${SCM_E2E_PORT:-8088}"
# A separate project name and port per instance let several stacks run side by side (sharded runs).
PROJECT="${SCM_E2E_PROJECT:-scmcc-e2e}"
export SCM_E2E_PORT="$PORT"
MODULE=scm_cookieconsent
DC=(docker compose -p "$PROJECT" -f "$HERE/docker-compose.yml")

shop_exec() { "${DC[@]}" exec -T shop "$@"; }

wait_shop() {
    echo "Waiting for http://localhost:$PORT ..."
    for _ in $(seq 1 120); do
        code="$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$PORT/" || true)"
        if [ "$code" = "200" ]; then echo "Shop is up."; return 0; fi
        sleep 5
    done
    echo "Shop did not come up; last logs:" >&2
    "${DC[@]}" logs --tail 60 shop >&2
    return 1
}

# A Windows git worktree has a .git file pointing at a C: path that git inside WSL cannot resolve; the
# sync would then fail halfway (git archive) or copy the wrong tree. Stop before anything is touched.
require_resolvable_checkout() {
    if ! git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1 || ! git -C "$REPO" rev-parse --verify HEAD >/dev/null 2>&1; then
        echo "stack.sh: git inside WSL cannot resolve the checkout at $REPO - use a plain git clone, not a worktree." >&2
        return 1
    fi
}

sync_module() {
    require_resolvable_checkout || exit 1
    local ref="${1:-}"
    local target="/var/www/html/modules/$MODULE"
    shop_exec sh -c "rm -rf '$target' && mkdir -p '$target'"
    if [ -n "$ref" ]; then
        git -C "$REPO" archive "$ref" | shop_exec tar -x -C "$target"
    else
        tar -C "$REPO" \
            --exclude=./.git --exclude=./dist --exclude=./docs --exclude=./tests \
            --exclude=./openspec --exclude=./graphify-out --exclude=./.claude \
            --exclude=./node_modules --exclude=./build.ps1 \
            -cf - . | shop_exec tar -x -C "$target"
    fi
    shop_exec chown -R www-data:www-data "$target"
    echo "Synced $MODULE ${ref:-(working tree)}: $(shop_exec sh -c "grep -o \"version *= *'[0-9.]*'\" '$target/$MODULE.php'")"
}

console() { shop_exec su -s /bin/sh www-data -c "php /var/www/html/bin/console $*"; }

sql() {
    "${DC[@]}" exec -T db mariadb -N -B -uprestashop -pprestashop prestashop -e "$1"
}

# PrestaShop 9 installs the hummingbird theme; the storefront specs are written against classic, which the 9.x image still ships.
use_classic_theme() {
    if shop_exec test -d /var/www/html/themes/classic && [ "$(sql "SELECT theme_name FROM ps_shop WHERE id_shop=1")" != "classic" ]; then
        sql "UPDATE ps_shop SET theme_name='classic' WHERE id_shop=1"
        echo "Switched shop 1 to the classic theme"
    fi
}

# The 9.x image combines and caches theme JS/CSS (PS_JS_THEME_CACHE=1); without removing those bundles a synced
# module keeps being served in its old version.
cache_clear() {
    shop_exec sh -c 'rm -rf /var/www/html/var/cache/prod/* /var/www/html/var/cache/dev/*' || true
    shop_exec sh -c "find /var/www/html/themes -path '*/assets/cache/*' -type f \( -name '*.js' -o -name '*.css' \) -delete" || true
}

# The shop image leaves ps_checkpayment and ps_cashondelivery unhooked from paymentOptions; checkout specs expect all three
# classic payment options, so hook them (idempotent: INSERT IGNORE on the (module, shop, hook) key).
hook_payment_modules() {
    sql "INSERT IGNORE INTO ps_hook_module (id_module, id_shop, id_hook, position)
         SELECT m.id_module, 1, h.id_hook, 10 + m.id_module FROM ps_module m JOIN ps_hook h ON h.name='paymentOptions'
         WHERE m.name IN ('ps_checkpayment','ps_cashondelivery')"
}

# The 9.x image ships blockwishlist inactive; the engagement specs need it. Enabling an active or absent module is harmless.
enable_wishlist_module() {
    console prestashop:module enable blockwishlist >/dev/null 2>&1 || true
}

cmd="${1:-}"; shift || true
case "$cmd" in
    up)      "${DC[@]}" up -d; wait_shop ;;
    sync)    sync_module "${1:-}" ;;
    install) console prestashop:module install "$MODULE"; cache_clear ;;
    uninstall) console prestashop:module uninstall "$MODULE" || true; cache_clear ;;
    upgrade) console prestashop:module upgrade "$MODULE"; cache_clear ;;
    reset)
        require_resolvable_checkout || exit 1
        "${DC[@]}" up -d; wait_shop
        if console prestashop:module uninstall "$MODULE" >/dev/null 2>&1; then echo "Uninstalled previous $MODULE"; fi
        sync_module "${1:-}"
        console prestashop:module install "$MODULE"
        hook_payment_modules
        use_classic_theme
        enable_wishlist_module
        cache_clear ;;
    config)
        key="SCM_COOKIE_$1"; val="${2:-}"
        sql "UPDATE ps_configuration SET value='${val//\'/\'\'}', date_upd=NOW() WHERE name='${key}'"
        echo "$key=$(sql "SELECT value FROM ps_configuration WHERE name='${key}' LIMIT 1")" ;;
    sql)     sql "$1" ;;
    down)    "${DC[@]}" down -v ;;
    *)       sed -n '2,14p' "$0"; exit 1 ;;
esac
