#!/usr/bin/env bash
# Install / uninstall smoke test of scm_cookieconsent on one PrestaShop version.
#
#   SCM_E2E_PS_TAG=9.1.4-apache tests/smoke/smoke.sh
#
# Uses the e2e stack (tests/e2e/docker-compose.yml + stack.sh, compose project scmcc-e2e), so it
# needs Docker. It starts the shop, installs the module through the PrestaShop console, checks
# the front page and the banner markup, uninstalls the module and checks that nothing is left.
# The stack is NOT stopped here; the caller runs `tests/e2e/stack.sh down`.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STACK="$HERE/../e2e/stack.sh"
PORT="${SCM_E2E_PORT:-8088}"
TAG="${SCM_E2E_PS_TAG:-8.1-apache}"
EXPECTED="${TAG%%-*}"          # 9.1.4-apache -> 9.1.4 ; 8.1-apache -> 8.1
FAILED=0

ok()   { echo "[ OK ] $*"; }
fail() { echo "[FAIL] $*"; FAILED=1; }
sql()  { "$STACK" sql "$1" | tr -d '\r'; }
front() { curl -sL --max-redirs 3 -w '\n%{http_code}' "http://localhost:$PORT/"; }

echo "=== PrestaShop image tag $TAG ==="
"$STACK" up

found="$(sql "SELECT value FROM ps_configuration WHERE name='PS_INSTALL_VERSION' LIMIT 1")"
case "$found" in
    "$EXPECTED"|"$EXPECTED".*) ok "shop reports PrestaShop $found (expected $EXPECTED)" ;;
    *) fail "shop reports '$found', expected $EXPECTED"; exit 1 ;;
esac

"$STACK" sync
"$STACK" install

active="$(sql "SELECT active FROM ps_module WHERE name='scm_cookieconsent'")"
[ "$active" = "1" ] && ok "module row exists and is active" || fail "module row missing or inactive ('$active')"

tables="$(sql "SHOW TABLES LIKE 'ps_scm_cookie_categories%'" | wc -l)"
[ "$tables" -ge 2 ] && ok "both category tables exist" || fail "category tables missing ($tables of 2)"

cfg="$(sql "SELECT COUNT(*) FROM ps_configuration WHERE name LIKE 'SCM_COOKIE_%'")"
[ "$cfg" -gt 0 ] && ok "configuration keys written ($cfg)" || fail "no SCM_COOKIE_ configuration keys after install"

out="$(front)"; code="${out##*$'\n'}"
[ "$code" = "200" ] && ok "front page answers 200 with the module installed" || fail "front page answers $code with the module installed"
# grep -q on a pipe closes it early; with pipefail the writer then dies of SIGPIPE on a page above 64 KB and a present marker reads as missing, so the page is read as a here-string
grep -Fq 'id="scm-cookie-banner"' <<<"$out" && ok "banner markup (#scm-cookie-banner) is on the front page" || fail "banner markup missing on the front page"
grep -Fq 'data-scm-gcm' <<<"$out" && ok "Consent Mode bootstrap is on the front page" || fail "Consent Mode bootstrap missing on the front page"

"$STACK" uninstall

left="$(sql "SELECT COUNT(*) FROM ps_module WHERE name='scm_cookieconsent'")"
[ "$left" = "0" ] && ok "module row removed" || fail "module row still present after uninstall"
tables="$(sql "SHOW TABLES LIKE 'ps_scm_cookie_categories%'" | wc -l)"
[ "$tables" = "0" ] && ok "category tables dropped" || fail "$tables category table(s) left after uninstall"
cfg="$(sql "SELECT COUNT(*) FROM ps_configuration WHERE name LIKE 'SCM_COOKIE_%'")"
[ "$cfg" = "0" ] && ok "configuration keys removed" || fail "$cfg SCM_COOKIE_ key(s) left after uninstall"
hooks="$(sql "SELECT COUNT(*) FROM ps_hook_module hm JOIN ps_module m ON m.id_module=hm.id_module WHERE m.name='scm_cookieconsent'")"
[ "$hooks" = "0" ] && ok "hook registrations removed" || fail "$hooks hook registration(s) left after uninstall"

out="$(front)"; code="${out##*$'\n'}"
[ "$code" = "200" ] && ok "front page answers 200 after uninstall" || fail "front page answers $code after uninstall"
grep -Fq 'id="scm-cookie-banner"' <<<"$out" && fail "banner markup still on the front page after uninstall" || ok "banner markup gone after uninstall"

if [ "$FAILED" -ne 0 ]; then echo "SMOKE FAILED on $TAG"; exit 1; fi
echo "SMOKE PASSED on $TAG"
