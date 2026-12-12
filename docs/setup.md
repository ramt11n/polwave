# Install and set up Polwave

[فارسی](setup.fa.md) · [Latest GitHub release](https://github.com/ramt11n/polwave/releases/latest)

## macOS 13 and later

The public 0.3.0 Mac preview uses a development signature. Gatekeeper can block the download with “Apple could not verify Polwave.” A Mac package signed with Developer ID and notarized by Apple is required for a normal GitHub install. Developers can build a local copy from source. [Apple’s app-opening guidance](https://support.apple.com/en-us/102445) · [Local build steps](architecture.md#build-and-package)

1. Download the [Universal DMG](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-macOS-Universal.dmg). Open it and drag Polwave to **Applications**.
2. In Polwave, open **Settings → Network helper → Install helper** and follow macOS Installer. Return to Polwave and refresh.
3. Connect an existing VPN with an IPv4 tunnel. Put the receiving devices and Mac on the same Wi-Fi. Use a regular Wi-Fi network that lets devices communicate with each other.
4. Choose **Set up a device** or **Add device**. Enter the IPv4 already assigned to the device. Write down its existing IP and DNS settings. If your router supports reservations, reserving the address keeps it stable.
5. Choose **Start sharing** and follow the macOS administrator prompt. Open **Setup values** for each device and apply its IPv4, mask, gateway, and DNS.
6. In **Verify**, check the Mac’s public IPv4. Open `ipinfo.io` on your device, enter the device’s reported IPv4, and compare. On devices without a browser, use their built-in connection test. For a console, also run its multiplayer test.
7. Choose **Stop sharing** before restoring the device’s original IP and DNS settings. If both were Automatic, select Automatic again.

| Device | Where to enter the settings |
| --- | --- |
| Xbox | Settings → General → Network settings → Advanced settings. Choose Manual under IP settings and DNS settings. |
| PlayStation 5 | Settings → Network → Settings → Set Up Internet Connection. Highlight your network, press Options, and open Advanced Settings. |
| TV and other devices | Open the current Wi-Fi network’s settings and choose manual IPv4 and DNS. Labels vary by model. |

The device list supports pause, edit, and remove while sharing. Pausing a device interrupts its forwarded IPv4 traffic. To give it its normal connection back, restore its original gateway and DNS settings.

For a TV, use **Test device on Wi-Fi** in **Setup values** to see whether it can reach the Mac. If the browser shows a certificate warning, check the TV’s automatic date and time and run the laptop’s DNS and HTTPS checks. [Full connection checklist](connection-checks.md)

## Windows 10 and 11 x64

Download the [Windows installer](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-Windows-x64-Setup.exe), run it, and choose a language and installation location. Polwave opens to your connection snapshot. Use **Diagnostics** for route, public IPv4, and speed checks. **Settings → Open Mobile hotspot** opens Windows’ hotspot controls for a separate Wi‑Fi network. If Windows offers your VPN as a source, verify the connected device’s exit address. Polwave’s same-Wi-Fi gateway is available on macOS.

## Updates and current build trust

Polwave checks GitHub by default. After updating from 0.2.x to 0.3.x on macOS, install the new network helper inside the app once. When an authenticated update is available, the app downloads it, waits for sharing to stop, and updates and reopens the existing installation. Files and preferences remain in place. **Settings → App updates** shows the installed version and controls automatic updates.

The Windows preview installer has no Authenticode signature and may trigger an operating-system trust prompt. The release SHA-256 file can verify that the downloaded file matches the release. [Release checksums](https://github.com/ramt11n/polwave/releases/latest/download/SHA256SUMS.txt) · [Update trust and release documentation](releases.md)

## Troubleshooting

| What you see | What to check |
| --- | --- |
| IPv4 forwarding is already on | Stop the existing Internet Sharing or earlier manual gateway using that setup’s own cleanup steps. |
| No tunnel, or DNS routes outside it | Reconnect the VPN in full-tunnel mode and refresh. Use DNS addresses that route into that tunnel. |
| The receiving device is offline | Check its IPv4, subnet mask, Mac gateway, and Wi-Fi network. Guest networks may block local device traffic. |
| The public IPv4 addresses differ | Check the device’s gateway and IP version. Some devices use the router directly over IPv6. Some VPNs reject forwarded packets. |
| NAT or voice chat fails | Run the console’s own multiplayer test. A working public IPv4 check leaves inbound reachability untested. |
| Recovery needed | Use **Settings → Restore network settings**, then restore the receiver’s original settings separately. |

[Compatibility and real-device acceptance checks](verification.md)
