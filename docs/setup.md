# Install and set up Polwave

[فارسی](setup.fa.md) · [GitHub releases](https://github.com/ramt11n/polwave/releases)

## macOS 13 and later

### Install the Mac preview

1. Open **Apple menu → About This Mac**. Download the [Apple Silicon DMG](https://github.com/ramt11n/polwave/releases/download/v0.3.3/Polwave-0.3.3-macOS-AppleSilicon-Preview.dmg) for an Apple M-series chip, or the [Intel DMG](https://github.com/ramt11n/polwave/releases/download/v0.3.3/Polwave-0.3.3-macOS-Intel-Preview.dmg) for an Intel processor.
2. Open the DMG, drag Polwave to **Applications**, and open the copy in **Applications**. If you have an older copy, quit it first and choose **Replace** when Finder asks.
3. This preview is unnotarized. If macOS says it can’t verify Polwave, and you trust the official download, dismiss the warning. Go to **System Settings → Privacy & Security**, choose **Open Anyway**, and follow the confirmation prompt. If the helper installer shows the same warning, repeat the approval for that installer. A managed Mac may require an administrator’s help. If macOS reports damage or malware, stop the installation. [Apple’s first-open guidance](https://support.apple.com/en-us/102445) · [Preview checksums](https://github.com/ramt11n/polwave/releases/download/v0.3.3/SHA256SUMS-macOS-Preview.txt)

### Install from source

1. Install Node.js 22.12 or later and Apple Command Line Tools. To install Apple’s free tools, run `xcode-select --install` in Terminal and follow the system prompt. [Node.js downloads](https://nodejs.org/en/download) · [Apple Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools/)
2. Quit Polwave if it’s already running. In Terminal, run the following from a folder where you can create a checkout.

   ```sh
   git clone --depth 1 --branch v0.3.3 https://github.com/ramt11n/polwave.git
   cd polwave
   bash tools/install-mac.sh
   ```

   You can also download and unpack the [0.3.3 source ZIP](https://github.com/ramt11n/polwave/archive/refs/tags/v0.3.3.zip), open Terminal in the extracted folder, and run `bash tools/install-mac.sh` there. The build downloads Electron and can take several minutes. It installs to `~/Applications` for a new installation or reuses the existing writable standard Applications location. It keeps settings outside the app.

### Start sharing

1. Open Polwave and choose **Settings → Network helper → Install helper**. Follow macOS Installer, then return to Polwave and refresh. An administrator approves the network helper.
2. Connect an existing VPN with an IPv4 tunnel. Put the receiving devices and Mac on the same Wi-Fi. Use a regular Wi-Fi network that lets devices communicate with each other.
3. Choose **Set up a device** or **Add device**. Enter the IPv4 already assigned to the device. Write down its existing IP and DNS settings. If your router supports reservations, reserving the address keeps it stable.
4. Choose **Start sharing** and follow the macOS administrator prompt. Open **Setup values** for each device and apply its IPv4, mask, gateway, and DNS.
5. In **Verify**, check the Mac’s public IPv4. Open `ipinfo.io` on your device, enter the device’s reported IPv4, and compare. On devices without a browser, use their built-in connection test. For a console, also run its multiplayer test.
6. Choose **Stop sharing** before restoring the device’s original IP and DNS settings. If both were Automatic, select Automatic again.

| Device | Where to enter the settings |
| --- | --- |
| Xbox | Settings → General → Network settings → Advanced settings. Choose Manual under IP settings and DNS settings. |
| PlayStation 5 | Settings → Network → Settings → Set Up Internet Connection. Highlight your network, press Options, and open Advanced Settings. |
| TV and other devices | Open the current Wi-Fi network’s settings and choose manual IPv4 and DNS. Labels vary by model. |

The device list supports pause, edit, and remove while sharing. Pausing a device interrupts its forwarded IPv4 traffic. To give it its normal connection back, restore its original gateway and DNS settings.

For a TV, use **Test device on Wi-Fi** in **Setup values** to see whether it can reach the Mac. If the browser shows a certificate warning, check the TV’s automatic date and time and run the laptop’s DNS and HTTPS checks. [Full connection checklist](connection-checks.md)

## Windows 10 and 11 x64

Download the [Windows installer](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-Windows-x64-Setup.exe), run it, and choose a language and installation location. Polwave opens to your connection snapshot. Use **Diagnostics** for route, public IPv4, and speed checks. **Settings → Open Mobile hotspot** opens Windows’ hotspot controls for a separate Wi‑Fi network. If Windows offers your VPN as a source, verify the connected device’s exit address. Polwave’s same-Wi-Fi gateway is available on macOS.

The [Windows Gaming preview](https://github.com/ramt11n/polwave/releases/download/v0.3.3/Polwave-0.3.3-Windows-x64-Setup.exe) also includes game profiles and troubleshooting guides.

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
