// Makes the share image from the real landing painting. node scripts/og.mjs [base]
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(process.argv[2] ?? 'http://127.0.0.1:3000');
await p.addStyleTag({ content: '.start,.landing-foot{display:none!important}.landing .tag{max-width:20rem!important}' });
await p.mouse.move(300, 300);
for (const [x, y] of [[420, 420], [560, 480], [760, 430], [880, 330], [840, 200], [700, 330], [820, 470], [640, 520]]) { await p.mouse.move(x, y, { steps: 14 }); await p.waitForTimeout(170); }
await p.waitForTimeout(500);
await p.screenshot({ path: 'apps/web/src/app/opengraph-image.jpg', type: 'jpeg', quality: 86 });
await b.close();
