"""Exercise the self-hosted OpenBao loader with synthetic credentials."""
import base64
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("loader", ROOT / "deploy/openbao/start.py")
loader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(loader)
LOGIN = {"GOOGLE_CLIENT_SECRET": "synthetic"}
OURA = dict(LOGIN, OURA_CLIENT_ID="test", OURA_CLIENT_SECRET="synthetic")


class OpenBao(unittest.TestCase):
    def test_read_only(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(loader.http.client, "HTTPSConnection") as tls:
            d = Path(tmp)
            (d / "openbao.token").write_text("token\n")
            config = d / "openbao.json"
            response = tls.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = json.dumps({"data": {"data": LOGIN}}).encode()
            for bad in ["http://host/v1/kv/data/key", "https://user@host/v1/kv/data/k",
                        "https://host/v1/kv/data/../key", "https://host/v1/sys/health"]:
                config.write_text(json.dumps({"url": bad}))
                with self.assertRaises(ValueError):
                    loader.fetch(d)
            tls.assert_not_called()
            config.write_text(json.dumps({"url": "https://host/v1/kv/data/app"}))
            self.assertEqual(loader.fetch(d), LOGIN)
            tls.return_value.request.assert_called_once_with("GET", "/v1/kv/data/app", headers={"X-Vault-Token": "token"})
            for code in [302, 403, 503]:
                response.status = code
                with self.assertRaises(ValueError):
                    loader.fetch(d)

    def test_minimum_credentials(self):
        self.assertEqual(loader.environment(LOGIN, {}), LOGIN)
        for data, env in [
            ({}, {}), ({"GOOGLE_CLIENT_SECRET": ""}, {}), (dict(LOGIN, PATH="any"), {}),
            (LOGIN, LOGIN), (OURA, {}), (dict(LOGIN, OURA_CLIENT_ID="only"), {}),
            (dict(OURA, OURA_SYNC_KEY="AAAA"), {"OURA_PILOT_ACCOUNT": "example"}),
        ]:
            with self.assertRaises(ValueError):
                loader.environment(data, env)

    @unittest.skipUnless(hasattr(os, "memfd_create"), "Linux anonymous file")
    def test_key_is_file_only(self):
        key = bytes(range(32))
        data = dict(OURA, OURA_SYNC_KEY=base64.b64encode(key).decode())
        env = loader.environment(data, {"OURA_PILOT_ACCOUNT": "example"})
        self.assertNotIn("OURA_SYNC_KEY", env)
        path = Path(env["OURA_SYNC_KEY_FILE"])
        try:
            self.assertEqual(path.read_bytes(), key)
            self.assertTrue(os.get_inheritable(int(path.name)))
        finally:
            os.close(int(path.name))


if __name__ == "__main__":
    unittest.main()
