// End-to-end checks against the exported web build, driving the real UI in Chromium.
// Usage: npx expo export --platform web && node tests/e2e/run.mjs [screenshotDir]
import { chromium } from './pw.mjs';
import { serve } from './serve.mjs';
import path from 'node:path';
import fs from 'node:fs';

const SHOTS = process.argv[2] ?? '/tmp/etude-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const { srv, url } = await serve(path.resolve('dist'));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { globalThis.__ETUDE_TEST__ = true; });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Download the React DevTools/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? '  — ' + extra : ''}`); };
const T = (id) => page.locator(`[data-testid="${id}"]`);
const sleep = (ms) => page.waitForTimeout(ms);
const text = async (id) => (await T(id).first().innerText()).trim();
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png` });
const etude = (k) => page.evaluate((key) => globalThis.__etude?.[key], k);
const open = async (p) => { await page.goto(url + p); await sleep(900); };

async function waitFor(fn, ms = 30000, step = 80) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(step); }
  return null;
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------- 0. boot
console.log('\nBoot');
await page.goto(url);
await page.evaluate(() => localStorage.clear());
await page.reload();
await T('date').waitFor({ timeout: 20000 });
check('app boots to Today', true);
check('shows 6 placements to take', (await page.locator('[data-testid^="placement-"]').count()) === 6);
await shot('01-today-fresh');

// ---------------------------------------------------------------- helpers for runners
async function answerQuizzes({ correct = true, until = 'result' } = {}) {
  for (let guard = 0; guard < 60; guard++) {
    const q = await waitFor(async () => (await T('prompt').count()) ? etude('quiz') : null, 8000);
    if (!q) return;
    const before = await text('prompt');
    if (q.kind === 'choice') {
      const idx = correct ? q.answer : (q.answer + 1) % q.options.length;
      await T(`opt-${idx}`).click();
    } else {
      const seq = correct ? q.answer : q.answer.map((a) => (a + 1) % q.options.length);
      for (const a of seq) await T(`seq-${a}`).click();
      await T('check').click();
    }
    await T('next').click();
    await sleep(120);
    if (until === 'result' && (await T('verdict').count()) && !(await T('prompt').count())) return;
  }
}
async function solveBuilds({ correct = true } = {}) {
  for (let guard = 0; guard < 20; guard++) {
    const b = await waitFor(async () => (await T('prompt').count()) ? etude('build') : null, 8000);
    if (!b) return;
    if (correct) {
      const pcs = new Set(b.locked?.map((m) => m % 12));
      for (let m = b.from; m <= b.to; m++) {
        if (b.answerPcs.includes(m % 12) && !pcs.has(m % 12)) { await T(`key-${m}`).click(); pcs.add(m % 12); }
      }
    } else { await T(`key-${b.from + 1}`).click(); }
    await T('check').click();
    await sleep(100);
    if (!correct) { await T('check').click().catch(() => {}); await sleep(100); }
    await T('next').click();
    await sleep(120);
    if (!(await T('prompt').count())) return;
  }
}
async function tapAlong(mode) {
  const tap = await waitFor(() => etude('tap'), 15000);
  if (!tap) return false;
  if (mode === 'mic') {
    await page.evaluate(({ tap }) => {
      const now = performance.now();
      tap.expectedMs.forEach((ms, i) => setTimeout(() => globalThis.__etude_mic?.pluck(196, 0.9997), Math.max(0, tap.startPerf + ms - now + (i % 3 === 0 ? 6 : -4))));
    }, { tap });
    return true;
  }
  // real mouse presses on the pad, paced by the page clock (runs in the background)
  const box = await T('tap-pad').boundingBox();
  (async () => {
    for (let i = 0; i < tap.expectedMs.length; i++) {
      await page.evaluate(({ target }) => new Promise((res) => { const w = target - performance.now(); setTimeout(res, Math.max(0, w)); }), { target: tap.startPerf + tap.expectedMs[i] + (i % 3 === 0 ? 6 : -4) }).catch(() => {});
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
      await page.mouse.down().catch(() => {});
      await page.mouse.up().catch(() => {});
    }
  })();
  return true;
}
async function waitResult(ms = 120000) { return waitFor(async () => ((await T('verdict').count()) && (await T('retry').count())) ? true : null, ms, 150); }
const resultScore = async () => parseInt(await page.locator('[data-testid="done"]').evaluate(() => document.body.innerText.match(/\n(\d{1,3})\n/)?.[1] ?? '-1'), 10);

// ---------------------------------------------------------------- 1. theory placement through the UI
console.log('\nTheory placement (quiz engine, correct → incorrect gradient)');
await T('placement-theory').click();
await sleep(500);
await shot('02-placement-intro');
await T('begin-placement').click();
for (let stage = 0; stage < 3; stage++) {
  await T('start').click();
  await answerQuizzes({ correct: stage < 2 });
  if (stage < 2) { await T('continue').click({ timeout: 8000 }).catch(() => {}); }
}
await T('placement-level').waitFor({ timeout: 15000 });
const lvl = await text('placement-level');
check('perfect stages 1-2, failed stage 3 → placed Advanced or Intermediate (not Beginner)', /Advanced|Intermediate/.test(lvl), lvl);
await shot('03-placement-result');
await T('open-curriculum').click();
await sleep(600);
check('discipline page shows level', /Advanced|Intermediate/.test(await text('level')));
await shot('04-theory-room');

// ---------------------------------------------------------------- 2. independent levels: failing ear stage 1 → Beginner
console.log('\nIndependent per-discipline placement');
await open('/assessment/ear');
await T('begin-placement').click();
await T('start').click();
await answerQuizzes({ correct: false });
await T('placement-level').waitFor({ timeout: 15000 });
check('ear placement is Beginner while theory is higher', /Beginner/.test(await text('placement-level')));
await open('/assessment/guitar');
await T('self-assess').click();
await T('self-2').click();
await T('placement-level').waitFor({ timeout: 8000 });
check('self-assessed guitar → Intermediate', /Intermediate/.test(await text('placement-level')));

// ---------------------------------------------------------------- 3. visual quiz types
console.log('\nVisual exercise types');
for (const [id, shotName] of [['th-circle-2', '10-circle'], ['th-key-2', '11-keysig'], ['gt-fret-1', '12-fretboard'], ['gt-chordq-1', '13-chordbox'], ['th-notes-1', '14-piano-quiz'], ['ea-dict-2', '15-dictation']]) {
  await open(`/exercise/${id}?src=free`);
  await T('start').click();
  await T('prompt').waitFor({ timeout: 8000 });
  await sleep(500);
  const q = await etude('quiz');
  if (shotName === '15-dictation') { await T('seq-0').click(); await T('seq-2').click(); }
  if (shotName === '14-piano-quiz') { await T(`opt-${q.answer}`).click(); await sleep(200); }
  await shot(shotName);
  check(`${id} renders a question`, !!q && q.prompt.length > 3, q?.prompt?.slice(0, 50));
}

// ---------------------------------------------------------------- 4. build
console.log('\nBuild-on-keyboard exercise');
await open('/exercise/th-triad-1?src=free');
await T('start').click();
await T('prompt').waitFor();
await sleep(300);
await shot('16-build-empty');
await solveBuilds({ correct: true });
await waitResult();
check('triad builder scored 100 when solved', (await resultScore()) === 100, String(await resultScore()));
await shot('17-build-result');

// ---------------------------------------------------------------- 5. rhythm tap
console.log('\nRhythm (screen taps against click)');
await open('/exercise/rh-beat-1?src=free');
await T('start').click();
const started = await tapAlong('pad');
await sleep(4000);
await shot('20-rhythm-live');
check('rhythm timeline published', started);
await waitResult(60000);
const rs = await resultScore();
check('on-time tapping scores ≥ 80', rs >= 80, String(rs));
await shot('21-rhythm-result');

console.log('\nRhythm: not tapping scores ~0');
await open('/exercise/rh-beat-1?src=free');
await T('start').click();
await waitResult(60000);
check('no taps → score 0', (await resultScore()) === 0);

// ---------------------------------------------------------------- 6. voice via virtual mic
async function followTarget({ detune = 0, octave = -12, kind = 'tone', maxMs = 120000 } = {}) {
  const done = { v: false };
  const t0 = Date.now();
  let lastKey = '';
  while (Date.now() - t0 < maxMs) {
    if ((await T('verdict').count()) && (await T('retry').count())) return true;
    const s = await etude('step');
    if (s && (s.phase === 'listen' || s.phase === 'scoring')) {
      const key = `${s.idx}|${s.phase === 'scoring' ? 's' : 'l'}`;
      if (key !== lastKey) {
        lastKey = key;
        await page.evaluate(({ s, detune, octave, kind }) => {
          const m = globalThis.__etude_mic; if (!m) return;
          const base = s.step.midi + (s.instrument === 'voice' ? octave : 0) + detune / 100;
          const f = (x) => 440 * Math.pow(2, (x - 69) / 12);
          if (s.step.kind === 'glide') m.glide(f(s.step.midi + octave), f(s.step.toMidi + octave), s.step.ms);
          else if (s.step.kind === 'vibrato') m.tone(f(base), { vibHz: 5.8, vibCents: 38 });
          else if (s.step.kind === 'bend') {
            m.tone(f(base));
            setTimeout(() => m.glide(f(base), f(base + s.step.semis), 350), 700);
          }
          else if (kind === 'pluck') m.pluck(f(base)); else m.tone(f(base));
        }, { s, detune, octave, kind });
      }
    } else if (s && (s.phase === 'feedback' || s.phase === 'ref' || s.phase === 'melody')) {
      await page.evaluate(() => globalThis.__etude_mic?.silence());
    }
    await sleep(60);
  }
  return false;
}

console.log('\nVocal range finder (synthetic mic: C3 low, C5 high)');
await open('/exercise/vo-range-1?src=free');
await T('start').click();
await T('begin').waitFor();
await sleep(500);
await T('begin').click();
await page.evaluate(() => globalThis.__etude_mic.tone(130.81));
await sleep(1700);
check('live note readout shows C3', /C3/.test(await text('note')), await text('note'));
await shot('30-range');
await T('capture').click();
await sleep(300);
await T('begin').click();
await page.evaluate(() => globalThis.__etude_mic.tone(523.25));
await sleep(1700);
await T('capture').click();
await waitResult(10000);
const bodyRange = await page.evaluate(() => document.body.innerText);
check('range result reports C3 – C5 (24 semitones)', /C3.*C5/.test(bodyRange) && /24 semitones/.test(bodyRange));
await page.getByText('Done', { exact: true }).click().catch(() => {});

console.log('\nNote matching, in tune (one octave below target)');
await open('/exercise/vo-match-1?src=free');
await T('start').click();
const ok1 = await followTarget({ detune: 0 });
check('voice exercise completes', ok1);
const goodScore = await resultScore();
check('in-tune singing (octave-folded) scores ≥ 85', goodScore >= 85, String(goodScore));
await shot('31-voice-result');

console.log('\nNote matching, 80 cents flat');
await open('/exercise/vo-match-1?src=free');
await T('start').click();
await followTarget({ detune: -80 });
const badScore = await resultScore();
check('80¢-flat singing scores clearly lower', badScore < goodScore - 25, `${badScore} vs ${goodScore}`);
check('result explains the flat tendency', /flat/.test(await page.evaluate(() => document.body.innerText)));

console.log('\nNote matching, silence');
await open('/exercise/vo-match-1?src=free');
await T('start').click();
await sleep(1200);
await shot('32-voice-live');
await page.evaluate(() => { /* leave virtual mic silent */ });
await T('status').waitFor({ timeout: 5000 }).catch(() => {});

// ---------------------------------------------------------------- 7. guitar
console.log('\nGuitar open strings (plucked tones)');
await open('/exercise/gt-tune-1?src=free');
await T('start').click();
await sleep(1500);
await shot('33-guitar-live');
await followTarget({ kind: 'pluck' });
const g = await resultScore();
check('plucked in-tune strings score ≥ 70', g >= 70, String(g) + ' ' + (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 400));

console.log('\nGuitar bend');
await open('/exercise/gt-bend-1?src=free');
await T('start').click();
await followTarget({});
const bscore = await resultScore();
check('half-step bend recognised (≥ 70)', bscore >= 70, String(bscore));

console.log('\nGuitar vibrato');
await open('/exercise/gt-vib-2?src=free');
await T('start').click();
await followTarget({});
const vscore = await resultScore();
check('6 Hz / ±38¢ vibrato scores ≥ 70', vscore >= 70, String(vscore));

console.log('\nGuitar picking (mic onsets → timing)');
await open('/exercise/gt-pick-1?src=free');
await T('start').click();
await tapAlong('mic');
await sleep(3000);
await shot('34-picking-live');
await waitResult(90000);
const ps = await resultScore();
check('on-time picks scored ≥ 70', ps >= 70, String(ps));
check('result notes mention microphone delay handling', /delay/.test(await page.evaluate(() => document.body.innerText)));

console.log('\nBreath control');
await open('/exercise/vo-breath-1?src=free');
await T('start').click();
for (let r = 0; r < 3; r++) {
  await T('begin').click();
  await page.evaluate(() => globalThis.__etude_mic.tone(250, { amp: 0.3 }));
  await sleep(10500);
  await page.evaluate(() => globalThis.__etude_mic.silence());
  await T('next').waitFor({ timeout: 8000 });
  if (r === 0) await shot('35-breath-round');
  await T('next').click();
  await sleep(200);
}
await waitResult(8000);
check('breath control scores ≥ 85 for a 10 s steady tone', (await resultScore()) >= 85);

// ---------------------------------------------------------------- 8. mic denied path (no virtual mic) is covered by unit logic; skipped in headless

// ---------------------------------------------------------------- 9. songwriting
console.log('\nSongwriting progression workbench');
await open('/exercise/sw-prog-1?src=free');
await T('start').click();
await T('brief').waitFor();
await T('check').click();
await sleep(200);
const emptyScore = parseInt((await text('rulescore')).replace('%', ''), 10);
check('empty progression fails most goals', emptyScore < 40, String(emptyScore));
for (const n of ['I', 'vi', 'IV', 'V']) await T(`chord-${n}`).click();
await sleep(150);
await T('play').click();
await T('check').click();
await sleep(200);
check('classic loop meets every goal (100%)', (await text('rulescore')) === '100%');
await shot('40-progression');
await T('save').click();
await sleep(200);
await T('finish').click();
await waitResult(5000);
check('songwriting attempt recorded (score 100)', (await resultScore()) === 100);

console.log('\nMelody grid');
await open('/exercise/sw-mel-1?src=free');
await T('start').click();
await T('brief').waitFor();
for (const [c, r] of [[0, 0], [1, 2], [2, 4], [3, 2], [4, 4], [5, 3], [6, 2], [7, 4], [8, 5], [9, 3], [10, 2], [11, 0], [12, 0], [13, 2], [14, 4], [15, 5]]) await T(`cell-${c}-${r}`).click();
await T('play').click();
await T('check').click();
await sleep(200);
await shot('41-melody');
check('melody goals evaluated', /%/.test(await text('rulescore')), await text('rulescore'));

console.log('\nLyrics');
await open('/exercise/sw-lyr-1?src=free');
await T('start').click();
await T('brief').waitFor();
const lines = ['The lights go down along the road', 'And dreams are heavy as a load', 'We drive until the morning light', 'And hold the wheel with all our might'];
for (let i = 0; i < 4; i++) await T(`line-${i}`).fill(lines[i]);
await sleep(200);
await shot('42-lyrics');
await T('check').click();
await sleep(200);
check('rhymed couplets score well', parseInt((await text('rulescore')).replace('%', ''), 10) >= 70, await text('rulescore'));

console.log('\nStructure');
await open('/exercise/sw-struct-1?src=free');
await T('start').click();
await T('brief').waitFor();
for (const s of ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus']) await T(`sec-${s}`).click();
await T('check').click();
await sleep(200);
await shot('43-structure');
check('structure rules evaluated', /%/.test(await text('rulescore')), (await text('length')));

console.log('\nSongbook persistence');
await page.goto(url + '/songbook');
await sleep(800);
await shot('44-songbook');
check('saved progression appears in songbook', /Write a Four-Chord Loop/.test(await page.evaluate(() => document.body.innerText)));

// ---------------------------------------------------------------- 10. plan, progress, settings
console.log('\nPersonalized plan');
await open('/');
await T('plan-0').waitFor({ timeout: 8000 });
const planCount = await page.locator('[data-testid^="plan-"]').count();
check('setlist has items', planCount >= 2, String(planCount));
await shot('50-today-plan');
await T('plan-0').click();
await T('title').waitFor();
await shot('51-exercise-intro');
const planTitle = await text('title');
await page.goBack();
check('plan item opens exercise intro', !!planTitle, planTitle);

console.log('\nSettings → priorities & quiet mode regenerate the plan');
await T('tab-settings').click();
await sleep(500);
for (const d of ['vocals', 'guitar', 'rhythm', 'songwriting', 'ear']) await T(`pri-${d}-0`).click();
await T('quiet').click();
await T('minutes-30').click();
await sleep(500);
await shot('52-settings');
await T('tab-index').click();
await sleep(600);
const titles = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="plan-"]')].map((e) => e.innerText));
check('only Music Theory in the plan when others are off', titles.length > 0 && titles.every((t) => /Music Theory/.test(t)), titles.map((t) => t.split('\n').slice(1, 3).join(' ')).join(' | ').slice(0, 160));

console.log('\nProgress');
await T('tab-progress').click();
await sleep(700);
await shot('53-progress');
check('progress shows sessions count > 0', parseInt(await text('stat-sessions'), 10) > 0, await text('stat-sessions'));

console.log('\nPersistence across reload');
await page.goto(url + '/progress');
await T('stat-sessions').waitFor({ timeout: 15000 });
await T('tab-progress').click();
await sleep(500);
check('progress survives a reload', parseInt(await text('stat-sessions'), 10) > 0);

console.log('\nFree-practice room');
await open('/discipline/vocals');
await sleep(500);
await shot('54-vocals-room');
const exCount = await page.locator('[data-testid^="ex-"]').count();
check('vocals room lists exercises at all levels', exCount >= 20, String(exCount));

console.log('\nErase all data');
await open('/');
await T('tab-settings').click();
await T('erase').click();
await T('erase-confirm').click();
await sleep(400);
const left = await page.evaluate(() => localStorage.getItem('etude.v1'));
check('erase removes persisted data', !left || !JSON.parse(left).attempts?.length);

// ---------------------------------------------------------------- summary
await browser.close();
srv.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} e2e checks passed`);
if (errors.length) console.log('console errors:\n' + [...new Set(errors)].slice(0, 12).join('\n'));
process.exit(failed.length || errors.length ? 1 : 0);
