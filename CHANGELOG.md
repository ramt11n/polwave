# Changelog

## 0.3.6 · DNS forwarding through the Mac

- Forward IPv4 DNS over UDP and TCP for selected devices that already use the Mac as their Polwave gateway.
- Select an upstream preset or custom address in Polwave. Upstream queries use the Mac’s Wi-Fi route while other device traffic follows the VPN.
- Includes an updated network helper and a live reply count for the current sharing session.

## 0.3.5 · Device DNS

- DNS-only profiles on macOS and Windows with custom IPv4 addresses, seven Iranian presets and six public alternatives.
- Per-device routing lets DNS-only devices use their router alongside devices using the Mac VPN gateway.
- English and Persian instructions show where to enter DNS, run the console network test, and restore the original settings.

## 0.3.4 · Update channels

- Stable checks show their channel. Enable **Include preview releases** to check stable and preview releases together.
- Authenticated preview packages update in place. The update panel opens the exact GitHub release when a manual installer is required.
- Signed update packages deliver this release to existing installations, including 0.3.2.

## 0.3.3 · Gaming diagnostics preview

- Bilingual Gaming profiles for FC 27, Fortnite, Rocket League, Apex Legends and Call of Duty / Warzone.
- Publisher status and troubleshooting links, with guidance for Xbox multiplayer checks and comparing connections in Iran.
- Optional Cloudflare and Quad9 comparison over the active Mac VPN. DNS probes leave existing sharing, network settings and console DNS alone.

## 0.3.2 · Stable Mac release

- Apple Silicon and Intel DMGs with bilingual first-open instructions.
- The project site explains Mac processor selection and the one-time approval macOS may request.

## 0.3.1 · Mac source installation

- Apple Silicon and Intel Mac installers use single-architecture bundles and smaller compressed disk images.
- Mac updates use an archive matched to the installed architecture. The universal archive remains available to the 0.3.0 updater.
- The public release process requires Developer ID signatures and Apple notarization tickets for Mac artifacts.
- A source installer builds and installs Polwave locally on Apple Silicon and Intel Macs.
- Network scans run less often while the dashboard is idle.

## 0.3.0 · Device control and connection checks

- Large Start and Stop controls, saved device list, and individual pause, edit, and removal.
- macOS helper version 2 with per-device NAT and authenticated live reconfiguration.
- Local Wi-Fi, laptop DNS and HTTPS, forwarding status, and guarded repair for unused forwarding.
- VPN service name matched against the active route where macOS reports it, with an approximate public exit region and optional server lookup.

## 0.2.0 · GitHub preview

- Public bilingual repository, animated covers, and versioned GitHub installers.
- Automatic updates with pinned Ed25519 manifests and in-place platform installation.
- Support page with issue reporting, maker links, and 14 offline Plivvi receiving QR codes.

## 0.1.0 · development preview

- Same-Wi-Fi IPv4 gateway for one device on macOS, with a separate privileged helper and rollback.
- Guided device setup in English and Persian, with local-only inspection and opt-in IPv4 and speed checks.
- Windows route diagnostics and a shortcut to Mobile hotspot settings.
- Installer build scripts, automated tests, and a physical-device test plan.
