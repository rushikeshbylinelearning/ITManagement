import React, { useEffect, useState } from 'react';

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export default function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('pwa-install-dismissed') === '1'
  );
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (dismissed || isStandalone()) return null;

  const dismiss = () => {
    sessionStorage.setItem('pwa-install-dismissed', '1');
    setDismissed(true);
    setShowIosHint(false);
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      dismiss();
      return;
    }
    if (isIos()) {
      setShowIosHint(true);
    }
  };

  if (showIosHint) {
    return (
      <div className="pwa-banner pwa-banner--ios" role="dialog" aria-label="Install app">
        <p className="pwa-banner__text">
          Tap <strong>Share</strong> then <strong>Add to Home Screen</strong> to install this app.
        </p>
        <button type="button" className="pwa-banner__btn" onClick={dismiss}>
          Got it
        </button>
      </div>
    );
  }

  if (!deferredPrompt && !isIos()) return null;

  return (
    <div className="pwa-banner" role="complementary">
      <div className="pwa-banner__copy">
        <span className="pwa-banner__title">Install Scanner</span>
        <span className="pwa-banner__text">Add to your home screen for quick access</span>
      </div>
      <div className="pwa-banner__actions">
        <button type="button" className="pwa-banner__btn pwa-banner__btn--primary" onClick={handleInstall}>
          Install
        </button>
        <button type="button" className="pwa-banner__btn pwa-banner__btn--ghost" onClick={dismiss} aria-label="Dismiss">
          ×
        </button>
      </div>
    </div>
  );
}
