#!/usr/bin/env bash
# Post-deploy smoke check. Usage: scripts/smoke.sh https://your-service.onrender.com
# Fails unless the home page and a direct visit to /edit answer with every production security header and
# load the app, and the built script and stylesheet are really served.
# It cannot run the app, so open the board as well.
set -u
BASE="${1:?usage: smoke.sh <base-url>}"; BASE="${BASE%/}"
fail=0
check() { # name text wanted-pattern
  if grep -qiE -- "$3" <<< "$2"; then echo "PASS $1"; else echo "FAIL $1 (want $3)"; fail=1; fi
}
page() { # name path
  local reply
  reply=$(curl -s -o /dev/null -D - -m 60 -w 'status: %{http_code}\n' "$BASE$2" | tr -d '\r')
  check "$1 status" "$reply" '^status: 200$'
  check "$1 x-content-type-options" "$reply" '^x-content-type-options: nosniff$'
  check "$1 x-frame-options" "$reply" '^x-frame-options: DENY$'
  check "$1 referrer-policy" "$reply" '^referrer-policy: strict-origin-when-cross-origin$'
  # The whole policy, so an extra rule that lets in other sites fails too.
  check "$1 content-security-policy" "$reply" "^content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'$"
  # Sent only when NODE_ENV is production. At least 12 days.
  check "$1 strict-transport-security" "$reply" '^strict-transport-security: max-age=[1-9][0-9]{6,}'
}
start=$(date +%s)
page "home page" "/"
echo "first response took $(( $(date +%s) - start ))s (cold start)"
page "direct /edit visit" "/edit"
home=$(curl -s -m 60 "$BASE/")
script=$(grep -oE '/assets/[^"]+\.js' <<< "$home" | head -n 1)
style=$(grep -oE '/assets/[^"]+\.css' <<< "$home" | head -n 1)
check "home page content" "$home" 'id="root"'
# Every address gets the same page, so /edit must be the home page too.
if [[ -n $script && $(curl -s -m 60 "$BASE/edit") == "$home" ]]; then echo "PASS direct /edit visit content"
else echo "FAIL direct /edit visit content (want the home page with its script)"; fail=1; fi

# A missing file also answers 200 with the home page, so the type and a piece of the app's own code must match.
file() { # name path wanted-type text-only-the-real-file-has
  local reply
  if [[ -n $2 ]] && reply=$(curl -s -m 60 -w '\n%{http_code} %{content_type}' "$BASE$2"); then
    check "$1 type" "${reply##*$'\n'}" "^200 $3(;.*)?$"
    if grep -qF -- "$4" <<< "${reply%$'\n'*}"; then echo "PASS $1 content"; else echo "FAIL $1 content (no $4 in it)"; fail=1; fi
  else
    echo "FAIL $1 (not named on the home page, or download failed)"; fail=1
  fi
}
file "built script" "$script" '(text|application)/javascript' 'kanban-demo-tickets-v1'
file "stylesheet" "$style" 'text/css' '.ticket-card'
exit $fail
