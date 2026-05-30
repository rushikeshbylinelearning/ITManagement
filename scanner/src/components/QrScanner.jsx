import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

const SCANNER_REGION_ID = 'qr-reader-region';

const SCAN_CONFIG = {
  fps: 12,
  qrbox: (viewfinderWidth, viewfinderHeight) => {
    const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
    const size = Math.floor(minEdge * 0.78);
    return { width: size, height: size };
  },
  aspectRatio: 1,
};

function friendlyCameraError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  if (msg.includes('not found') || msg.includes('notfound')) {
    return 'No camera available. Use manual lookup below or open on a phone with a camera.';
  }
  if (msg.includes('permission') || msg.includes('notallowed')) {
    return 'Camera permission denied. Allow camera access in browser settings.';
  }
  if (msg.includes('in use') || msg.includes('notreadable')) {
    return 'Camera is in use by another app. Close it and try again.';
  }
  return err?.message || 'Could not start camera.';
}

async function startWithCameraFallback(html5Qr, onDecode) {
  const attempts = [
    { facingMode: 'environment' },
    { facingMode: 'user' },
  ];

  let cameras = [];
  try {
    cameras = await Html5Qrcode.getCameras();
  } catch {
    cameras = [];
  }

  if (cameras.length) {
    const preferred = [
      ...cameras.filter((c) => /back|rear|environment/i.test(c.label)),
      ...cameras.filter((c) => !/front|user|face/i.test(c.label)),
      ...cameras,
    ];
    const seen = new Set();
    for (const cam of preferred) {
      if (!seen.has(cam.id)) {
        seen.add(cam.id);
        attempts.push(cam.id);
      }
    }
  }

  let lastError;
  for (const camera of attempts) {
    try {
      await html5Qr.start(camera, SCAN_CONFIG, onDecode, () => {});
      return;
    } catch (err) {
      lastError = err;
      if (html5Qr.isScanning) {
        try {
          const stopped = html5Qr.stop();
          if (stopped?.then) await stopped;
        } catch {
          /* ignore */
        }
      }
    }
  }

  throw lastError || new Error('No camera available');
}

export default function QrScanner({ onScan, onError, paused = false }) {
  const scannerRef = useRef(null);
  const [starting, setStarting] = useState(true);
  const [cameraError, setCameraError] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const lastScanRef = useRef('');

  const handleScan = useCallback(
    (decodedText) => {
      if (paused || !decodedText) return;
      if (lastScanRef.current === decodedText) return;
      lastScanRef.current = decodedText;
      onScan(decodedText);
      setTimeout(() => {
        lastScanRef.current = '';
      }, 2500);
    },
    [onScan, paused]
  );

  useEffect(() => {
    let active = true;
    const html5Qr = new Html5Qrcode(SCANNER_REGION_ID, { verbose: false });
    scannerRef.current = html5Qr;

    startWithCameraFallback(html5Qr, handleScan)
      .then(() => {
        if (active) {
          setStarting(false);
          setCameraError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = friendlyCameraError(err);
        setCameraError(msg);
        setStarting(false);
        onError?.(msg);
      });

    return () => {
      active = false;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (!instance) return;

      const clearScanner = () => {
        try {
          instance.clear();
        } catch {
          /* ignore */
        }
      };

      if (instance.isScanning) {
        const stopped = instance.stop();
        if (stopped && typeof stopped.then === 'function') {
          stopped.catch(() => {}).finally(clearScanner);
        } else {
          clearScanner();
        }
      } else {
        clearScanner();
      }
    };
  }, [handleScan, onError]);

  useEffect(() => {
    const instance = scannerRef.current;
    if (!instance?.isScanning) return;
    if (paused) instance.pause(true);
    else instance.resume();
  }, [paused]);

  const toggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance?.isScanning) return;
    try {
      await instance.applyVideoConstraints({
        advanced: [{ torch: !torchOn }],
      });
      setTorchOn((v) => !v);
    } catch {
      /* torch not supported */
    }
  };

  return (
    <div className="qr-scanner">
      <div className="qr-scanner__frame" aria-hidden>
        <span className="qr-scanner__corner qr-scanner__corner--tl" />
        <span className="qr-scanner__corner qr-scanner__corner--tr" />
        <span className="qr-scanner__corner qr-scanner__corner--bl" />
        <span className="qr-scanner__corner qr-scanner__corner--br" />
      </div>

      <div
        id={SCANNER_REGION_ID}
        className={`qr-scanner__viewport${paused ? ' qr-scanner__viewport--paused' : ''}`}
        aria-label="QR code camera viewfinder"
      />

      {starting && !cameraError ? (
        <div className="qr-scanner__overlay">
          <div className="scan-spinner scan-spinner--light" aria-hidden />
          <p>Starting camera…</p>
        </div>
      ) : null}

      {cameraError ? (
        <div className="qr-scanner__overlay qr-scanner__overlay--error" role="alert">
          <span className="qr-scanner__error-icon" aria-hidden>📷</span>
          <p>{cameraError}</p>
        </div>
      ) : (
        <p className="qr-scanner__hint">Align QR code inside the frame</p>
      )}

      {!cameraError && !starting ? (
        <button
          type="button"
          className="qr-scanner__torch"
          onClick={toggleTorch}
          aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
        >
          {torchOn ? '🔦 On' : '🔦'}
        </button>
      ) : null}
    </div>
  );
}
