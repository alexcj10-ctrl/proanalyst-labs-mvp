// Read-only release verification. Uses isolated browser storage; never edits content.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import originals from '../src/data/catalog.json' with { type: 'json' };
import media from '../src/data/media.json' with { type: 'json' };
import { BRAND } from '../src/brand.js';
import { HISTORY_KEY, FAVORITES_KEY } from '../src/preferences-transfer.js';

const origin = new URL(process.argv[2]).origin;
const publicOrigins = [BRAND.publicUrl, BRAND.legacyPublicUrl];
const preview = /^https:\/\/proanalyst-labs-[a-z0-9]+-alejandros-projects-a7058275\.vercel\.app$/.test(origin);
assert.ok(publicOrigins.includes(origin) || preview, 'Unexpected target');
const project = JSON.parse(await readFile('.vercel/project.json'));
assert.equal(project.projectId, 'prj_Mlq2vXazedm3goNlECwBKJhHS9x3');
const credentials = JSON.parse(await readFile(process.env.STAFF_ACCESS_FILE));
assert.equal(credentials.project, project.projectId);
const protection = preview && process.env.VERCEL_OIDC_TOKEN ? { 'x-vercel-trusted-oidc-idp-token': process.env.VERCEL_OIDC_TOKEN } : {};
const report = { origin, checkedAt: new Date().toISOString(), checks: [] };
await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext();
if (preview) await context.route(`${origin}/**`, (route) => route.continue({ headers: { ...route.request().headers(), ...protection } }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
let csrf = '';
async function request(action, body, requestOrigin = origin) {
  return context.request.fetch(`${origin}/api/${action}`, { method: body === undefined ? 'GET' : 'POST',
    headers: { ...protection, Origin: requestOrigin, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    ...(body !== undefined ? { data: body } : {}) });
}
async function assertVideo() {
  const video = page.locator('.analysisVideo');
  await video.evaluate(async (el) => { el.muted = true; await el.play(); });
  await page.waitForFunction(() => { const video = document.querySelector('.analysisVideo'); return video?.currentTime > 0 && Number.isFinite(video.duration); });
  const target = await video.evaluate((el) => { el.pause(); el.currentTime = el.duration * 0.6; return el.currentTime; });
  await page.waitForFunction((time) => { const video = document.querySelector('.analysisVideo'); return video && !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - time) < 1; }, target);
}
try {
  assert.equal((await page.goto(origin)).status(), 200);
  assert.match(await page.title(), /^ProAnalyst Tactics.*by ProAnalyst Labs$/);
  assert.equal(await page.locator('html').getAttribute('lang'), 'it');
  assert.equal(await page.locator('.loginBrand .brandWordmark strong').innerText(), BRAND.name);
  assert.equal(await page.locator('.loginBrand img').getAttribute('src'), BRAND.logoSrc);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `${BRAND.publicUrl}/`);
  await page.screenshot({ path: 'test-results/tactics-login-desktop.png', fullPage: true });
  const publicCatalog = await (await request('catalog')).json();
  for (const item of originals.combos) {
    const current = publicCatalog.combos.find((scenario) => scenario.scenario_id === item.scenario_id);
    assert.ok(current, item.scenario_id);
    assert.equal(current.video_url, media[item.video].url);
  }
  report.publishedScenarios = publicCatalog.combos.length;
  report.checks.push('Tactics identity and metadata', '24 original scenarios and exact video URLs retained');
  for (const [action, body] of [['insights'], ['admin-content'], ['admin-events'], ['admin-scenarios', { publish: true }],
    ['admin-scenario-status', {}], ['admin-scenario-delete', {}], ['admin-video-delete', {}],
    ['admin-upload-intent', {}], ['admin-upload-token', {}], ['admin-upload-complete', {}]]) {
    assert.equal((await request(action, body)).status(), 403, action);
  }
  await page.getByRole('button', { name: 'Entra nella demo' }).click();
  await page.getByRole('button', { name: 'Salta introduzione' }).click();
  await page.getByRole('button', { name: 'Genera', exact: false }).click();
  await assertVideo();
  await page.getByRole('button', { name: 'Salva analisi' }).click();
  await page.getByRole('button', { name: 'Libreria video' }).click();
  assert.equal(await page.locator('.libraryCard').count(), publicCatalog.combos.length);
  await page.getByRole('button', { name: 'Le mie analisi' }).click();
  assert.equal(await page.locator('.historyRow').count(), 1);
  assert.equal(await page.locator('.historyGrid .historyCard').count(), 1);
  for (const path of ['/logo-proanalyst.png', '/intro.mp4', '/ProAnalystLabs_Whitepaper.pdf']) {
    assert.equal((await context.request.get(`${origin}${path}`, { headers: { ...protection, Range: 'bytes=0-1023' } })).ok(), true, path);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.mobileBar .brandWordmark strong').innerText(), BRAND.name);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: 'test-results/tactics-live-mobile.png', fullPage: true });
  report.checks.push('public demo, Generate, video playback and seek, library, history and favorites', 'original logo, introduction and whitepaper', 'mobile layout');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Esci', exact: true }).click();
  await page.getByRole('button', { name: 'Accesso amministratore', exact: true }).click();
  if (!preview) assert.equal(await page.locator('.staffPreviewNotice').count(), 0);
  await page.getByLabel('Nome utente').fill(credentials.username);
  await page.getByLabel('Password', { exact: true }).fill(credentials.password);
  const loginResponse = page.waitForResponse((response) => response.url() === `${origin}/api/login`);
  await page.getByRole('button', { name: 'Accedi', exact: true }).click();
  const login = await loginResponse;
  assert.equal(login.status(), 200);
  csrf = (await login.json()).csrfToken;
  assert.match(csrf, /^[a-f0-9]{64}$/);
  const cookie = (await context.cookies(origin)).find((item) => item.name === '__Host-proanalyst_staff');
  assert.ok(cookie?.httpOnly && cookie?.secure && cookie.sameSite === 'Strict');
  assert.equal(cookie.domain, new URL(origin).hostname);
  await page.getByRole('button', { name: 'Pannello amministratore' }).click();
  await page.getByText('Gestisci video e scenari di ProAnalyst Tactics.', { exact: false }).waitFor();
  assert.equal((await request('admin-content')).status(), 200);
  assert.equal((await request('insights')).status(), 200);
  assert.equal((await request('admin-scenarios', {}, publicOrigins.find((value) => value !== origin))).status(), 403);
  assert.equal((await request('logout', {})).status(), 200);
  csrf = '';
  assert.equal((await request('admin-content')).status(), 403);
  report.checks.push('owner login, host-only Secure/HttpOnly/SameSite cookie', '10 admin APIs deny anonymous users', 'cross-origin write denied', 'private admin panel, insights and logout');

  if (origin === BRAND.publicUrl && process.argv.includes('--transfer')) {
    // Fresh browser context: no real user's preferences or authenticated cookies.
    const transferContext = await browser.newContext();
    const transferPage = await transferContext.newPage();
    const sample = { ...originals.combos[0], created_at: new Date().toISOString() };
    await transferPage.goto(BRAND.legacyPublicUrl);
    await transferPage.evaluate(({ sample, HISTORY_KEY, FAVORITES_KEY }) => {
      localStorage.setItem(HISTORY_KEY, JSON.stringify([sample]));
      localStorage.setItem(FAVORITES_KEY, JSON.stringify([sample.scenario_id]));
      localStorage.setItem('role', 'admin');
    }, { sample, HISTORY_KEY, FAVORITES_KEY });
    await transferPage.goto(BRAND.publicUrl);
    await transferPage.getByRole('button', { name: 'Recupera cronologia e preferiti' }).click();
    await transferPage.getByRole('status').filter({ hasText: 'Recupero completato' }).waitFor();
    const transferred = await transferPage.evaluate(({ HISTORY_KEY, FAVORITES_KEY }) => ({
      history: JSON.parse(localStorage.getItem(HISTORY_KEY)), favorites: JSON.parse(localStorage.getItem(FAVORITES_KEY)), role: localStorage.getItem('role'),
    }), { HISTORY_KEY, FAVORITES_KEY });
    assert.equal(transferred.history[0].scenario_id, sample.scenario_id);
    assert.deepEqual(transferred.favorites, [sample.scenario_id]);
    assert.equal(transferred.role, null);
    await transferPage.goto(BRAND.legacyPublicUrl);
    assert.deepEqual(await transferPage.evaluate((key) => JSON.parse(localStorage.getItem(key)), HISTORY_KEY), [sample]);
    await transferContext.close();
    report.checks.push('real cross-origin popup preference transfer; source unchanged, no role transfer');
  }
  assert.deepEqual(errors, []);
  report.checks.push('no browser runtime errors');
  report.status = 'passed';
  console.log(JSON.stringify(report, null, 2));
} finally {
  await writeFile(process.env.VERIFICATION_REPORT || 'test-results/tactics-verification.json', `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
