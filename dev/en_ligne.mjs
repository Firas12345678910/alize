// Joue sur le site publie, recharge la page et verifie que la partie est gardee : node dev/en_ligne.mjs msedge|chrome
import { chromium } from 'playwright-core';
const nav = process.argv[2] || 'msedge', url = process.argv[3] || 'https://firas12345678910.github.io/alize/', log = (...a) => console.log(nav, ...a);
const br = await chromium.launch({ channel: nav, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), page = await br.newPage({ viewport: { width: 1280, height: 720 } }); let errs = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { errs++; log(m.text().slice(0, 300)); } }); page.on('pageerror', (e) => { errs++; log(e.stack.slice(0, 400)); });
const joue = () => page.waitForFunction(() => document.getElementById('ui').dataset.mode === 'play', null, { timeout: 20000 });
const t = Date.now(); await page.goto(url); await page.waitForSelector('.btn'); log('charge en', Date.now() - t, 'ms');
await page.fill('.seed input', '4242'); await page.click('.btn'); await joue(); await page.waitForTimeout(1500);
await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW'); await page.waitForTimeout(16000); await page.screenshot({ path: `dev/out/ligne-${nav}.png` });
await page.reload(); await page.waitForSelector('[data-go]'); log('accueil :', (await page.locator('[data-go]').first().innerText()).replace(/\s+/g, ' ')); await page.locator('[data-go]').first().click(); await joue(); log('partie reprise'); await page.waitForTimeout(1000); await page.screenshot({ path: `dev/out/ligne-${nav}-2.png` });
log('erreurs :', errs); await br.close();
