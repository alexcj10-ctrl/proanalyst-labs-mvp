import { useEffect, useRef, useState } from 'react';
import { startPreferenceTransfer, servePreferenceTransfer, TRANSFER_TARGET_ORIGIN } from '../preferences-transfer.js';
import copy from '../i18n/transfer.it.json';
import { BRAND } from '../brand.js';
import './PreferenceTransfer.css';

function statusText(status) {
  if (status.state === 'error') return copy.errors[status.code] || copy.errors.storage;
  if (status.state === 'waiting') return copy.waiting;
  if (status.state === 'done') {
    if (!status.sourceHistory && !status.sourceFavorites) return copy.empty;
    if (!status.importedHistory && !status.importedFavorites) return copy.unchanged;
    return copy.success.replace('{history}', status.importedHistory).replace('{favorites}', status.importedFavorites);
  }
  return '';
}

export default function PreferenceTransfer({ onImported }) {
  const [status, setStatus] = useState({ state: 'idle' });
  const cancel = useRef(() => {});
  useEffect(() => () => cancel.current(), []);
  if (window.location.origin !== TRANSFER_TARGET_ORIGIN) return null;
  const start = () => {
    cancel.current();
    try { cancel.current = startPreferenceTransfer({ onImported, onStatus: setStatus }); }
    catch { setStatus({ state: 'error', code: 'storage' }); }
  };
  return (
    <section className="preferenceTransfer" aria-label={copy.title}>
      <div><h3>{copy.title}</h3><p>{copy.description}</p></div>
      <button type="button" className="preferenceTransferButton" disabled={status.state === 'waiting'} onClick={start}>{copy.action}</button>
      {status.state !== 'idle' && <p className={`preferenceTransferStatus ${status.state}`} role={status.state === 'error' ? 'alert' : 'status'}>{statusText(status)}</p>}
    </section>
  );
}

export function PreferenceTransferSource() {
  const [status, setStatus] = useState({ state: 'idle' });
  useEffect(() => servePreferenceTransfer({ onStatus: setStatus }), []);
  const message = status.state === 'error' ? copy.errors[status.code] || copy.errors.storage :
    status.state === 'done' ? copy.sourceDone : status.state === 'waiting_ack' ? copy.sourceSent : copy.sourceWaiting;
  return (
    <main className="preferenceTransferSource">
      <section className="preferenceTransferSourceCard">
        <img className="preferenceTransferMark" src={BRAND.logoSrc} alt={BRAND.logoAlt} />
        <h1>{copy.sourceTitle}</h1>
        <p>{copy.sourceDescription}</p>
        <p className={`preferenceTransferStatus ${status.state}`} role={status.state === 'error' ? 'alert' : 'status'}>{message}</p>
        <button type="button" className="preferenceTransferButton" onClick={() => window.close()}>{copy.close}</button>
      </section>
    </main>
  );
}
