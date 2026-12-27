# OpenBao for self-hosted WellnessLog

Use the packaged companion installer on a dedicated Debian 12 or 13 AMD64 host, or connect an existing [OpenBao](https://openbao.org/docs/) server. Both are optional. The standard install uses a protected file. Neither setup needs Google Secret Manager, Resend or any email delivery service. Sign-in still uses Google OAuth.

WellnessLog reads one [KV v2](https://openbao.org/docs/secrets/kv/kv-v2/) secret over HTTPS at service startup. Supply a limited read token. Keep administrative tokens and recovery or unseal keys outside the app. The installer includes the configuration, startup adapter, policy and installer. It fetches the official OpenBao 2.7.4 Linux archive over HTTPS and verifies its pinned SHA-256 before extraction. Existing servers need no additional OpenBao installation.

## Choose a server

**Existing OpenBao.** Use an initialized and unsealed instance reachable over HTTPS. Ask the operator for a dedicated KV v2 path and a token with read access to just that path. Skip the local server steps. Adjust the policy, mount, path and URL together.

**Local companion.** Use a fresh dedicated host with persistent storage and swap disabled across reboots. The single-node [Raft](https://openbao.org/docs/configuration/storage/raft/) service binds only to loopback and uses TLS. It is a separate process from the journal. Run from the extracted, verified distribution as root.

```sh
apt-get update
apt-get install -y ca-certificates curl openssl
bash deploy/openbao/install-local.sh
export PATH="/opt/wellnesslog-bao:$PATH"
export BAO_ADDR=https://127.0.0.1:8200
export BAO_CACERT=/etc/wellnesslog-bao/tls.crt
bao operator init
```

Perform [initialization](https://openbao.org/docs/commands/operator/init/) only once in a trusted terminal. Securely distribute and store the unseal shares and initial root token outside this host. Never put them in the application configuration, chat or a repository. Run `bao operator unseal` interactively until the threshold is met. Sign in with `bao login` at the prompt. Enable KV v2 with `bao secrets enable -path=secret kv-v2` on this new server.

After a reboot, unseal the local server again. WellnessLog retries startup while the store is sealed. Schedule encrypted Raft snapshots separately from journal backups, practice recovery, maintain OpenBao security updates and renew the local TLS certificate before its one-year expiry. The local installer refuses to overwrite an existing setup.

## Set up credentials

Create one dedicated secret. For a first install, only `GOOGLE_CLIENT_SECRET` is needed. Use an interactive, hidden prompt in Bash. Keep shell tracing off.

```bash
set +x
read -rsp 'Google OAuth client secret: ' secret
printf '%s' "$secret" | bao kv put -mount=secret wellnesslog GOOGLE_CLIENT_SECRET=-
unset secret
bao policy write wellnesslog-read deploy/openbao/read.hcl
install -d -m 0750 /etc/wellnesslog
umask 077
bao token create -policy=wellnesslog-read -no-default-policy -ttl=720h -field=token > /etc/wellnesslog/openbao.token
```

With an existing token, use a protected editor to put only that token in `/etc/wellnesslog/openbao.token`. Rotate before the actual expiry set by OpenBao. The adapter does not renew tokens. Revoke old tokens after verifying the replacement on restart. Follow [OpenBao token guidance](https://openbao.org/docs/concepts/tokens/) to retire the initial root token once another administrative access method is working.

Create `/etc/wellnesslog/openbao.json` with the full KV v2 read URL. For a publicly trusted certificate, omit the `ca` property. A private CA file must be readable by the service user.

```json
{
  "url": "https://127.0.0.1:8200/v1/secret/data/wellnesslog",
  "ca": "/etc/wellnesslog-bao/tls.crt"
}
```

```sh
chown root:root /etc/wellnesslog/openbao.{json,token}
chmod 0600 /etc/wellnesslog/openbao.{json,token}
bash deploy/install.sh journal.example.org --openbao
```

Use your own host name and follow the [self-hosting guide](self-hosting.md) for sign-in, account access and backups. The Google client ID remains in the app settings. The installer checks access before configuring the app and uses systemd credentials on each start. Missing, ambiguous or unreadable secrets stop startup. No credentials are sent to the browser.

## Existing installations and Oura

Back up your current configuration securely. Keep the same Google credentials and existing Oura encryption key. If [Oura](oura.md) is enabled, include `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET` in the same secret and keep `OURA_PILOT_ACCOUNT` in the service environment. For ongoing sync add `OURA_SYNC_KEY` as standard base64 of the original 32 binary bytes. The adapter supplies it through an anonymous Linux file descriptor. For a new installation, add the Oura fields only after setting up sign-in and identifying the pilot account.

To switch an existing Debian service, install Python 3 and copy the adapter and drop-in from the verified package.

```sh
install -m 0644 deploy/openbao/start.py /opt/wellnesslog/openbao-start.py
install -D -m 0644 deploy/openbao/wellnesslog.conf /etc/systemd/system/wellnesslog.service.d/openbao.conf
```

Remove duplicate secrets and `OURA_SYNC_KEY_FILE` from previous active service settings. Reload systemd, restart WellnessLog and check health and sign-in. The adapter accepts only the four named fields. To revert, restore the original protected settings, disable the OpenBao drop-in, reload systemd and restart the app. Confirm sign-in and sync before revoking the read token. Leave the secret store and its data intact.
