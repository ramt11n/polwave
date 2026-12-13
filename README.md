<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/branding/cover-en.webp">
    <img src="docs/branding/cover-en.gif" width="100%" alt="Polwave. VPN sharing for your devices. macOS sharing and Windows diagnostics for connections to smart TVs, PlayStation, Xbox, and other devices.">
  </picture>
</p>

<p align="center">
  <strong>English · <a href="README.fa.md">فارسی</a></strong><br>
  <a href="https://ramt11n.github.io/polwave/">Project website</a> ·
  <a href="https://github.com/ramt11n/polwave/releases">Releases</a> ·
  <a href="docs/setup.md">Setup guide</a> ·
  <a href="docs/verification.md">Compatibility and testing</a>
</p>

[![Stable release](https://img.shields.io/github/v/release/ramt11n/polwave?color=aa92ee&label=stable)](https://github.com/ramt11n/polwave/releases)
[![Build checks](https://github.com/ramt11n/polwave/actions/workflows/verify.yml/badge.svg)](https://github.com/ramt11n/polwave/actions/workflows/verify.yml)
[![License](https://img.shields.io/badge/license-MIT-91e5c4)](LICENSE)

# Polwave · VPN sharing for your devices

Polwave is a local VPN bridge project for Windows PCs and Macs. It’s designed for smart TVs, PlayStation 5, Xbox, and other devices with configurable network settings. The current macOS build shares an existing VPN with devices on the same Wi-Fi. The Windows build provides connection diagnostics and opens Windows Mobile hotspot settings. A built-in Windows gateway is planned.

## Download Polwave

| Download | What it does |
| --- | --- |
| **[macOS downloads and setup](https://ramt11n.github.io/polwave/#mac-download)** | Apple Silicon and Intel DMGs for macOS 13 or later. macOS may require first-open approval. [Source installation](docs/setup.md#install-from-source) is also available. |
| **[Windows x64 installer](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-Windows-x64-Setup.exe)** | Route and speed diagnostics, plus a shortcut to Windows Mobile hotspot settings. Windows 10/11 x64. |

### Share with a device from macOS

1. Install Polwave and its network helper on the Mac. Connect your VPN and put the Mac and receiving devices on the same Wi-Fi.
2. Select **Set up a device** or **Add device**. Enter each device’s current IPv4 and make a note of its existing IP and DNS settings.
3. Press **Start sharing**. Open **Setup values** for each device and apply the values shown. Use **Verify** to compare exit addresses. Press **Stop sharing** to end the session.

[macOS setup guide](docs/setup.md#macos-13-and-later) · [Windows setup guide](docs/setup.md#windows-10-and-11-x64) · [Smart TV and VPN troubleshooting](docs/connection-checks.md) · [راهنمای نصب و راه‌اندازی فارسی](docs/setup.fa.md)

Use **Gaming** to troubleshoot FC 27, Fortnite, Rocket League, Apex Legends or Call of Duty / Warzone. The Mac app can compare DNS resolvers over your existing VPN while sharing is active. [Gaming guide](docs/connection-checks.md#xbox-is-online-but-fc-27-or-another-game-fails)

Use **Connection → Set up device DNS** to keep a console on its regular router and give it custom DNS. The Mac can keep using its VPN, and other devices can still use Polwave’s VPN sharing. [DNS-only setup](docs/setup.md#use-dns-only-on-a-device)

For a console already using the Mac gateway, choose **Forward DNS through this Mac** on its device card. Select a resolver in Polwave while keeping the console’s current network settings. [DNS forwarding setup](docs/setup.md#forward-dns-through-the-mac)

[![Polwave connection dashboard with Shadowrocket, an active TV, and a paused Xbox](docs/images/connection.png)](docs/images/connection.png)

Example session with one device enabled and one paused.

## Updates

Polwave checks GitHub at launch and every six hours while open. Verified updates install in place after sharing stops and keep your preferences. To check for preview releases as well, turn on **Settings → App updates → Include preview releases**. [How updates are verified](docs/releases.md)

## Compatibility and privacy

The Mac gateway requires a routable IPv4 VPN tunnel and a device with manually configurable IPv4. The launch, route inspection, and recovery code have been tested. Forwarding to physical devices, multiplayer, and IPv6 leak behavior still need verification. Devices can continue using their router directly over IPv6. [Test evidence and supported platforms](docs/verification.md)

Basic setup works offline and needs no account. Optional external services include GitHub for updates, IPinfo for the public IPv4 check, and Cloudflare for the small speed test. Network profiles stay on the computer. [Architecture](docs/architecture.md) · [Security](SECURITY.md) · [Connectivity research for Iran](docs/iran.md)

## Support Polwave

Star this repository, report a reproducible issue, or translate the app. **Support** in the app also offers the maker’s existing Plivvi donation routes with offline QR codes and copyable receiving addresses. Giving is optional and all features are free. [Report an issue](https://github.com/ramt11n/polwave/issues/new/choose) · [Contributing](CONTRIBUTING.md) · [Support and reporting provenance](docs/support.md)

## Build from source

Run `npm ci`, `npm test`, and `npm start` with Node.js 22.12 or later. [Build and package](docs/architecture.md#build-and-package) · [Release guide](docs/releases.md) · [Design research](docs/design.md) · [Changelog](CHANGELOG.md)

[MIT license](LICENSE) · Built by [Ramtin](https://github.com/ramt11n) and contributors.
