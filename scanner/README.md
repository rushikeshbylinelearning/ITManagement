# IT Asset Scanner (PWA)

Mobile-first **Progressive Web App** for scanning asset QR codes. Uses only `/api/scanner` and can be installed on a phone home screen.

## Development

1. Start the backend (port 5001).
2. Run the scanner:

```bash
cd scanner
npm install
npm run dev
```

Open **http://localhost:5180** on your phone (same Wi‑Fi). Allow camera permission when prompted.

## Install as PWA (phone)

1. Deploy the built app over **HTTPS** (required for camera + install).
2. Open the scanner URL in Chrome (Android) or Safari (iOS).
3. **Android:** tap *Install* in the banner, or browser menu → *Install app*.
4. **iOS:** Share → *Add to Home Screen*.

## Production build

```bash
cd scanner
npm run build
```

Host everything in `scanner/dist` (e.g. `https://scanner.itmanagement.bylinelms.com`).

Set in `scanner/.env` before build:

```env
VITE_API_BASE_URL=https://itmanagement.bylinelms.com/api
```

Update `SCANNER_URL` in `backend/.env` to match your hosted scanner URL, then regenerate asset QR codes.

## Features

- Full-screen camera viewfinder with scan frame
- Bottom sheet for manual system ID lookup
- Offline shell (service worker); asset data requires network
- Camera fallback (rear → front → all devices)
- Optional torch on supported phones
