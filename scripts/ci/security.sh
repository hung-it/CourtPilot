#!/usr/bin/env bash
set -euo pipefail

tools_dir="$(mktemp -d)"
trap 'rm -rf -- "$tools_dir"' EXIT
mkdir -p backend/target

curl -fsSL --retry 3 -o "$tools_dir/gitleaks.tar.gz" \
  https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz
curl -fsSL --retry 3 -o "$tools_dir/osv-scanner" \
  https://github.com/google/osv-scanner/releases/download/v2.7.1/osv-scanner_linux_amd64
printf '%s  %s\n' \
  551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb "$tools_dir/gitleaks.tar.gz" \
  fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8 "$tools_dir/osv-scanner" \
  | sha256sum --check
tar -xzf "$tools_dir/gitleaks.tar.gz" -C "$tools_dir" gitleaks
chmod +x "$tools_dir/osv-scanner"

"$tools_dir/gitleaks" git --log-opts=--all --redact=100 --no-banner .

result=0
"$tools_dir/osv-scanner" scan source --all-packages --format json \
  --lockfile=backend/pom.xml --lockfile=web-admin/package-lock.json \
  --lockfile=web-app/package-lock.json --output-file "$tools_dir/osv.json" || result=$?
if (( result > 1 )); then exit "$result"; fi
python3 scripts/ci/check-advisories.py "$tools_dir/osv.json" backend/target/security-summary.json
