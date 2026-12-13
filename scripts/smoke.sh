#!/usr/bin/env bash
# Post-deploy smoke check. Usage: scripts/smoke.sh https://your-service.onrender.com
# Fails unless the home page and a direct visit to /edit answer with every production security header,
# and the built script the home page names is really served.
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
# Unknown addresses answer with the home page, so the type matters as much as the status.
script=$(curl -s -m 60 "$BASE/" | grep -oE '/assets/[^"]+\.js' | head -n 1)
if reply=$(curl -s -m 60 -w '\n%{http_code} %{content_type} %{size_download}' "$BASE${script:-/no-script-on-the-home-page}"); then
  body=${reply%$'\n'*}
  if [[ $body =~ [^[:space:]] && ! $body =~ ^[[:space:]]*'<' ]]; then
    check "built script" "${reply##*$'\n'}" '^200 (text|application)/javascript(;.*)? [1-9][0-9]*$'
  else
    echo "FAIL built script (empty or HTML body)"; fail=1
  fi
else
  echo "FAIL built script (download failed)"; fail=1
fi
exit $fail
