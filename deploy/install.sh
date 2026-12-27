#!/bin/bash
# First install on a dedicated, fresh Debian 12 or 13 AMD64 server only.
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID = 0 && $(uname -m) = x86_64 ]] || { echo 'Needs root on Debian 12 or 13 AMD64'; exit 1; }
source /etc/os-release
pg=15; if [[ $VERSION_ID = 13 ]]; then pg=17; fi
[[ $ID = debian && ( $VERSION_ID = 12 || $VERSION_ID = 13 ) ]] || { echo 'Use a fresh Debian 12 or 13 guest'; exit 1; }
domain=${1:-}
[[ $domain =~ ^[a-z0-9]+([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]+([a-z0-9-]*[a-z0-9])?)+$ ]] || { echo 'Supply a hostname without https or path'; exit 1; }
[[ ! -e /etc/caddy/Caddyfile && ! -d /etc/postgresql && ! -e /opt/wellnesslog ]] || { echo 'Existing installation detected. Refusing to overwrite.'; exit 1; }
(cd .. && sha256sum -c SHA256SUMS)
# shellcheck source=deploy/signup.sh
source ./signup.sh
signup=$(choose_signup)
read -rp 'Google web client ID: ' client
[[ $client =~ ^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$ ]] || { echo 'Check the Google client ID.'; exit 1; }
mode=${2:-}
case "$mode" in
  --openbao)
    for file in /etc/wellnesslog/openbao.{json,token}; do
      [[ -f $file && ! -L $file && $(stat -c '%u:%a' "$file") == 0:600 ]] || { echo 'Prepare root-only OpenBao credentials first. See docs/openbao.md.'; exit 1; }
    done
    ;;
  "")
    read -rsp 'Google web client secret: ' secret
    echo
    [[ $secret =~ ^[A-Za-z0-9_-]+$ ]] || { echo 'Check the Google client secret.'; exit 1; }
    ;;
  *) echo 'Only --openbao is supported as the second argument.'; exit 1 ;;
esac
apt-get update
if [[ $mode == --openbao ]]; then
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3 ca-certificates
  CREDENTIALS_DIRECTORY=/etc/wellnesslog /usr/bin/python3 -I -B openbao/start.py --check
fi
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql caddy restic ca-certificates curl
if [[ $mode == --openbao ]]; then
  install -D -m 0644 openbao/start.py /opt/wellnesslog/openbao-start.py
  install -D -m 0644 openbao/wellnesslog.conf /etc/systemd/system/wellnesslog.service.d/openbao.conf
fi
useradd --system --user-group --home-dir /nonexistent --shell /usr/sbin/nologin wellnesslog
install -d -m 0755 /opt/wellnesslog
install -d -m 0750 -g wellnesslog /etc/wellnesslog
install -m 0755 ../wellnesslog backup /opt/wellnesslog/
install -m 0644 wellnesslog.service wellnesslog-backup.service wellnesslog-backup.timer /etc/systemd/system/
install -m 0644 postgres.conf /etc/postgresql/$pg/main/conf.d/wellnesslog.conf
systemctl enable postgresql
systemctl restart postgresql@$pg-main
runuser -u postgres -- createuser --no-superuser --no-createdb --no-createrole wellnesslog
runuser -u postgres -- createdb -O wellnesslog wellnesslog
dsn='postgres://wellnesslog@localhost/wellnesslog?host=/var/run/postgresql&sslmode=disable'
(umask 077
printf 'ORIGIN=https://%s\nDATABASE_URL=%s\nGOOGLE_CLIENT_ID=%s\n' "$domain" "$dsn" "$client" >/etc/wellnesslog/app.env
if [[ $mode != --openbao ]]; then printf 'GOOGLE_CLIENT_SECRET=%s\n' "$secret" >>/etc/wellnesslog/app.env; fi
printf '%s\n' "$signup" >>/etc/wellnesslog/app.env)
unset secret
runuser -u wellnesslog -- env DATABASE_URL="$dsn" /opt/wellnesslog/wellnesslog migrate
sed "s/DOMAIN_PLACEHOLDER/$domain/g" Caddyfile >/etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable --now wellnesslog
curl --retry 10 --retry-connrefused --retry-delay 2 -fsS http://127.0.0.1:8787/healthz
systemctl enable caddy
systemctl restart caddy
echo 'Installation complete. Configure backups, country filtering and the firewall before opening registration.'
