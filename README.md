# Kwargana Biz Enterprise — Admin & Offline POS (`kbiz-admin`)

Owner and staff management portal for Kwargana Biz Enterprise, including the code-split, installable offline-first Counter POS PWA at `/pos`.

- **Backend repository:** https://github.com/MalamNasir01/kbiz-Backend
- **Website repository:** https://github.com/MalamNasir01/kbiz-web

## Stack

- React 19, TypeScript, Vite, React Router DOM
- CSS Modules sharing the exact brand palette and typography tokens as `kbiz-web`
- Offline POS PWA (`/pos`) with Service Worker (`public/sw.js`) and IndexedDB (`idb`) — zero cost/profit data stored on device
- Generated OpenAPI TypeScript client (`openapi-typescript` + `openapi-fetch`)
- Vitest & Playwright

## Quick Start (Local Development)

1. Start `kbiz-Backend` on `http://localhost:8000` (see `kbiz-Backend/README.md`).
2. Install and run the admin app (Vite automatically proxies `/api/*` to `http://localhost:8000`):
   ```bash
   cp .env.example .env
   npm install
   npm run dev
   ```
   - Admin Portal: http://localhost:5174
   - Offline POS PWA: http://localhost:5174/pos

## OpenAPI Client Sync

Whenever `kbiz-Backend/openapi/schema.yaml` changes (cloned side-by-side in `../kbiz-Backend`):
```bash
npm run api:sync    # Copies schema & regenerates src/api/schema.d.ts
npm run api:check   # Verifies generated client matches schema (enforced in CI)
```

## Quality Checks & Tests

```bash
npm run lint
npm run typecheck
npm run test        # Vitest unit tests
npm run api:check   # OpenAPI drift check
npm run build       # Production Vite build (POS isolated in its own chunk)
npm run test:e2e    # Playwright E2E including offline POS sync (requires live backend)
```
