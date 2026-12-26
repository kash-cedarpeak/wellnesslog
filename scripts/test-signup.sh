#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=deploy/signup.sh
source deploy/signup.sh
unset GOOGLE_ALLOWED_EMAILS GOOGLE_OPEN_SIGNUP
allow='owner@example.org,person+work@example.org'
[[ $(choose_signup <<<"$allow") == "GOOGLE_ALLOWED_EMAILS=$allow" ]]
[[ $(GOOGLE_ALLOWED_EMAILS=$allow choose_signup </dev/null) == "GOOGLE_ALLOWED_EMAILS=$allow" ]]
[[ $(choose_signup <<< OPEN) == GOOGLE_OPEN_SIGNUP=true ]]
[[ $(GOOGLE_OPEN_SIGNUP=true choose_signup </dev/null) == GOOGLE_OPEN_SIGNUP=true ]]
reject() { if "$@" >/dev/null 2>&1; then echo 'Invalid signup configuration accepted'; exit 1; fi; }
reject choose_signup </dev/null
for text in '' 'yes' 'open' 'bad@' 'a@b.com,' 'a@b.com,c' 'a@b.com c@d.com' 'a@b.com..org' 'a@b.com#'; do
  reject choose_signup <<< "$text"
done
GOOGLE_ALLOWED_EMAILS='' reject choose_signup <<< OPEN
GOOGLE_ALLOWED_EMAILS=$allow GOOGLE_OPEN_SIGNUP=true reject choose_signup </dev/null
GOOGLE_OPEN_SIGNUP=false reject choose_signup </dev/null
echo 'Signup selection passed.'
