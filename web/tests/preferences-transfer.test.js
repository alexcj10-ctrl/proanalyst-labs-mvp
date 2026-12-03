import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  HISTORY_KEY, FAVORITES_KEY, MAX_TRANSFER_BYTES, TRANSFER_SOURCE_ORIGIN, TRANSFER_TARGET_ORIGIN,
  TRANSFER_HASH, normalizePreferences, mergePreferences, readPreferences, writeMergedPreferences,
  isTransferSourceLocation, legacyHomepageDestination, createTransferNonce, transferMessage, isTransferMessage,
  startPreferenceTransfer, servePreferenceTransfer,
} from '../src/preferences-transfer.js';

const entry = (number = 1, overrides = {}) => ({
  scenario_id: `custom-00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
  phase: 'build_up', phase_label: 'Costruzione dal basso', own: '4-3-3', opp: '4-2-3-1', variant: 'A',
  label: 'Soluzione A', title: 'Terzo uomo', objective: 'Trovare l’uomo libero.', created_at: '2026-11-26T21:00:00.000Z', ...overrides,
});
const preferences = (history = [], favorites = []) => ({ history, favorites });
const nonce = 'a'.repeat(64);

function storageFixture(initial = preferences()) {
  const values = new Map([[HISTORY_KEY, JSON.stringify(initial.history)], [FAVORITES_KEY, JSON.stringify(initial.favorites)], ['private-session', 'never-read-or-transfer']]);
  const reads = [];
  const writes = [];
  const storage = {
    getItem(key) { reads.push(key); return values.get(key) ?? null; },
    setItem(key, value) { writes.push([key, value]); values.set(key, value); },
    removeItem(key) { writes.push([key, null]); values.delete(key); },
  };
  return { storage, values, reads, writes };
}

function peer() {
  return { closed: false, sent: [], postMessage(data, origin) { this.sent.push({ data, origin }); }, close() { this.closed = true; } };
}

function windowFixture(origin, storage, popup = peer()) {
  const listeners = new Set();
  const timeouts = new Map();
  const intervals = new Map();
  let serial = 0;
  const opened = [];
  const hostWindow = {
    location: { origin, hash: origin === TRANSFER_SOURCE_ORIGIN ? TRANSFER_HASH : '' }, crypto: webcrypto,
    localStorage: storage, opener: null, closed: false,
    open(...args) { opened.push(args); return popup; },
    addEventListener(type, listener) { assert.equal(type, 'message'); listeners.add(listener); },
    removeEventListener(type, listener) { assert.equal(type, 'message'); listeners.delete(listener); },
    setTimeout(callback) { const id = ++serial; timeouts.set(id, callback); return id; },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(callback) { const id = ++serial; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    close() { this.closed = true; },
  };
  return {
    hostWindow, popup, listeners, timeouts, intervals, opened,
    emit(data, eventOrigin, source = popup) { for (const listener of [...listeners]) listener({ data, origin: eventOrigin, source }); },
  };
}

test('only the exact legacy origin and transfer hash select the isolated source page', () => {
  assert.ok(isTransferSourceLocation({ origin: TRANSFER_SOURCE_ORIGIN, hash: TRANSFER_HASH }));
  for (const origin of [TRANSFER_TARGET_ORIGIN, 'http://proanalyst-labs-mvp.vercel.app', 'https://proanalyst-labs-mvp.vercel.app.evil.invalid', 'https://preview.vercel.app']) {
    assert.equal(isTransferSourceLocation({ origin, hash: TRANSFER_HASH }), false);
  }
  assert.equal(isTransferSourceLocation({ origin: TRANSFER_SOURCE_ORIGIN, hash: '#trasferisci-preferenze?target=https://evil.invalid' }), false);
});

test('only the legacy homepage without the recognized transfer hash opens Labs', () => {
  const homepage = { origin: TRANSFER_SOURCE_ORIGIN, pathname: '/', hash: '' };
  assert.equal(legacyHomepageDestination(homepage), 'https://proanalyst-labs.vercel.app/');
  assert.equal(legacyHomepageDestination({ ...homepage, hash: TRANSFER_HASH }), null);
  assert.equal(legacyHomepageDestination({ ...homepage, origin: TRANSFER_TARGET_ORIGIN }), null);
  assert.equal(legacyHomepageDestination({ ...homepage, pathname: '/api/catalog' }), null);
  assert.equal(legacyHomepageDestination({ ...homepage, origin: 'https://preview.vercel.app' }), null);
});

test('history allowlist strips unknown metadata and accepts existing original scenario IDs', () => {
  const stored = entry(1, { scenario_id: 'build_up|4-3-3|4-2-3-1|A', role: 'admin', token: 'secret', video_url: 'https://evil.invalid', arbitrary: { password: 'secret' } });
  const result = normalizePreferences(preferences([stored], [stored.scenario_id]));
  assert.deepEqual(result.history[0], entry(1, { scenario_id: stored.scenario_id }));
  assert.ok(!JSON.stringify(result).includes('secret'));
  const f = storageFixture(preferences([stored], [stored.scenario_id]));
  assert.deepEqual(readPreferences(f.storage), result);
  assert.deepEqual(f.reads, [HISTORY_KEY, FAVORITES_KEY]);
  assert.equal(f.writes.length, 0);
  assert.equal(f.values.get('private-session'), 'never-read-or-transfer');
});

test('malformed, oversized, privileged or non-allowlisted data is rejected', () => {
  for (const invalid of [
    { ...preferences(), admin: true }, preferences({}, []), preferences([], [null]), preferences([], ['admin']),
    preferences([entry(1, { scenario_id: '<script>' })]), preferences([entry(1, { phase: '__proto__' })]),
    preferences([entry(1, { own: '4-4-4' })]), preferences([entry(1, { variant: 'ADMIN' })]),
    preferences([entry(1, { created_at: '2026-02-31T12:00:00.000Z' })]),
    preferences([entry(1, { title: 'x'.repeat(161) })]), preferences([entry(1, { objective: 'x'.repeat(2001) })]),
    preferences([entry(1, { title: '\0' })]), preferences(Array.from({ length: 25 }, (_, i) => entry(i + 1))),
    preferences([], Array(1001).fill(entry().scenario_id)),
    preferences([entry(1, { ignored: 'x'.repeat(MAX_TRANSFER_BYTES) })]),
  ]) assert.throws(() => normalizePreferences(invalid), { code: 'invalid_data' });
  const f = storageFixture();
  f.values.set(HISTORY_KEY, '{broken');
  assert.throws(() => readPreferences(f.storage), { code: 'invalid_data' });
  assert.equal(f.writes.length, 0);
});

test('merge retains local entries, deduplicates, respects limits and is safe to retry', () => {
  const localEntry = entry(1, { title: 'Titolo sul nuovo indirizzo' });
  const incoming = preferences([entry(1), entry(2)], [entry(1).scenario_id, entry(2).scenario_id]);
  const result = mergePreferences(preferences([localEntry], [entry(1).scenario_id]), incoming);
  assert.equal(result.history[0].title, localEntry.title);
  assert.equal(result.history.length, 2);
  assert.equal(result.importedHistory, 1);
  assert.equal(result.importedFavorites, 1);
  const again = mergePreferences(preferences(result.history, result.favorites), incoming);
  assert.deepEqual(again.history, result.history);
  assert.deepEqual(again.favorites, result.favorites);
  assert.equal(again.importedHistory, 0);
  const full = preferences(Array.from({ length: 24 }, (_, i) => entry(i + 1)), Array.from({ length: 1000 }, (_, i) => entry(i + 1).scenario_id));
  const limited = mergePreferences(full, preferences([entry(1001)], [entry(1001).scenario_id]));
  assert.deepEqual(limited.history, full.history);
  assert.deepEqual(limited.favorites, full.favorites);
});

test('writes verify both keys and roll back a partial failure without false success', () => {
  const f = storageFixture(preferences([entry(1)], [entry(1).scenario_id]));
  const before = new Map(f.values);
  const setItem = f.storage.setItem;
  let refused = false;
  f.storage.setItem = (key, value) => {
    if (key === FAVORITES_KEY && !refused) { refused = true; throw new Error('quota'); }
    setItem(key, value);
  };
  assert.throws(() => writeMergedPreferences(f.storage, preferences([entry(2)], [entry(2).scenario_id])), { code: 'storage' });
  assert.deepEqual(f.values, before);
  const result = writeMergedPreferences(f.storage, preferences([entry(2)], [entry(2).scenario_id]));
  assert.deepEqual(readPreferences(f.storage), preferences(result.history, result.favorites));
  assert.equal(result.importedHistory, 1);
  assert.equal(f.values.get('private-session'), 'never-read-or-transfer');
});

test('failed rollback is reported as partial rather than a completed import', () => {
  const f = storageFixture(preferences([entry(1)], []));
  const setItem = f.storage.setItem;
  let count = 0;
  f.storage.setItem = (key, value) => {
    if (++count > 1) throw new Error('storage unavailable');
    setItem(key, value);
  };
  assert.throws(() => writeMergedPreferences(f.storage, preferences([entry(2)], [])), { code: 'storage_partial' });
});

test('protocol rejects wrong origin, window, nonce, version, type and additional envelope fields', () => {
  const source = peer();
  const options = { origin: TRANSFER_SOURCE_ORIGIN, source, nonce, types: ['data'] };
  const data = transferMessage('data', nonce, preferences([entry(1)], []));
  const event = { origin: TRANSFER_SOURCE_ORIGIN, source, data };
  assert.ok(isTransferMessage(event, options));
  for (const changed of [
    { origin: TRANSFER_TARGET_ORIGIN }, { source: peer() }, { data: { ...data, nonce: 'b'.repeat(64) } },
    { data: { ...data, nonce: 'a' } }, { data: { ...data, version: 2 } },
    { data: { ...data, type: 'proanalyst.preferences.admin' } }, { data: { ...data, role: 'admin' } },
    { data: { ...data, payload: { ...data.payload, session: 'secret' } } },
  ]) assert.equal(isTransferMessage({ ...event, ...changed }, options), false);
  const first = createTransferNonce(webcrypto);
  const second = createTransferNonce(webcrypto);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
});

test('receiver waits for the correct popup, persists data before acknowledgment and cleans up', () => {
  const f = storageFixture(preferences([entry(1)], []));
  const w = windowFixture(TRANSFER_TARGET_ORIGIN, f.storage);
  const states = [];
  const imports = [];
  startPreferenceTransfer({ hostWindow: w.hostWindow, onStatus: (value) => states.push(value), onImported: (value) => imports.push(value) });
  assert.equal(w.opened[0][0], `${TRANSFER_SOURCE_ORIGIN}/${TRANSFER_HASH}`);
  assert.equal(f.reads.length, 0);
  w.emit(transferMessage('ready'), 'https://evil.invalid');
  w.emit(transferMessage('ready'), TRANSFER_SOURCE_ORIGIN, peer());
  assert.equal(w.popup.sent.length, 0);
  w.emit(transferMessage('ready'), TRANSFER_SOURCE_ORIGIN);
  const request = w.popup.sent[0];
  assert.equal(request.origin, TRANSFER_SOURCE_ORIGIN);
  assert.match(request.data.nonce, /^[a-f0-9]{64}$/);
  w.emit(transferMessage('data', 'b'.repeat(64), preferences([entry(2)], [entry(2).scenario_id])), TRANSFER_SOURCE_ORIGIN);
  assert.equal(f.writes.length, 0);
  w.emit(transferMessage('data', request.data.nonce, preferences([entry(2)], [entry(2).scenario_id])), TRANSFER_SOURCE_ORIGIN);
  assert.equal(imports.length, 1);
  assert.equal(readPreferences(f.storage).history.length, 2);
  assert.equal(w.popup.sent[1].data.type, 'proanalyst.preferences.ack');
  assert.equal(w.popup.sent[1].origin, TRANSFER_SOURCE_ORIGIN);
  assert.equal(states.at(-1).state, 'done');
  assert.equal(w.listeners.size + w.timeouts.size + w.intervals.size, 0);
  assert.equal(w.popup.closed, true);
});

test('receiver reports blocked popups, timeout, closure and storage failures honestly', () => {
  for (const kind of ['blocked', 'timeout', 'closed', 'storage']) {
    const f = storageFixture();
    const w = windowFixture(TRANSFER_TARGET_ORIGIN, f.storage, kind === 'blocked' ? null : peer());
    const states = [];
    let imported = false;
    startPreferenceTransfer({ hostWindow: w.hostWindow, onStatus: (value) => states.push(value), onImported: () => { imported = true; } });
    if (kind === 'timeout') [...w.timeouts.values()][0]();
    if (kind === 'closed') { w.popup.closed = true; [...w.intervals.values()][0](); }
    if (kind === 'storage') {
      f.storage.setItem = () => { throw new Error('denied'); };
      w.emit(transferMessage('ready'), TRANSFER_SOURCE_ORIGIN);
      w.emit(transferMessage('data', w.popup.sent[0].data.nonce, preferences([entry(1)], [])), TRANSFER_SOURCE_ORIGIN);
    }
    assert.equal(imported, false);
    assert.equal(states.at(-1).state, 'error');
    assert.equal(states.at(-1).code, kind === 'blocked' ? 'popup_blocked' : kind);
    assert.equal(w.listeners.size + w.timeouts.size + w.intervals.size, 0);
    assert.ok(!w.popup?.sent.some((message) => message.data.type === 'proanalyst.preferences.ack'));
  }
});

test('source reads only after a trusted opener request and never deletes the original data', () => {
  const f = storageFixture(preferences([entry(1, { password: 'discard-me' })], [entry(1).scenario_id]));
  const before = new Map(f.values);
  const w = windowFixture(TRANSFER_SOURCE_ORIGIN, f.storage);
  const opener = peer();
  w.hostWindow.opener = opener;
  const states = [];
  servePreferenceTransfer({ hostWindow: w.hostWindow, onStatus: (value) => states.push(value) });
  assert.equal(f.reads.length, 0);
  assert.equal(opener.sent[0].origin, TRANSFER_TARGET_ORIGIN);
  w.emit(transferMessage('request', nonce), 'https://evil.invalid', opener);
  w.emit(transferMessage('request', nonce), TRANSFER_TARGET_ORIGIN, peer());
  w.emit(transferMessage('ack', nonce), TRANSFER_TARGET_ORIGIN, opener);
  assert.equal(f.reads.length, 0);
  assert.equal(w.hostWindow.closed, false);
  w.emit(transferMessage('request', nonce), TRANSFER_TARGET_ORIGIN, opener);
  assert.deepEqual(f.reads, [HISTORY_KEY, FAVORITES_KEY]);
  assert.deepEqual(opener.sent[1].data.payload, preferences([entry(1)], [entry(1).scenario_id]));
  assert.ok(!JSON.stringify(opener.sent).includes('discard-me'));
  w.emit(transferMessage('request', 'b'.repeat(64)), TRANSFER_TARGET_ORIGIN, opener);
  assert.equal(opener.sent.length, 2);
  w.emit(transferMessage('ack', nonce), TRANSFER_TARGET_ORIGIN, opener);
  assert.equal(w.hostWindow.closed, true);
  assert.equal(states.at(-1).state, 'done');
  assert.equal(w.listeners.size + w.timeouts.size, 0);
  assert.deepEqual(f.values, before);
  assert.equal(f.writes.length, 0);
});

test('unmount removes protocol listeners and timers; source errors never transfer secrets', () => {
  const f = storageFixture();
  const w = windowFixture(TRANSFER_TARGET_ORIGIN, f.storage);
  const stop = startPreferenceTransfer({ hostWindow: w.hostWindow });
  stop();
  assert.equal(w.listeners.size + w.timeouts.size + w.intervals.size, 0);
  assert.equal(w.popup.closed, true);
  const s = windowFixture(TRANSFER_SOURCE_ORIGIN, f.storage);
  const opener = peer();
  s.hostWindow.opener = opener;
  const sourceStop = servePreferenceTransfer({ hostWindow: s.hostWindow, getStorage: () => { throw new Error('secret credential in browser error'); } });
  s.emit(transferMessage('request', nonce), TRANSFER_TARGET_ORIGIN, opener);
  assert.equal(opener.sent.at(-1).data.code, 'storage');
  assert.ok(!JSON.stringify(opener.sent).includes('secret credential'));
  sourceStop();
  assert.equal(s.listeners.size + s.timeouts.size, 0);
});

test('protocol cannot be started on preview or other origins, nor a source without opener', () => {
  const f = storageFixture();
  const w = windowFixture('https://untrusted.invalid', f.storage);
  const states = [];
  startPreferenceTransfer({ hostWindow: w.hostWindow, onStatus: (value) => states.push(value) });
  servePreferenceTransfer({ hostWindow: w.hostWindow, onStatus: (value) => states.push(value) });
  const s = windowFixture(TRANSFER_SOURCE_ORIGIN, f.storage);
  servePreferenceTransfer({ hostWindow: s.hostWindow, onStatus: (value) => states.push(value) });
  assert.deepEqual(states.map((state) => state.code), ['wrong_origin', 'wrong_origin', 'no_opener']);
  assert.equal(w.opened.length, 0);
  assert.equal(f.reads.length, 0);
});
