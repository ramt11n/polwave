#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "$(uname -s)" != Darwin || "$EUID" == 0 ]]; then
  printf '%s\n' 'Run this installer as your regular user on macOS 13 or later.' >&2
  exit 1
fi
mac_version="$(/usr/bin/sw_vers -productVersion)"
if [[ "${mac_version%%.*}" -lt 13 ]]; then
  printf '%s\n' 'Polwave requires macOS 13 or later.' >&2
  exit 1
fi
if ! /usr/bin/xcode-select -p >/dev/null 2>&1 || ! /usr/bin/xcrun --find swiftc >/dev/null 2>&1; then
  printf '%s\n' 'Install Apple Command Line Tools with xcode-select --install, then rerun the installer.' >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1 || ! command -v node >/dev/null 2>&1 || ! node -e '
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 12)) process.exit(1);
'; then
  printf '%s\n' 'Install Node.js 22.12 or later from https://nodejs.org/en/download, then rerun the installer.' >&2
  exit 1
fi

user_app="$HOME/Applications/Polwave.app"
system_app='/Applications/Polwave.app'
if [[ "$#" -gt 1 ]]; then
  printf '%s\n' 'Usage: bash tools/install-mac.sh [applications-directory]' >&2
  exit 1
fi
if [[ "$#" == 1 ]]; then
  destination="$1"
elif [[ -e "$system_app" || -L "$system_app" ]]; then
  if [[ -e "$user_app" || -L "$user_app" ]]; then
    printf '%s\n' 'Two copies of Polwave exist. Pass the Applications directory containing the copy you want to update.' >&2
    exit 1
  fi
  destination='/Applications'
else
  destination="$HOME/Applications"
fi
mkdir -p "$destination"
destination="$(cd "$destination" && pwd -P)"
if [[ ! -w "$destination" ]]; then
  printf 'The Applications directory is not writable: %s\n' "$destination" >&2
  exit 1
fi

case "$(uname -m)" in
  arm64) target=arm64; output=mac-arm64 ;;
  x86_64) target=x64; output=mac ;;
  *) printf '%s\n' 'Unsupported Mac processor.' >&2; exit 1 ;;
esac

npm ci --no-audit --no-fund
POLWAVE_MAC_SIGNING=development POLWAVE_MAC_TARGET="$target" POLWAVE_MAC_APP_ONLY=1 npm run package:mac
version="$(node -p "require('./package.json').version")"
staging="$(mktemp -d "$destination/.polwave-update-source.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
ditto "release/$output/Polwave.app" "$staging/Polwave.app"
"$staging/Polwave.app/Contents/Resources/update-swap" --install-local "$destination/Polwave.app" "$staging/Polwave.app" "$version"
printf '\nInstalled Polwave %s at %s/Polwave.app\n' "$version" "$destination"
