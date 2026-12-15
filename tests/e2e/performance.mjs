import { chromium } from '@playwright/test';

const urls = process.argv.slice(2);
if (urls.length !== 2) throw new Error('Pass baseline and candidate base URLs.');
const browser = await chromium.launch();
const runs = 5;
const results = [];
try {
  for (const [variant, url] of urls.entries()) {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      for (let run = 1; run <= runs; run++) {
        const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750,
        });
        await page.addInitScript(() => {
          if (document.documentElement) document.documentElement.classList.add('reduce-motion');
          localStorage.setItem('poker_device_100k_granted', 'true');
          localStorage.setItem('poker_account_coins', '100000');
          localStorage.setItem('poker_welcome_100k_seen', 'true');
          window.sample = { lcp: 0, cls: 0, inputObserved: [] };
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) window.sample.lcp = entry.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.sample.cls += entry.value;
          }).observe({ type: 'layout-shift', buffered: true });
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (entry.interactionId) window.sample.inputObserved.push(entry.duration);
          }).observe({ type: 'event', durationThreshold: 16, buffered: true });
        });
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2700);
        const create = page.getByRole('button', { name: /^create table$/i }).first();
        await create.click();
        await page.waitForTimeout(400);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const sample = await page.evaluate(() => window.sample);
        results.push({variant: variant === 0 ? 'baseline' : 'candidate', width: viewport.width, run, ...sample});
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
process.stdout.write(JSON.stringify(results, null, 2) + '\n');
