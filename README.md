<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/branding/cover-en.webp">
    <img src="docs/branding/cover-en.gif" width="100%" alt="Polwave. Your VPN on your console. A signal moves from the VPN through a Mac and to a console on the same Wi-Fi.">
  </picture>
</p>

<p align="center">
  <strong>English · <a href="README.fa.md">فارسی</a></strong><br>
  <a href="https://github.com/ramt11n/polwave/releases/latest">Latest release</a> ·
  <a href="docs/setup.md">Setup guide</a> ·
  <a href="docs/verification.md">Compatibility and testing</a>
</p>

[![Release](https://img.shields.io/github/v/release/ramt11n/polwave?color=aa92ee&label=release)](https://github.com/ramt11n/polwave/releases/latest)
[![Build checks](https://github.com/ramt11n/polwave/actions/workflows/verify.yml/badge.svg)](https://github.com/ramt11n/polwave/actions/workflows/verify.yml)
[![License](https://img.shields.io/badge/license-MIT-91e5c4)](LICENSE)

# Polwave

Share your Mac’s existing VPN with an Xbox, PlayStation, TV, or other devices on the same Wi-Fi. Polwave finds the Mac’s route, shows the network settings to enter on your device, and lets you compare the public IPv4 on both devices.

## Download Polwave

| Download | What it does |
| --- | --- |
| **[macOS Universal DMG](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-macOS-Universal.dmg)** | Multi-device IPv4 gateway. macOS 13+, Apple Silicon and Intel build. |
| **[Windows x64 installer](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-Windows-x64-Setup.exe)** | Route and speed diagnostics, plus a shortcut to Windows Mobile hotspot settings. Windows 10/11 x64. |
| [Release notes and all files](https://github.com/ramt11n/polwave/releases/latest) · [SHA-256 checksums](https://github.com/ramt11n/polwave/releases/latest/download/SHA256SUMS.txt) | Preview builds. See the [installation notes](docs/setup.md) for signing and support details. |

### Get a console online

1. Install Polwave and its network helper on the Mac. Connect your VPN, and put the Mac and console on the same Wi-Fi.
2. Select **Set up a device** or **Add device**. Enter each device’s current IPv4 and make a note of its existing IP and DNS settings.
3. Press **Start sharing**. Open **Setup values** for each device and apply the values shown. Use **Verify** to compare exit addresses. Press **Stop sharing** to end the session.

[Full macOS and Windows setup guide](docs/setup.md) · [Smart TV and VPN troubleshooting](docs/connection-checks.md) · [راهنمای نصب و راه‌اندازی فارسی](docs/setup.fa.md)

[![Polwave connection dashboard with Shadowrocket, an active TV, and a paused Xbox](docs/images/connection.png)](docs/images/connection.png)

Example session with one device enabled and one paused.

## Updates

Polwave checks GitHub at launch and every six hours while open. A verified update downloads and applies at the original install location after sharing stops. Preferences stay in place. Use **Settings → App updates** for the installed version, update status, or to turn automatic updates off. [How updates are verified](docs/releases.md)

## Compatibility and privacy

The Mac gateway requires a routable IPv4 VPN tunnel and a device with manually configurable IPv4. The launch, route inspection, and recovery code have been tested. Live console forwarding, multiplayer, and IPv6 leak behavior still need physical-device verification. Devices can continue using their router directly over IPv6. [Test evidence and supported platforms](docs/verification.md)

Basic setup works offline and needs no account. Optional external services include GitHub for updates, IPinfo for the public IPv4 check, and Cloudflare for the small speed test. Network profiles stay on the computer. [Architecture](docs/architecture.md) · [Security](SECURITY.md) · [Connectivity research for Iran](docs/iran.md)

## Support Polwave

Star this repository, report a reproducible issue, or translate the app. **Support** in the app also offers the maker’s existing Plivvi donation routes with offline QR codes and copyable receiving addresses. Giving is optional and all features are free. [Report an issue](https://github.com/ramt11n/polwave/issues/new/choose) · [Contributing](CONTRIBUTING.md) · [Support and reporting provenance](docs/support.md)

## Build from source

Run `npm ci`, `npm test`, and `npm start` with Node.js 22.12 or later. [Build and package](docs/architecture.md#build-and-package) · [Release guide](docs/releases.md) · [Design research](docs/design.md) · [Changelog](CHANGELOG.md)

[MIT license](LICENSE) · Built by [Ramtin](https://github.com/ramt11n) and contributors.
