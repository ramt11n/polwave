const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
async function font(name) {
  const data = await fs.readFile(path.join(root, 'src/ui/assets', name + '.woff2'));
  return 'data:font/woff2;base64,' + data.toString('base64');
}

async function renderBanner(browser, language, work) {
  const fa = language === 'fa';
  const page = await browser.newPage({ viewport: { width: 1080, height: 330 } });
  const direction = fa ? 'rtl' : 'ltr';
  const [manrope, vazir] = await Promise.all(['manrope', 'vazirmatn'].map(font));
  const names = fa ? ['وی‌پی‌ان', 'ویندوز / مک', 'دستگاه‌ها'] : ['VPN', 'Windows PC / Mac', 'Your devices'];
  await page.setContent(`<!doctype html><html lang="${language}" dir="${direction}"><meta charset="utf-8"><style>
    @font-face { font-family: M; src: url(${manrope}); font-weight:200 800; }
    @font-face { font-family: V; src: url(${vazir}); font-weight:100 900; }
    * {box-sizing:border-box} body{margin:0;color:#f5f0ff;background:#0e1020;font-family:M,V,sans-serif}
    html[lang=fa] body{font-family:V,M,sans-serif}
    main{height:330px;padding:31px 43px;display:grid;grid-template-columns:1fr 1.12fr;gap:46px;align-items:center;
      border:1px solid #554674;overflow:hidden;border-radius:26px;
      background:radial-gradient(ellipse at 76% 10%,#2f2450 0%,transparent 62%),linear-gradient(148deg,#15182c,#111220);}
    [dir=rtl] main{background:radial-gradient(ellipse at 24% 10%,#2f2450 0%,transparent 62%),linear-gradient(148deg,#15182c,#111220)}
    .logo{color:#d8cdfc;display:inline-flex;align-items:center;gap:9px;font:800 21px M,sans-serif;letter-spacing:-.025em}
    .glyph{display:inline-grid;place-items:center;height:32px;width:32px;border-radius:9px;color:#271a44;background:#b9a2ff;font-size:22px}
    h1{font-size:52px;line-height:1.04;letter-spacing:-.055em;margin:19px 0 11px;font-weight:800;}
    [lang=fa] h1{font-size:48px;line-height:1.24;letter-spacing:0;}
    h1 span{display:block;color:#bfa8ff} p{margin:0;color:#bbb3d3;font-size:16px;font-weight:650;}
    .graph{height:239px;position:relative;background:#141629;border:1px solid #4d4266;border-radius:22px;overflow:hidden;isolation:isolate;}
    .graph::before{content:'';position:absolute;inset:0;background:radial-gradient(circle,#7767a2 1px,transparent 1px);background-size:13px 13px;opacity:.34}
    .caption{position:absolute;z-index:2;inset-block-start:18px;inset-inline-start:20px;color:#e4d8ff;font-weight:750;font-size:14px}
    .nodes{display:grid;grid-template-columns:repeat(3,1fr);position:absolute;inset-inline:11px;top:82px;align-items:center;text-align:center;}
    .node{display:grid;justify-items:center;gap:13px;font-size:14px;font-weight:800}
    .node i{height:56px;width:56px;display:grid;place-items:center;border:1px solid #947bbf;color:#e4d6ff;background:#292143;
      border-radius:16px;box-shadow:0 0 0 5px #241d39;font-style:normal;font-size:26px;}
    .node:nth-child(3) i{color:#b4f0e2;background:#203d40;border-color:#587f7d;box-shadow:0 0 0 5px #203135}
    .foot{position:absolute;inset-inline:20px;bottom:15px;border-top:1px solid #423953;padding-top:8px;
      display:flex;align-items:center;justify-content:space-between;color:#c6b8eb;font-size:11px;font-weight:700}
    .foot strong{color:#a1e4d2}
    canvas{position:absolute;inset:0;width:100%;height:100%;}
    </style>
    <main>
      <section><div class="logo"><span class="glyph">∿</span><span>Polwave</span></div>
        <h1>${fa ? 'وی‌پی‌ان کامپیوتر<span>روی دستگاه‌هایت</span>' : 'VPN sharing<span>for your devices</span>'}</h1>
        <p>${fa ? 'تلویزیون هوشمند، پلی‌استیشن، ایکس‌باکس و بیشتر' : 'Smart TVs, PlayStation, Xbox, and more'}</p>
      </section>
      <section class="graph" aria-hidden="true">
        <div class="caption">${fa ? 'مسیر اتصال' : 'Connection path'}</div><canvas width="560" height="280"></canvas>
        <div class="nodes">${names.map((name, i) => `<div class="node"><i>${['◇', '▣', '⊕'][i]}</i>${name}</div>`).join('')}</div>
        <div class="foot"><span>${fa ? 'نسخهٔ فعلی' : 'Current release'}</span>
          <strong>${fa ? 'اشتراک در مک · عیب‌یابی در ویندوز' : 'macOS sharing · Windows diagnostics'}</strong></div>
      </section>
    </main>
  `);
  await page.evaluate(() => document.fonts.ready);
  const frames = path.join(work, language);
  await fs.mkdir(frames);
  for (let frame = 0; frame < 32; frame++) {
    await page.evaluate(({ frame, fa }) => {
      const canvas = document.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const points = [96, 280, 464];
      for (let j = 0; j < points.length - 1; j++) {
        const a = points[j], b = points[j + 1], y = 130;
        ctx.strokeStyle = '#795ca8';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke();
        const p = ((frame / 32 + j * 0.45) % 1);
        const x = a + (b - a) * (fa ? 1 - p : p);
        ctx.setLineDash([]);
        for (let n = 0; n < 3; n++) {
          ctx.fillStyle = ['#d6c1ff', '#b69bff80', '#a88af944'][n];
          ctx.shadowColor = '#b291ff'; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.arc(x + (fa ? 1 : -1) * n * 11, y, 4 - n, 0, Math.PI * 2); ctx.fill();
        }
        ctx.shadowBlur = 0;
      }
    }, { frame, fa });
    await page.screenshot({ path: path.join(frames, String(frame).padStart(2, '0') + '.png') });
  }
  await page.close();
  execFileSync('python3', ['-c', `
from pathlib import Path
from PIL import Image
import sys
frames = [Image.open(p).convert("RGB") for p in sorted(Path(sys.argv[1]).glob("*.png"))]
target = Path(sys.argv[2])
frames[12].save(target.with_suffix(".webp"), quality=90)
palette = frames[12].quantize(colors=192, method=Image.Quantize.MEDIANCUT)
colors = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
colors[0].save(target.with_suffix(".gif"), save_all=True, append_images=colors[1:], optimize=True, duration=92, loop=0)
  `, frames, path.join(root, 'docs/branding', 'cover-' + language)]);
}

(async () => {
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'polwave-banner-'));
  const browser = await chromium.launch();
  try {
    await renderBanner(browser, 'en', work);
    await renderBanner(browser, 'fa', work);
  } finally {
    await browser.close();
    await fs.rm(work, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
