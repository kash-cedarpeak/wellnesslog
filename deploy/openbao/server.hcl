ui = false
disable_mlock = true
api_addr = "https://127.0.0.1:8200"
cluster_addr = "https://127.0.0.1:8201"

storage "raft" {
  path = "/var/lib/wellnesslog-bao"
  node_id = "wellnesslog-local"
}

listener "tcp" {
  address = "127.0.0.1:8200"
  cluster_address = "127.0.0.1:8201"
  tls_cert_file = "/etc/wellnesslog-bao/tls.crt"
  tls_key_file = "/run/credentials/wellnesslog-bao.service/tls.key"
  tls_min_version = "tls12"
}
