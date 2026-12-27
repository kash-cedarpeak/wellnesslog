"""Read one KV v2 document before starting the self-hosted service."""
import base64
import http.client
import json
import os
from pathlib import Path
import re
import ssl
import sys
from urllib.parse import urlsplit

APP = "/opt/wellnesslog/wellnesslog"
KEYS = {"GOOGLE_CLIENT_SECRET", "OURA_CLIENT_ID", "OURA_CLIENT_SECRET", "OURA_SYNC_KEY"}


def fetch(directory):
    config = json.loads((directory / "openbao.json").read_text())
    url = urlsplit(config["url"])
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or url.query or url.fragment or ".." in url.path
            or not re.fullmatch(r"/v1/[A-Za-z0-9_-]+/data/[A-Za-z0-9_./-]+", url.path)):
        raise ValueError()
    token = (directory / "openbao.token").read_text().strip()
    if not token or not token.isascii() or not token.isprintable():
        raise ValueError()
    tls = ssl.create_default_context(cafile=config.get("ca"))
    conn = http.client.HTTPSConnection(url.hostname, url.port, context=tls, timeout=10)
    try:
        # Direct connection only. Never forward the token through a proxy or redirect.
        conn.request("GET", url.path, headers={"X-Vault-Token": token})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError()
        raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError()
        return json.loads(raw)["data"]["data"]
    finally:
        conn.close()


def environment(data, current):
    if not isinstance(data, dict) or not data.keys() <= KEYS or "GOOGLE_CLIENT_SECRET" not in data:
        raise ValueError()
    if any(not isinstance(v, str) or not v or not v.isascii() or not v.isprintable()
           or any(c.isspace() for c in v) for v in data.values()):
        raise ValueError()
    if set(current) & (KEYS | {"OURA_SYNC_KEY_FILE"}):
        raise ValueError()
    oura = {"OURA_CLIENT_ID", "OURA_CLIENT_SECRET"}
    if (bool(data.keys() & oura) or "OURA_SYNC_KEY" in data or current.get("OURA_PILOT_ACCOUNT")) and (
            not oura <= data.keys() or not current.get("OURA_PILOT_ACCOUNT")):
        raise ValueError()
    env = dict(current)
    env.update(data)
    if "OURA_SYNC_KEY" in env:
        # Pass only a file descriptor to the existing key-file interface.
        key = base64.b64decode(env.pop("OURA_SYNC_KEY"), validate=True)
        if len(key) != 32:
            raise ValueError()
        fd = os.memfd_create("oura-sync", flags=0)
        if os.write(fd, key) != len(key):
            raise OSError()
        os.lseek(fd, 0, os.SEEK_SET)
        os.set_inheritable(fd, True)
        env["OURA_SYNC_KEY_FILE"] = f"/proc/self/fd/{fd}"
    return env


if __name__ == "__main__":
    try:
        secrets = fetch(Path(os.environ["CREDENTIALS_DIRECTORY"]))
        env = environment(secrets, os.environ)
        if sys.argv[1:] == ["--check"]:
            print("OpenBao configuration verified.")
        elif len(sys.argv) == 1:
            os.execve(APP, [APP], env)
        else:
            raise ValueError()
    except Exception:
        sys.exit("OpenBao startup failed. Check TLS, unseal status, credentials and KV fields.")
