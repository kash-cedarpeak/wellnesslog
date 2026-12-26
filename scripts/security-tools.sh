#!/usr/bin/env bash
# Linux x86-64 GitHub runners only. Keep build and runtime dependencies separate.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_PATH:?}"
dir=$(mktemp -d "$RUNNER_TEMP/wl-tools.XXXXXXXX")
cd "$dir"
install_tool() {
  local url=$1 digest=$2 tool=$3
  curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --retry 3 "$url" -o tool.tar.gz
  echo "$digest  tool.tar.gz" | sha256sum --check -
  tar -xzf tool.tar.gz "$tool"
}
if [[ ${1:-} == promotion ]]; then
  install_tool https://github.com/oras-project/oras/releases/download/v1.5.0/oras_1.5.0_linux_amd64.tar.gz \
    a3f9600ede822fa0eacc1160cb27243c1253f62cf2ddada7bebe203c551e6bb6 oras
  echo "$dir" >> "$GITHUB_PATH"
  exit 0
elif [[ ${1:-} == workflows ]]; then
  install_tool https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz \
    8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 actionlint
  install_tool https://github.com/zizmorcore/zizmor/releases/download/v1.33.1/zizmor-x86_64-unknown-linux-gnu.tar.gz \
    3e6a301c7a820a2501915f5a9de8c0486da82bdec7965f068477538a98743d43 zizmor
  echo "$dir" >> "$GITHUB_PATH"
  exit 0
fi
install_tool https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz \
  c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6 trivy
if [[ ${1:-} == audit ]]; then
  install_tool https://github.com/anchore/syft/releases/download/v1.58.0/syft_1.58.0_linux_amd64.tar.gz \
    8bf6b1b9f1cd0b9eaca595f8f4b45f5d2815850a5b0f78d31fac0023772d24e8 syft
elif [[ ${1:-} != image ]]; then
  install_tool https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
    551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb gitleaks
fi
echo "$dir" >> "$GITHUB_PATH"
