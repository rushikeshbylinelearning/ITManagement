# Byline IT Management System

Enterprise-grade MERN stack application for IT asset management, ticket tracking, and system allocation.

## Project Structure

```
it-management-app/
├── ecosystem.config.js      # PM2 process manager config
├── backend/                 # Express + MongoDB API (port 5001)
├── frontend/                # React 19 + Vite main portal (dev port 5174)
└── scanner/                 # Standalone React PWA for QR asset lookup
```

## Tech Stack

### Backend
- **Runtime:** Node.js + Express 4
- **Database:** MongoDB + Mongoose 7
- **Real-time:** Socket.io 4
- **Auth:** JWT + RS256 JWKS SSO integration
- **Security:** helmet, express-rate-limit, express-mongo-sanitize, hpp
- **File Handling:** multer, qrcode generation
- **Data Export:** csv-parser, json2csv, xlsx

### Frontend
- **Framework:** React 19 + React Router 7
- **Build:** Vite 6 + Tailwind CSS 4
- **UI:** Custom design system with Byline branding
- **Real-time:** Socket.io client
- **Charts:** recharts, react-countup
- **Drag-and-Drop:** @hello-pangea/dnd (Kanban board)
- **Icons:** lucide-react
- **QR:** html5-qrcode

### Scanner PWA
- **Framework:** React 19 + Vite 6
- **PWA:** vite-plugin-pwa with Workbox
- **QR Scanning:** html5-qrcode
- **Deployment:** Standalone or embedded

## Environment Setup

### Backend (.env)
```bash
MONGO_URI=<mongodb connection string>
JWT_SECRET=<secret>
PORT=5001
NODE_ENV=production

# Frontend URLs
FRONTEND_URL=https://itmanagement.bylinelms.com
SCANNER_URL=https://itmanagement.bylinelms.com/scanner

# Optional scanner API security
SCANNER_API_KEY=
SCANNER_RATE_LIMIT_MAX=200

# SSO Configuration (RS256 JWKS)
SSO_JWKS_URL=https://sso.bylinelms.com/.well-known/jwks.json
SSO_ISSUER=sso-portal
SSO_AUDIENCE=sso-apps
SSO_AUTO_PROVISION=true
SSO_SECRET=<must match SSO portal>
```

### Frontend
Uses environment-aware backend URL:
- Dev: `http://localhost:5001/api`
- Prod: `https://itmanagement.bylinelms.com/api`

### Scanner (.env)
```bash
# Leave blank in dev (uses Vite proxy)
VITE_API_BASE_URL=
# Production:
VITE_API_BASE_URL=https://itmanagement.bylinelms.com/api
VITE_SCANNER_API_KEY=
```

## Installation

```bash
# Install all dependencies
npm run install:all

# Or individually:
cd backend && npm install
cd frontend && npm install
cd scanner && npm install
```

## Development

```bash
# Terminal 1 - Backend API
npm run dev:backend

# Terminal 2 - Frontend
npm run dev:frontend

# Terminal 3 - Scanner (optional)
npm run dev:scanner
```

Access:
- Frontend: http://localhost:5174
- Backend API: http://localhost:5001/api
- Scanner: http://localhost:5173

## Production Deployment

### Build Frontend & Scanner
```bash
npm run build:frontend
npm run build:scanner
```

### Start Backend with PM2
```bash
npm run start:prod
pm2 save
```

### Apache Configuration
The frontend `.htaccess` reverse-proxies these paths to Node:
- `/api/*` → http://127.0.0.1:5001/api/*
- `/uploads/*` → http://127.0.0.1:5001/uploads/*
- `/socket.io/*` → ws://127.0.0.1:5001/socket.io/*

All other requests fall back to `index.html` for SPA routing.

### Verify PM2 Status
```bash
pm2 list
pm2 logs it-management-backend
npm run logs
```

## Domain Configuration

- **Production:** https://itmanagement.bylinelms.com
- **Scanner (embedded):** https://itmanagement.bylinelms.com/scanner
- **Scanner (standalone, optional):** https://scanner.itmanagement.bylinelms.com

## Key Features

- **Dashboard:** Real-time KPI cards, charts, announcements
- **Asset Management:** QR code generation, system tracking, allocation history
- **Ticket System:** List view + drag-and-drop Kanban board with live updates
- **Inventory:** Multi-category inventory (IT, HR, Robotics) with CSV import/export
- **User Management:** Role-based access control, SSO integration
- **Scanner PWA:** Mobile-first QR/manual asset lookup, installable as app
- **Tea Break Enforcement:** Shift-policy-driven break tracking
- **Audit Trails:** Comprehensive system and SSO audit logging

## Architecture Notes

- **Single PM2 Process:** Only the Express backend runs under PM2. Frontend and scanner are static builds served by Apache.
- **Shared CORS:** All three apps share the same CORS policy to allow cross-origin Socket.io and API calls.
- **Reverse Proxy:** Apache handles SSL termination and proxies `/api`, `/uploads`, and WebSocket traffic to the Node backend.
- **Real-time Updates:** Socket.io provides live dashboard stats and ticket board synchronization.

## Security

- JWT-based authentication with httpOnly cookies
- RS256 JWKS-based SSO verification for cross-portal auth
- Input sanitization (express-mongo-sanitize, hpp)
- Rate limiting on public endpoints
- Helmet CSP headers
- Audit logging for sensitive operations

## License

UNLICENSED - Internal Byline LMS tool
