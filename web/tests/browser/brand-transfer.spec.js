import { test, expect } from '@playwright/test';
import { catalog } from '../../src/catalog.js';
import { getPublishedCatalog } from '../../server/content.js';
import { memoryStore } from '../helpers/memory-store.js';
import { TRANSFER_SOURCE_ORIGIN as source, TRANSFER_TARGET_ORIGIN as target, HISTORY_KEY, FAVORITES_KEY } from '../../src/preferences-transfer.js';

test('Tactics preserves the original brand and imports preferences across real browser origins without privileges', async ({ context, page }) => {
  const { store } = memoryStore();
  const errors = [];
  context.on('page', (tab) => tab.on('pageerror', (error) => errors.push(error.message)));
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route(/^https:\/\/(proanalyst-labs-mvp|proanalyst-tactics)\.vercel\.app\//, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/catalog') return route.fulfill({ json: await getPublishedCatalog(store) });
    if (url.pathname === '/api/session') return route.fulfill({ json: { role: 'user', admin: false } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 403, json: { error: 'Forbidden' } });
    const response = await route.fetch({ url: `http://127.0.0.1:4173${url.pathname}${url.search}` });
    return route.fulfill({ response });
  });
  const first = { ...catalog.combos[0], created_at: '2026-11-01T10:00:00.000Z', role: 'admin', csrfToken: 'must-not-transfer' };
  const second = { ...catalog.combos[1], created_at: '2026-11-02T10:00:00.000Z' };
  await page.goto(source);
  await page.evaluate(({ first, HISTORY_KEY, FAVORITES_KEY }) => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([first]));
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([first.scenario_id]));
    localStorage.setItem('role', 'admin');
    localStorage.setItem('csrfToken', 'must-not-transfer');
  }, { first, HISTORY_KEY, FAVORITES_KEY });
  await expect(page.getByRole('button', { name: 'Recupera cronologia e preferiti' })).toHaveCount(0);
  await page.goto(target);
  await page.evaluate(({ second, HISTORY_KEY, FAVORITES_KEY }) => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([second]));
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([second.scenario_id]));
  }, { second, HISTORY_KEY, FAVORITES_KEY });
  await page.reload();
  await expect(page).toHaveTitle(/ProAnalyst Tactics.*by ProAnalyst Labs/);
  await expect(page.locator('.loginBrand .brandWordmark strong')).toHaveText('ProAnalyst Tactics');
  await expect(page.locator('.loginBrand img')).toHaveAttribute('src', '/logo-proanalyst.png');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Recupera cronologia e preferiti' }).click();
  const popup = await popupPromise;
  await expect(page.getByRole('status')).toContainText('Recupero completato: 1 analisi e 1 preferiti aggiunti.');
  await expect.poll(() => popup.isClosed()).toBe(true);
  const imported = await page.evaluate(({ HISTORY_KEY, FAVORITES_KEY }) => ({
    history: JSON.parse(localStorage.getItem(HISTORY_KEY)), favorites: JSON.parse(localStorage.getItem(FAVORITES_KEY)),
    role: localStorage.getItem('role'), csrfToken: localStorage.getItem('csrfToken'),
  }), { HISTORY_KEY, FAVORITES_KEY });
  expect(imported.history.map((item) => item.scenario_id)).toEqual([second.scenario_id, first.scenario_id]);
  expect(imported.favorites).toEqual([second.scenario_id, first.scenario_id]);
  expect(imported.history.every((item) => !('role' in item) && !('csrfToken' in item))).toBe(true);
  expect(imported.role).toBeNull(); expect(imported.csrfToken).toBeNull();
  await page.getByRole('button', { name: 'Entra nella demo' }).click();
  await page.getByRole('button', { name: 'Salta introduzione' }).click();
  await page.getByRole('button', { name: 'Le mie analisi' }).click();
  await expect(page.locator('.historyRow')).toHaveCount(2);
  await expect(page.locator('.historyGrid .historyCard')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Pannello amministratore' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Recupera cronologia e preferiti' }).click();
  await expect(page.getByRole('status')).toContainText('Nessun nuovo elemento');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.mobileBar .brandWordmark strong')).toHaveText('ProAnalyst Tactics');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/tactics-mobile.png', fullPage: true });
  await page.goto(source);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), HISTORY_KEY)).toEqual([first]);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), FAVORITES_KEY)).toEqual([first.scenario_id]);
  expect(errors).toEqual([]);
});
