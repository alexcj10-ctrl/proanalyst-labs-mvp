export const TRANSFER_SOURCE_ORIGIN = 'https://proanalyst-labs-mvp.vercel.app';
export const TRANSFER_TARGET_ORIGIN = 'https://proanalyst-tactics.vercel.app';
export const TRANSFER_HASH = '#trasferisci-preferenze';
export const HISTORY_KEY = 'proanalyst_history_v11';
export const FAVORITES_KEY = 'proanalyst_favorites_v11';
export const MAX_TRANSFER_BYTES = 256 * 1024;
export const MAX_HISTORY = 24;
export const MAX_FAVORITES = 1000;
const VERSION = 1;
const PREFIX = 'proanalyst.preferences.';
const phases = ['build_up', 'progression', 'creation', 'finishing', 'defensive_org', 'transition'];
const variants = ['A', 'B', 'FA'];
const codes = ['invalid_data', 'storage', 'storage_partial', 'timeout', 'closed', 'popup_blocked', 'wrong_origin', 'no_opener'];
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const fieldsAre = (value, fields) => plain(value) && Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
const isNonce = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isId = (value) => typeof value === 'string' && value.length <= 160 &&
  (/^(?:build_up|progression|creation|finishing|defensive_org|transition)\|[1-5](?:-[1-5]){1,4}\|[1-5](?:-[1-5]){1,4}\|(?:A|B|FA)$/.test(value) ||
    /^custom-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value));
const isFormation = (value) => typeof value === 'string' && /^[1-5](?:-[1-5]){1,4}$/.test(value) &&
  value.split('-').reduce((sum, count) => sum + Number(count), 0) === 10;

function boundedJson(value) {
  let serialized;
  try { serialized = JSON.stringify(value); } catch { fail('invalid_data'); }
  if (typeof serialized !== 'string' || new TextEncoder().encode(serialized).byteLength > MAX_TRANSFER_BYTES) fail('invalid_data');
  return serialized;
}

function safeText(value, limit) {
  if (typeof value !== 'string' || value.length > limit || [...value].some((char) => char.charCodeAt(0) < 32 && !['\t', '\n', '\r'].includes(char))) fail('invalid_data');
  return value;
}

function historyEntry(value) {
  if (!plain(value) || !isId(value.scenario_id) || !phases.includes(value.phase) ||
      !variants.includes(value.variant) || !isFormation(value.own) || !isFormation(value.opp) ||
      typeof value.created_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.created_at) ||
      !Number.isFinite(Date.parse(value.created_at)) || new Date(value.created_at).toISOString() !== value.created_at) fail('invalid_data');
  // Rebuild an explicit allowlist. Extra fields (including roles, credentials,
  // URLs or tactical snapshots) are neither retained nor sent to another origin.
  return {
    scenario_id: value.scenario_id, phase: value.phase,
    phase_label: safeText(value.phase_label, 80), own: value.own, opp: value.opp,
    variant: value.variant, label: safeText(value.label, 80), title: safeText(value.title, 160),
    objective: safeText(value.objective, 2000), created_at: value.created_at,
  };
}

function deduplicate(items, key, max) {
  const seen = new Set();
  return items.filter((item) => {
    const id = key(item);
    if (seen.has(id) || seen.size >= max) return false;
    seen.add(id);
    return true;
  });
}

export function normalizePreferences(value) {
  boundedJson(value);
  if (!fieldsAre(value, ['history', 'favorites']) || !Array.isArray(value.history) || !Array.isArray(value.favorites) ||
      value.history.length > MAX_HISTORY || value.favorites.length > MAX_FAVORITES) fail('invalid_data');
  const history = value.history.map(historyEntry);
  if (value.favorites.some((item) => !isId(item))) fail('invalid_data');
  return {
    history: deduplicate(history, (item) => item.scenario_id, MAX_HISTORY),
    favorites: deduplicate(value.favorites, (item) => item, MAX_FAVORITES),
  };
}

function parseStored(raw) {
  if (raw === null) return [];
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > MAX_TRANSFER_BYTES) fail('invalid_data');
  try { return JSON.parse(raw); } catch { fail('invalid_data'); }
}

function readSnapshot(storage) {
  let historyRaw;
  let favoritesRaw;
  try {
    historyRaw = storage.getItem(HISTORY_KEY);
    favoritesRaw = storage.getItem(FAVORITES_KEY);
  } catch { fail('storage'); }
  return {
    historyRaw, favoritesRaw,
    preferences: normalizePreferences({ history: parseStored(historyRaw), favorites: parseStored(favoritesRaw) }),
  };
}

export function readPreferences(storage) {
  return readSnapshot(storage).preferences;
}

export function mergePreferences(existing, incoming) {
  const local = normalizePreferences(existing);
  const imported = normalizePreferences(incoming);
  // Keep the target's existing entries first. Retrying cannot replace their
  // metadata, remove favorites or evict the user's current 24 recent analyses.
  const history = deduplicate([...local.history, ...imported.history], (item) => item.scenario_id, MAX_HISTORY);
  const favorites = deduplicate([...local.favorites, ...imported.favorites], (item) => item, MAX_FAVORITES);
  return {
    history, favorites,
    importedHistory: history.length - local.history.length,
    importedFavorites: favorites.length - local.favorites.length,
    sourceHistory: imported.history.length,
    sourceFavorites: imported.favorites.length,
  };
}

export function writeMergedPreferences(storage, incoming) {
  const snapshot = readSnapshot(storage);
  const merged = mergePreferences(snapshot.preferences, incoming);
  const historyRaw = JSON.stringify(merged.history);
  const favoritesRaw = JSON.stringify(merged.favorites);
  try {
    storage.setItem(HISTORY_KEY, historyRaw);
    storage.setItem(FAVORITES_KEY, favoritesRaw);
    if (storage.getItem(HISTORY_KEY) !== historyRaw || storage.getItem(FAVORITES_KEY) !== favoritesRaw) fail('storage');
  } catch {
    // localStorage has no transactions. Restore both exact prior values after
    // a partial write, and report a separate honest error if rollback also fails.
    let restored = true;
    for (const [key, raw] of [[HISTORY_KEY, snapshot.historyRaw], [FAVORITES_KEY, snapshot.favoritesRaw]]) {
      try {
        if (storage.getItem(key) !== raw) {
          if (raw === null) storage.removeItem(key);
          else storage.setItem(key, raw);
        }
        if (storage.getItem(key) !== raw) restored = false;
      } catch { restored = false; }
    }
    fail(restored ? 'storage' : 'storage_partial');
  }
  return merged;
}

export function isTransferSourceLocation(location) {
  return location?.origin === TRANSFER_SOURCE_ORIGIN && location.hash === TRANSFER_HASH;
}

export function legacyHomepageDestination(location) {
  if (location?.origin === TRANSFER_SOURCE_ORIGIN && location.pathname === '/' && !isTransferSourceLocation(location)) {
    return 'https://proanalyst-labs.vercel.app/';
  }
  return null;
}

export function createTransferNonce(crypto = globalThis.crypto) {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function transferMessage(type, nonce, payload) {
  const message = { type: `${PREFIX}${type}`, version: VERSION };
  if (type !== 'ready') message.nonce = nonce;
  if (type === 'data') message.payload = normalizePreferences(payload);
  if (type === 'error') message.code = payload;
  return message;
}

export function isTransferMessage(event, { origin, source, nonce, types }) {
  if (!source || event.origin !== origin || event.source !== source) return false;
  const message = event.data;
  if (!plain(message) || message.version !== VERSION || typeof message.type !== 'string') return false;
  const type = message.type.startsWith(PREFIX) ? message.type.slice(PREFIX.length) : '';
  if (!types.includes(type)) return false;
  const fields = type === 'ready' ? ['type', 'version'] : ['type', 'version', 'nonce'];
  if (type === 'data') fields.push('payload');
  if (type === 'error') fields.push('code');
  if (!fieldsAre(message, fields) || (type !== 'ready' && (!isNonce(message.nonce) || (nonce !== undefined && message.nonce !== nonce)))) return false;
  if (type === 'error' && !codes.includes(message.code)) return false;
  try {
    boundedJson(message);
    if (type === 'data') normalizePreferences(message.payload);
  } catch { return false; }
  return true;
}

// Browser protocol is injectable for tests. The only cross-origin channel is
// postMessage; there is no API call and no cookie, session or token transfer.
export function startPreferenceTransfer({ hostWindow = window, getStorage = () => hostWindow.localStorage,
  onImported = () => {}, onStatus = () => {}, timeoutMs = 45000 } = {}) {
  if (hostWindow.location.origin !== TRANSFER_TARGET_ORIGIN) {
    onStatus({ state: 'error', code: 'wrong_origin' });
    return () => {};
  }
  let popup;
  let timer;
  let closedTimer;
  let finished = false;
  const nonce = createTransferNonce(hostWindow.crypto);
  const cleanup = () => {
    finished = true;
    hostWindow.removeEventListener('message', receive);
    hostWindow.clearTimeout(timer);
    hostWindow.clearInterval(closedTimer);
    try { if (popup && !popup.closed) popup.close(); } catch { /* The browser can sever a popup handle. */ }
  };
  const finishError = (code) => {
    if (finished) return;
    cleanup();
    onStatus({ state: 'error', code });
  };
  const request = () => popup.postMessage(transferMessage('request', nonce), TRANSFER_SOURCE_ORIGIN);
  function receive(event) {
    if (finished || !isTransferMessage(event, { origin: TRANSFER_SOURCE_ORIGIN, source: popup, nonce, types: ['ready', 'data', 'error'] })) return;
    if (event.data.type === `${PREFIX}ready`) { request(); return; }
    if (event.data.type === `${PREFIX}error`) { finishError(event.data.code); return; }
    let result;
    try { result = writeMergedPreferences(getStorage(), event.data.payload); }
    catch (error) { finishError(codes.includes(error.code) ? error.code : 'storage'); return; }
    // Acknowledgment is sent only after both target values were persisted and
    // read back. The source never interprets an unconfirmed write as success.
    try { popup.postMessage(transferMessage('ack', nonce), TRANSFER_SOURCE_ORIGIN); } catch { /* Data is already verified locally. */ }
    cleanup();
    onStatus({ state: 'done', ...result });
    onImported(result);
  }
  hostWindow.addEventListener('message', receive);
  try {
    popup = hostWindow.open(`${TRANSFER_SOURCE_ORIGIN}/${TRANSFER_HASH}`, '_blank', 'popup=yes,width=520,height=560');
  } catch { finishError('popup_blocked'); return cleanup; }
  if (!popup) { finishError('popup_blocked'); return cleanup; }
  onStatus({ state: 'waiting' });
  timer = hostWindow.setTimeout(() => finishError('timeout'), timeoutMs);
  closedTimer = hostWindow.setInterval(() => { if (popup.closed) finishError('closed'); }, 500);
  return cleanup;
}

export function servePreferenceTransfer({ hostWindow = window, getStorage = () => hostWindow.localStorage,
  onStatus = () => {}, timeoutMs = 45000 } = {}) {
  if (!isTransferSourceLocation(hostWindow.location)) {
    onStatus({ state: 'error', code: 'wrong_origin' });
    return () => {};
  }
  const opener = hostWindow.opener;
  if (!opener) {
    onStatus({ state: 'error', code: 'no_opener' });
    return () => {};
  }
  let nonce;
  let preferences;
  let finished = false;
  let timer;
  const cleanup = () => {
    finished = true;
    hostWindow.removeEventListener('message', receive);
    hostWindow.clearTimeout(timer);
  };
  const send = (type, payload) => opener.postMessage(transferMessage(type, nonce, payload), TRANSFER_TARGET_ORIGIN);
  function receive(event) {
    if (finished || hostWindow.opener !== opener || !isTransferMessage(event, {
      origin: TRANSFER_TARGET_ORIGIN, source: opener, nonce, types: ['request', 'ack'],
    })) return;
    if (event.data.type === `${PREFIX}ack`) {
      if (!nonce || !preferences) return;
      cleanup();
      onStatus({ state: 'done' });
      hostWindow.close();
      return;
    }
    nonce = event.data.nonce;
    try {
      preferences ||= readPreferences(getStorage());
      send('data', preferences);
      onStatus({ state: 'waiting_ack' });
    } catch (error) {
      const code = codes.includes(error.code) ? error.code : 'storage';
      send('error', code);
      cleanup();
      onStatus({ state: 'error', code });
    }
  }
  hostWindow.addEventListener('message', receive);
  timer = hostWindow.setTimeout(() => {
    cleanup();
    onStatus({ state: 'error', code: 'timeout' });
  }, timeoutMs);
  opener.postMessage(transferMessage('ready'), TRANSFER_TARGET_ORIGIN);
  return cleanup;
}
