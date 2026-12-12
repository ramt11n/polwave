# Iran connectivity research · پژوهش اینترنت ایران

Checked December 12, 2026 · بررسی در ۱۲ دسامبر ۲۰۲۶

## English

The April 30 study of the January and late-February/March 2026 shutdowns found that visibility varied widely between networks and measured signals. Cloudflare’s May 27 report observed partial restoration and substantial concentration of the new HTTP traffic in Tehran. These findings are dated observations. A country-level signal does not establish the health of an individual fixed or mobile line. [Measurement study](https://arxiv.org/abs/2605.00187), [Cloudflare Radar, May 2026](https://blog.cloudflare.com/iran-internet-partially-restored-may-2026/), [IODA Iran](https://ioda.inetintel.cc.gatech.edu/country/IR)

The latest dashboards reviewed for this release are [Cloudflare Radar Iran](https://radar.cloudflare.com/ir), [OONI Explorer Iran](https://explorer.ooni.org/country/IR), and [IRBlock](https://irblock.org/). OONI inside-country tests depend on volunteer networks. IRBlock runs external scans and distinguishes DNS injection, HTTP blocks, TLS SNI-triggered resets, and a particular port-53 UDP behavior. Its October 2026 analysis describes the limits of extrapolating from external scans to users. Its port-53 result does not predict game UDP behavior. [OONI data interpretation](https://ooni.org/support/interpreting-ooni-data/), [IRBlock October 2026 methodology update](https://irblock.org/blog-2026-10-two-years)

The app keeps setup, guide, and local route inspection usable offline. If the computer has no usable upstream, the app cannot provide one. If local sites work and an international destination fails, compare at least one other destination from the same route. A resolver error, TLS timeout, destination access policy, service outage, VPN failure, and general international connectivity failure need separate evidence. A carrier-grade NAT or restrictive VPN may affect peer-to-peer multiplayer even with working browsing. The app avoids guessing ISP, sanctions, filtering, or multiplayer status from an endpoint failure.

| Service or provider class | Current evidence and release treatment |
| --- | --- |
| Shecan | Published as a DNS service. DNS alone does not create a system route for Polwave to share. Nationwide reachability, catalog support, and paid/free service behavior were not measured. [Shecan](https://shecan.ir/) |
| Electro | The operator publishes DNS settings. DNS compatibility, UDP performance, and game access are unverified on this build. [Electro operator channel](https://t.me/s/Elteam_IR?before=1462) |
| Radar Game, 403 | No provider preset is included. Reports of private resolver addresses require live verification from the relevant ISP. Polwave checks whether a configured resolver routes through the selected tunnel. |
| Elite Ping and other gaming clients | No reproducible, current adapter or forwarding test was available. A visible adapter can be examined independently of the application's marketing category. |
| MCI, Irancell, Rightel, TCI, Shatel, Asiatech, Mobinnet, Pars Online | No test accounts on these networks were available. Compare results with ISP and measurement date recorded. Avoid extrapolating across fixed and mobile access or using a national signal as an ISP status result. |

## فارسی

پژوهش ۳۰ آوریل دربارهٔ قطعی‌های ژانویه و اواخر فوریه و مارس ۲۰۲۶ نشان می‌دهد که وضعیت شبکه‌ها بسته به منبع و نوع سنجش متفاوت بوده است. گزارش کلادفلر در ۲۷ مه بازگشت بخشی از ارتباط و تمرکز بخش زیادی از ترافیک تازه در تهران را ثبت کرد. این داده‌ها وضعیت یک خط ثابت یا همراه مشخص را نشان نمی‌دهند. [پژوهش قطعی](https://arxiv.org/abs/2605.00187)، [گزارش کلادفلر](https://blog.cloudflare.com/iran-internet-partially-restored-may-2026/)، [داده‌های IODA](https://ioda.inetintel.cc.gatech.edu/country/IR)

آخرین منابع بررسی‌شده [Cloudflare Radar](https://radar.cloudflare.com/ir)، [OONI](https://explorer.ooni.org/country/IR) و [IRBlock](https://irblock.org/) هستند. داده‌های OONI به محل اجرای داوطلبانهٔ آزمایش‌ها وابسته‌اند. IRBlock از خارج کشور روش‌هایی مثل دستکاری DNS، مسدودسازی HTTP، قطع TLS بر اساس SNI و رفتار مشخص UDP روی درگاه ۵۳ را اندازه می‌گیرد. نتیجهٔ مربوط به درگاه ۵۳ وضعیت UDP بازی را تعیین نمی‌کند. [راهنمای تفسیر دادهٔ OONI](https://ooni.org/support/interpreting-ooni-data/)، [روش سنجش IRBlock](https://irblock.org/blog-2026-10-two-years)

راه‌اندازی، راهنما و بررسی مسیر محلی آفلاین‌اند. بدون مسیر بالادستی قابل استفاده، برنامه اینترنت برقرار نمی‌کند. برای پیدا کردن علت خطا، دسترسی به مقصد داخلی و بین‌المللی را جداگانه بررسی کنید. خطای DNS، فیلترینگ، محدودیت مقصد، مشکل وی‌پی‌ان، قطعی سرویس و NAT محدود شواهد جدا می‌خواهند.

شکن و الکترو به‌عنوان سرویس DNS شناخته می‌شوند. برای رادار گیم، ۴۰۳ و Elite Ping سازگاری و دسترسی در این نسخه تأیید نشده است. آزمایش روی شبکه‌های همراه اول، ایرانسل، رایتل، مخابرات، شاتل، آسیاتک، مبین‌نت و پارس‌آنلاین انجام نشده است. عملکرد DNS یا VPN یک شبکه را به شبکهٔ دیگر تعمیم ندهید. [شکن](https://shecan.ir/)، [کانال الکترو](https://t.me/s/Elteam_IR?before=1462)
