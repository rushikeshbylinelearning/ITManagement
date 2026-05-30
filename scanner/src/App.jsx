import React, { useCallback, useEffect, useState } from 'react';
import QrScanner from './components/QrScanner';
import SystemDetailsView from './components/SystemDetailsView';
import ManualLookupSheet from './components/ManualLookupSheet';
import InstallBanner from './components/InstallBanner';
import { resolveScanPayload, fetchSystemById } from './api';
import './styles/scanner.css';

function getIdFromUrl() {
  return new URLSearchParams(window.location.search).get('id');
}

export default function App({ embedded = false }) {
  const [asset, setAsset] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showScanner, setShowScanner] = useState(true);
  const view = asset && !loading ? 'details' : 'scan';

  const loadAsset = useCallback(
    async (lookup) => {
      setLoading(true);
      setError(null);
      try {
        let data;
        if (typeof lookup === 'object' && lookup?.id) {
          data = await fetchSystemById(lookup.id);
        } else if (/^[a-f0-9]{24}$/i.test(String(lookup))) {
          data = await fetchSystemById(lookup);
        } else {
          data = await resolveScanPayload(String(lookup));
        }
        setAsset(data);
        setShowScanner(false);
        if (!embedded) {
          const url = new URL(window.location.href);
          url.searchParams.set('id', data.id);
          window.history.replaceState({}, '', url);
        }
      } catch (err) {
        setError(err.message || 'Could not load asset.');
        setAsset(null);
      } finally {
        setLoading(false);
      }
    },
    [embedded]
  );

  const handleScan = useCallback((text) => loadAsset(text), [loadAsset]);

  const handleScanAgain = useCallback(() => {
    setAsset(null);
    setError(null);
    setShowScanner(true);
    if (!embedded) {
      const url = new URL(window.location.href);
      url.searchParams.delete('id');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, [embedded]);

  useEffect(() => {
    const id = getIdFromUrl();
    if (id) loadAsset(id);
  }, [loadAsset]);

  return (
    <div
      className={`scan-app scan-app--${view}${embedded ? ' scan-app--embedded' : ''}`}
    >
      {!embedded ? <InstallBanner /> : null}

      <header className="scan-topbar">
        <div className="scan-topbar__brand">
          <img src="/icons/icon.svg" alt="" className="scan-topbar__logo" width={32} height={32} />
          <div>
            <h1 className="scan-topbar__title">Asset Scanner</h1>
            {view === 'scan' ? (
              <p className="scan-topbar__sub">Scan QR to view details</p>
            ) : (
              <p className="scan-topbar__sub">{asset?.systemId}</p>
            )}
          </div>
        </div>
        {view === 'details' ? (
          <button type="button" className="scan-topbar__action" onClick={handleScanAgain}>
            Scan
          </button>
        ) : null}
      </header>

      <main className="scan-main">
        {loading ? (
          <div className="scan-status" role="status">
            <div className="scan-spinner" aria-hidden />
            <p>Loading asset…</p>
          </div>
        ) : null}

        {error ? (
          <div className="scan-alert" role="alert">
            <p>{error}</p>
            <button type="button" className="scan-btn scan-btn--primary" onClick={handleScanAgain}>
              Back to scanner
            </button>
          </div>
        ) : null}

        {asset && !loading ? <SystemDetailsView asset={asset} onScanAgain={handleScanAgain} /> : null}

        {!asset && !loading && showScanner ? (
          <div className="scan-stage">
            <QrScanner onScan={handleScan} paused={loading} />
            <ManualLookupSheet onSubmit={loadAsset} disabled={loading} />
          </div>
        ) : null}
      </main>
    </div>
  );
}
