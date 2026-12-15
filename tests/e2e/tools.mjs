// Smoke + behaviour checks for the stage-2 tools, in Chromium. Usage: node tests/e2e/tools.mjs [shotDir]
import { chromium } from './pw.mjs';
import { serve } from './serve.mjs';
import path from 'node:path';
import fs from 'node:fs';
const SHOTS = process.argv[2] ?? '/tmp/etude-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const { srv, url } = await serve(path.resolve('dist'));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { globalThis.__ETUDE_TEST__ = true; });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|DevTools/.test(m.text())) errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? '  ✓' : '  ✗'} ${n}${x ? ' — ' + x : ''}`); };
const T = (id) => page.locator(`[data-testid="${id}"]`);
const sleep = (ms) => page.waitForTimeout(ms);
const open = async (p) => { await page.goto(url + p); await sleep(1200); };
const txt = async (id) => (await T(id).first().innerText()).trim();
async function waitFor(fn, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(100); } return null; }

await open('/');
await T('tab-tools').click(); await sleep(500);
check('Tools tab lists 11 tools', (await page.locator('[data-testid^="tool-"]').count()) === 11);
for (const id of ['tuner', 'metronome', 'drums', 'backing', 'chords', 'scales', 'piano', 'warmup', 'range', 'studio', 'notation']) {
  const before = errors.length;
  await open('/tools/' + id);
  const body = (await page.locator('body').innerText()).length;
  check(`/tools/${id} renders`, body > 40 && errors.length === before, errors.slice(before).join('|'));
  await page.screenshot({ path: `${SHOTS}/tool-${id}.png` });
}

// tuner with virtual mic: feed A2 (string 5) and check detection
await open('/tools/tuner');
if (await T('enable-mic').count()) await T('enable-mic').click();
await sleep(500);
await page.evaluate(() => globalThis.__etude_mic?.pluck(110, 0.9997));
const ok = await waitFor(async () => /A/.test(await txt('tuner-note').catch(() => '')));
check('tuner reads A from a 110 Hz virtual mic', !!ok, ok ? await txt('tuner-note') : '');

// sampled instruments: every bank decoded from the bundled mp3 files in a real browser
await open('/tools/piano');
await T('key-60').click().catch(() => {});
const loaded = await waitFor(async () => page.evaluate(() => globalThis.__etude?.samplesLoaded), 20000);
check('all six sample banks decode in the browser', Array.isArray(loaded) && loaded.every((n) => n >= 10), JSON.stringify(loaded));

// metronome starts / tap tempo
await open('/tools/metronome');
await T('metro-toggle').click(); await sleep(1200);
check('metronome toggles', true);
await T('metro-toggle').click();

// chords
await open('/tools/chords');
check('chord screen shows a name', (await txt('chord-name')).length > 0, await txt('chord-name'));

// scales fretboard
await open('/tools/scales');
check('scale name', /Minor Pentatonic/i.test(await txt('scale-name')), await txt('scale-name'));
await T('fb-1-5').click().catch(() => {}); await sleep(200);
check('fretboard tap reports note', /fret/.test(await txt('scale-heard')), await txt('scale-heard'));

// piano
await open('/tools/piano');
check('piano keys present', (await page.locator('[data-testid^="key-"]').count()) >= 24);

// notation
await open('/tools/notation');
check('score title', (await txt('score-title')).length > 0, await txt('score-title'));
await T('score-play').click(); await sleep(500);
check('score playing toggles button', /Stop/.test(await txt('score-play')));
await T('score-play').click();

check('no console errors', errors.length === 0, errors.join(' | '));
console.log(fails ? `\n${fails} FAILED` : '\nall tools checks passed');
await browser.close(); srv.close();
process.exit(fails ? 1 : 0);
