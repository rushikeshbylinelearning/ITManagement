function getApiBase() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured) return configured.replace(/\/$/, '');
  return '/api';
}

function getScannerHeaders() {
  const key = import.meta.env.VITE_SCANNER_API_KEY;
  if (!key) return {};
  return { 'X-Scanner-Key': key };
}

export async function resolveScanPayload(rawText) {
  const base = getApiBase();
  const params = new URLSearchParams({ q: rawText });
  const res = await fetch(`${base}/scanner/resolve?${params}`, {
    headers: { Accept: 'application/json', ...getScannerHeaders() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Asset not found.');
  }
  return data;
}

export async function fetchSystemById(id) {
  const base = getApiBase();
  const res = await fetch(`${base}/scanner/systems/${id}`, {
    headers: { Accept: 'application/json', ...getScannerHeaders() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Asset not found.');
  }
  return data;
}

export async function checkScannerHealth() {
  const base = getApiBase();
  const res = await fetch(`${base}/scanner/health`, {
    headers: getScannerHeaders(),
  });
  return res.ok;
}
