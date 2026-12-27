#!/usr/bin/env bash
# Optional single-node companion for a fresh Debian AMD64 installation.
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID == 0 && $(uname -m) == x86_64 ]] || { echo 'Use root on Debian AMD64.'; exit 1; }
source /etc/os-release
[[ $ID == debian && ( $VERSION_ID == 12 || $VERSION_ID == 13 ) ]] || exit 1
for path in /etc/wellnesslog-bao /opt/wellnesslog-bao /var/lib/wellnesslog-bao /etc/systemd/system/wellnesslog-bao.service; do
  [[ ! -e $path && ! -L $path ]] || { echo 'Existing OpenBao files detected. Refusing to overwrite.'; exit 1; }
done
[[ $(wc -l </proc/swaps) == 1 ]] || { echo 'Disable swap first for this local Raft configuration.'; exit 1; }
if [[ -f ../../SHA256SUMS ]]; then (cd ../.. && sha256sum -c SHA256SUMS >/dev/null); fi
umask 077
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
archive=openbao_2.7.4_linux_amd64.tar.gz
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  "https://github.com/openbao/openbao/releases/download/v2.7.4/$archive" -o "$tmp/$archive"
(cd "$tmp" && echo "07da74902ea02b35acf06dd5e446e02fd8dd982f82ca06a0ae6c4e27a38d0cd4  $archive" | sha256sum -c -)
tar -xzf "$tmp/$archive" -C "$tmp" bao LICENSE
openssl req -x509 -newkey rsa:3072 -nodes -days 365 -subj '/CN=localhost' \
  -addext 'subjectAltName=IP:127.0.0.1,DNS:localhost' -keyout "$tmp/tls.key" -out "$tmp/tls.crt"
install -d -m 0755 /opt/wellnesslog-bao /etc/wellnesslog-bao
install -m 0755 "$tmp/bao" /opt/wellnesslog-bao/
install -m 0644 "$tmp/LICENSE" /opt/wellnesslog-bao/
install -m 0600 "$tmp/tls.key" /etc/wellnesslog-bao/
install -m 0644 "$tmp/tls.crt" server.hcl /etc/wellnesslog-bao/
install -m 0644 wellnesslog-bao.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now wellnesslog-bao.service
echo 'Initialize and unseal OpenBao before installing WellnessLog. See docs/openbao.md.'
