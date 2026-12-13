#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
swiftc -D TESTING native/Helper.swift native/DNSForward.swift test/native.swift -o "$tmp/gateway-tests"
"$tmp/gateway-tests"
