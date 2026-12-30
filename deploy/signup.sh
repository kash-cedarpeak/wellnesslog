#!/usr/bin/env bash
# Sourced by the Debian installer before any packages or accounts are created.
choose_signup() {
  local response
  if [[ ! -v GOOGLE_ALLOWED_EMAILS && ! -v GOOGLE_OPEN_SIGNUP ]]; then
    printf '%s\n' 'Enter your own Google address or the permitted addresses for an eligible public-benefit program, separated by commas.' >&2
    read -rp 'Allowed Google addresses: ' response || return 1
    if [[ $response == OPEN ]]; then
      GOOGLE_OPEN_SIGNUP=true
    else
      GOOGLE_ALLOWED_EMAILS=$response
    fi
  fi
  if [[ -v GOOGLE_ALLOWED_EMAILS ]]; then
    local email='[a-zA-Z0-9_+%-]+([.][a-zA-Z0-9_+%-]+)*@[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?([.][a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+'
    if [[ -v GOOGLE_OPEN_SIGNUP || ! $GOOGLE_ALLOWED_EMAILS =~ ^$email(,$email)*$ ]]; then
      echo 'Supply a nonempty comma-separated Google allowlist without spaces, or choose open signup separately.' >&2
      return 1
    fi
    printf 'GOOGLE_ALLOWED_EMAILS=%s\n' "$GOOGLE_ALLOWED_EMAILS"
  elif [[ $GOOGLE_OPEN_SIGNUP == true ]]; then
    echo 'Open signup selected. Every verified Google account can create a journal.' >&2
    echo 'GOOGLE_OPEN_SIGNUP=true'
  else
    echo 'Set GOOGLE_OPEN_SIGNUP=true only for intentional open signup.' >&2
    return 1
  fi
}
