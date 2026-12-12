# Architecture and builds

The desktop shell uses Electron to keep one offline English/Persian UI and test the same renderer on both operating systems. A dedicated local origin serves only packaged UI files under the renderer’s content security policy. Swift handles the narrow privileged macOS path. The power and packaging overhead of Chromium is the trade-off for sharing the renderer. The Swift helper has no third-party runtime dependency. A single native SwiftUI client would not cover Windows. Rust and Qt could serve as cross-platform shells, but would still require operating-system-specific networking and privileging. Measured memory and power benchmarks remain open.

## macOS path

1. The unprivileged process inspects the active Wi-Fi interface and scoped gateway. Two destination route lookups nominate a conventional IPv4 tunnel. Route lookups do not contact the probe destinations.
2. The renderer collects the device's existing IPv4 and provides network values to enter. The main process parses addresses, validates the subnet and checks that the DNS addresses currently use the candidate tunnel.
3. The root-owned helper is installed in `/Library/PrivilegedHelperTools`. macOS authorizes `serve` or `recover` on demand. The helper revalidates the device, current router, DNS and tunnel and refuses an existing forwarding setup. It adds IPv4 NAT for up to 16 configured receivers, an outbound filter, and a guard for paused devices in one PF anchor. The least-privilege control socket accepts validated changes only from the user who owns the active lease. Pausing a device reloads the anchor and clears states originating from that registered IPv4. It never replaces the system PF ruleset.
4. A root-only journal tracks owned forwarding, anchor and PF reference. A pipe to an unprivileged lease process closes when the GUI stops or exits. The helper also checks the route and tunnel periodically and restores forwarding before removing its rules and releasing its PF reference. The **Restore network settings** action retries journaled cleanup after a crash. A crash during PF reference acquisition can leave an orphaned reference before the receipt is written.
5. The public exit check samples IPv4 from the desktop and compares the address typed in from the device. It does not measure forwarded packets, device DNS or multiplayer. IPv6 can follow the router directly. PF rule ordering, states, vendor filters and alternate device routes limit the protection possible in this topology.

The helper relies on the default macOS PF anchor hooks and the Darwin PF tool. Each supported system release needs real-world qualification. [Apple Internet Sharing documentation](https://support.apple.com/guide/mac-help/share-internet-connection-mac-network-users-mchlp1540/mac), [Apple network tools source](https://github.com/apple-oss-distributions/network_cmds)

## Windows path

Read-only PowerShell uses the winning IPv4 route and adapter properties. Settings can open Windows Mobile hotspot, which uses a separate receiving network. Microsoft’s ICS API selects a public and a private connection and may disable other public sharing. WinNAT is documented with an internal Hyper-V switch. Neither is assumed to implement the same-LAN macOS workflow. Windows same-Wi-Fi sharing needs its own forwarding/filtering backend and an equivalent rollback and leak test suite. [ICS API](https://learn.microsoft.com/en-us/windows/win32/api/netcon/nf-netcon-inetsharingconfiguration-enablesharing), [WinNAT](https://learn.microsoft.com/en-us/virtualization/hyper-v-on-windows/user-guide/setup-nat-network), [Mobile hotspot](https://support.microsoft.com/en-gb/windows/experience/connectivity-networking/use-your-windows-device-as-a-mobile-hotspot)

## Build and package

- Install Node.js 22.12 or later. Run `npm ci` and `python3 -m pip install Pillow`.
- On macOS, install the Xcode command line tools. Run `npm run package:mac`. The output is `release/Polwave-<version>-macOS-Universal.dmg` and a SHA-256 file. Run `node tools/smoke-mac.cjs` to check the packaged UI and native network IPC. The DMG contains the app, an Applications shortcut, and bilingual instructions. The app bundles the network helper installer.
- On Windows, run `python tools/draw-assets.py` and `npm run package:win`. The output is `release/Polwave-<version>-Windows-x64-Setup.exe`. NSIS offers an English/Farsi selector and a location picker. It creates uninstall and Start Menu entries. Some standard NSIS labels in Farsi mode fall back to English.
- Packaging uses pinned Electron and build dependencies in `package-lock.json`. Font license notices ship next to the fonts. An npm dependency inventory can be generated with `npm sbom --sbom-format cyclonedx`.
- Release CI generates development artifacts. Before external distribution, provision Apple Developer ID Application and Installer identities, sign the helper pkg and the app using the hardened runtime with suitable Electron entitlements, submit the DMG with `notarytool` and staple the ticket. Sign and timestamp the Windows executables with Authenticode. Verify checksums against a release manifest obtained through a trusted channel.

## Localization

The strings in `src/ui/i18n.js` pair English and Persian. Set document language and direction for a locale and retain LTR isolates for technical values. Fonts and strings load from bundled files. Extend the locale selector and the translation test together when adding a third language.
