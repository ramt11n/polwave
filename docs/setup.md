# Install and set up Polwave

[فارسی](setup.fa.md) · [GitHub releases](https://github.com/ramt11n/polwave/releases)

## macOS 13 and later

### Install the Mac app

1. Open **Apple menu → About This Mac**. Download the [Apple Silicon DMG](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-macOS-AppleSilicon.dmg) for an Apple M-series chip, or the [Intel DMG](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-macOS-Intel.dmg) for an Intel processor.
2. Open the DMG, drag Polwave to **Applications**, and open the copy in **Applications**. If you have an older copy, quit it first and choose **Replace** when Finder asks.
3. This Mac build is unnotarized. If macOS says it can’t verify Polwave, and you trust the official download, dismiss the warning. Go to **System Settings → Privacy & Security**, choose **Open Anyway**, and follow the confirmation prompt. If the helper installer shows the same warning, repeat the approval for that installer. A managed Mac may require an administrator’s help. If macOS reports damage or malware, stop the installation. [Apple’s first-open guidance](https://support.apple.com/en-us/102445) · [Release checksums](https://github.com/ramt11n/polwave/releases/latest/download/SHA256SUMS.txt)

### Install from source

1. Install Node.js 22.12 or later and Apple Command Line Tools. To install Apple’s free tools, run `xcode-select --install` in Terminal and follow the system prompt. [Node.js downloads](https://nodejs.org/en/download) · [Apple Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools/)
2. Quit Polwave if it’s already running. In Terminal, run the following from a folder where you can create a checkout.

   ```sh
   git clone --depth 1 --branch v0.3.6 https://github.com/ramt11n/polwave.git
   cd polwave
   bash tools/install-mac.sh
   ```

   You can also download and unpack the [0.3.6 source ZIP](https://github.com/ramt11n/polwave/archive/refs/tags/v0.3.6.zip), open Terminal in the extracted folder, and run `bash tools/install-mac.sh` there. The build downloads Electron and can take several minutes. It installs to `~/Applications` for a new installation or reuses the existing writable standard Applications location. It keeps settings outside the app.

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

## Use DNS only on a device

1. On Mac or Windows, open **Connection → Set up device DNS**. Pick a preset or enter your own primary and optional secondary IPv4 DNS. Use two addresses if the console requires both.
2. Connect the console directly to the router. If it previously used your Mac as its gateway, restore its previous IP settings. For most home networks, leave the console’s IP on **Automatic (DHCP)**.
3. Set only DNS to **Manual** on the console and enter the values from Polwave. On Xbox, open **Settings → General → Network settings → Advanced settings → DNS settings**. On PS5, highlight your network in **Settings → Network → Settings → Set Up Internet Connection**, press **Options**, and open **Advanced Settings**.
4. Run the console’s network test and then try the specific game. Restore the original DNS or choose **Automatic** on the console to undo.

The Mac can stay on its VPN. DNS-only devices use the router, and devices set to **VPN sharing** can keep using the Mac gateway. Polwave saves the DNS values and setup steps locally. The console sends its own DNS queries and keeps the settings when Polwave closes. The route and match latency still depend on the console’s internet connection and the game.

The Iranian presets are Electro, Radar Game, 403 Online, Shecan, Begzar, Shatel and XoDNS. Radar Game and 403 Online use private IPv4 addresses that depend on the ISP’s route. Shatel is for its own subscribers. XoDNS can require registration of the console connection’s public IP. [Zoomg DNS guide](https://www.zoomg.ir/learning/364787-best-dns-gaming-download/) · [Zoomit DNS guide](https://www.zoomit.ir/howto/423352-best-dns-gaming/) · [XoDNS](https://xodns.net/)

## Forward DNS through the Mac

1. Update Polwave and use **Settings → Network helper → Upgrade helper for DNS forwarding**. Approve the helper installer from macOS while sharing is off.
2. Keep the console using the Mac as its gateway. Under **Connection → Your devices**, choose **Forward DNS through this Mac** for the console. Pick a DNS preset or enter one or two custom upstream IPv4 addresses, then save.
3. Start VPN sharing if it is off. Open the console’s network test or game and check **Forwarded DNS replies** in Polwave. After an upstream change, allow the console’s cached lookups to expire or relaunch the game.

The helper redirects regular IPv4 UDP and TCP requests on port 53 from the selected device to a local relay. The relay sends the queries over the Mac’s Wi-Fi interface. Other forwarded IPv4 traffic continues through the VPN. The console keeps its existing gateway and DNS settings when its DNS packets already pass through the Mac. A console that uses the router directly needs its traffic pointed to the Mac before Polwave can forward its queries. IPv6 DNS and encrypted DNS follow their configured paths.

## Windows 10 and 11 x64

Download the [Windows installer](https://github.com/ramt11n/polwave/releases/latest/download/Polwave-Windows-x64-Setup.exe), run it, and choose a language and installation location. Polwave opens to your connection snapshot. Use **Diagnostics** for route, public IPv4, and speed checks. **Settings → Open Mobile hotspot** opens Windows’ hotspot controls for a separate Wi‑Fi network. If Windows offers your VPN as a source, verify the connected device’s exit address. Polwave’s same-Wi-Fi gateway is available on macOS.

Use **Gaming** for game profiles and troubleshooting guides.

## Updates and current build trust

Polwave checks GitHub for stable releases by default. When an authenticated update is available, the app downloads it, waits for sharing to stop, and updates and reopens the existing installation. Files and preferences remain in place. You can also enable **Settings → App updates → Include preview releases**. After updating from 0.2.x to 0.3.x on macOS, install the new network helper inside the app once.

The Windows installer may trigger a trust prompt because it has no Authenticode signature. The release SHA-256 file can verify that the downloaded file matches the release. [Release checksums](https://github.com/ramt11n/polwave/releases/latest/download/SHA256SUMS.txt) · [Update trust and release documentation](releases.md)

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
