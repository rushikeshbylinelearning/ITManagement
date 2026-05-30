# Asset QR Scanner

## Backend (public API)

Routes (no login cookie required):

- `GET /api/scanner/health`
- `GET /api/scanner/resolve?q=<scanned text or URL>`
- `GET /api/scanner/systems/:mongoId`
- `GET /api/scanner/by-code/:systemId>`

Optional env vars in `.env`:

```env
# Where QR codes should point (standalone scanner URL)
SCANNER_URL=http://localhost:5180

# Optional API key (scanner sends X-Scanner-Key header)
SCANNER_API_KEY=

# Rate limit per IP per 15 minutes (default 120)
SCANNER_RATE_LIMIT_MAX=120
```

Restart the backend after changing these values.

## Standalone app (mobile)

```bash
cd scanner
npm install
npm run dev
```

Open http://localhost:5180 (use `--host` / LAN IP on a phone).

Production: `npm run build` and host `scanner/dist`. Set `VITE_API_BASE_URL` to your API, e.g. `https://itmanagement.bylinelms.com/api`.

## Main portal

Public route: `/scanner` (no layout/login).

Regenerate existing asset QR codes so labels use the new scanner URLs.
