import { useState, useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Search, QrCode, Monitor, Package, CheckCircle, AlertCircle } from 'lucide-react';

const API_BASE_URL = import.meta.env.PROD
  ? window.location.origin
  : 'http://localhost:5001';

function App() {
  const [scanMode, setScanMode] = useState('qr'); // 'qr' or 'manual'
  const [manualInput, setManualInput] = useState('');
  const [scanner, setScanner] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (scanMode === 'qr' && !scanner) {
      initScanner();
    }
    return () => {
      if (scanner) {
        scanner.clear().catch(console.error);
      }
    };
  }, [scanMode]);

  const initScanner = () => {
    const html5QrCode = new Html5QrcodeScanner(
      'qr-reader',
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      },
      false
    );

    html5QrCode.render(onScanSuccess, onScanError);
    setScanner(html5QrCode);
  };

  const onScanSuccess = (decodedText) => {
    if (scanner) {
      scanner.clear().catch(console.error);
      setScanner(null);
    }
    lookupCode(decodedText);
  };

  const onScanError = () => {
    // Ignore scan errors (they happen continuously while scanning)
  };

  const lookupCode = async (code) => {
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/scanner/lookup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Lookup failed');
      }

      setResult(data);
    } catch (err) {
      setError(err.message || 'Failed to lookup code');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (manualInput.trim()) {
      lookupCode(manualInput.trim());
    }
  };

  const handleReset = () => {
    setResult(null);
    setError('');
    setManualInput('');
    if (scanMode === 'qr') {
      initScanner();
    }
  };

  return (
    <div className="h-full flex flex-col bg-gray-50">
      <header className="bg-primary-600 text-white p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-6 h-6" />
            <h1 className="text-xl font-bold">IT Scanner</h1>
          </div>
          <div className="text-xs">Byline</div>
        </div>
      </header>

      {!result && !loading && (
        <div className="p-4">
          <div className="flex gap-2 bg-white rounded-lg p-1 shadow">
            <button
              onClick={() => setScanMode('qr')}
              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors ${
                scanMode === 'qr'
                  ? 'bg-primary-600 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <QrCode className="w-5 h-5 inline mr-2" />
              Scan QR
            </button>
            <button
              onClick={() => {
                setScanMode('manual');
                if (scanner) {
                  scanner.clear().catch(console.error);
                  setScanner(null);
                }
              }}
              className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors ${
                scanMode === 'manual'
                  ? 'bg-primary-600 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Search className="w-5 h-5 inline mr-2" />
              Manual
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Looking up...</p>
            </div>
          </div>
        ) : result ? (
          <div className="fade-in">
            <ResultCard result={result} onReset={handleReset} />
          </div>
        ) : error ? (
          <div className="card p-6 text-center">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Error</h3>
            <p className="text-gray-600 mb-6">{error}</p>
            <button onClick={handleReset} className="btn btn-primary">
              Try Again
            </button>
          </div>
        ) : scanMode === 'qr' ? (
          <div className="card overflow-hidden">
            <div id="qr-reader"></div>
            <div className="p-4 text-center text-sm text-gray-600">
              Point your camera at a QR code
            </div>
          </div>
        ) : (
          <div className="card p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Enter Code Manually
            </h3>
            <form onSubmit={handleManualSearch} className="space-y-4">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Enter system ID or asset tag"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-600 focus:border-transparent"
                autoFocus
              />
              <button
                type="submit"
                className="w-full btn btn-primary"
                disabled={!manualInput.trim()}
              >
                <Search className="w-5 h-5 inline mr-2" />
                Search
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultCard({ result, onReset }) {
  const { type, data } = result;

  return (
    <div className="card p-6 fade-in">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-green-100 rounded-full mb-4">
          <CheckCircle className="w-12 h-12 text-green-600" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Found!</h2>
        <p className="text-sm text-gray-600">{type.toUpperCase()}</p>
      </div>

      <div className="space-y-4 mb-6">
        {type === 'system' && (
          <>
            <DetailRow label="System ID" value={data.systemId} />
            <DetailRow label="Name" value={data.name} />
            <DetailRow label="Status" value={data.status} />
            {data.assignedTo && (
              <DetailRow label="Assigned To" value={data.assignedTo.fullName} />
            )}
            {data.specifications && (
              <DetailRow label="Specifications" value={data.specifications} />
            )}
          </>
        )}

        {type === 'asset' && (
          <>
            <DetailRow label="Asset Tag" value={data.assetTag} />
            <DetailRow label="Name" value={data.name} />
            <DetailRow label="Category" value={data.category} />
            {data.assignedTo && (
              <DetailRow label="Assigned To" value={data.assignedTo.fullName} />
            )}
            {data.location && <DetailRow label="Location" value={data.location} />}
          </>
        )}

        {data.description && (
          <DetailRow label="Description" value={data.description} />
        )}

        <DetailRow
          label="Created"
          value={new Date(data.createdAt).toLocaleDateString()}
        />
      </div>

      <button onClick={onReset} className="w-full btn btn-primary">
        Scan Another
      </button>
    </div>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="flex justify-between items-start py-2 border-b border-gray-100">
      <span className="text-sm font-medium text-gray-600">{label}:</span>
      <span className="text-sm text-gray-900 text-right ml-4 flex-1">{value}</span>
    </div>
  );
}

export default App;
