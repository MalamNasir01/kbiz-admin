# Kwargana Biz Enterprise — Admin & Offline POS (`kbiz-admin`)

Owner and staff administration web application plus installable offline-first POS PWA (`/pos`) for Kwargana Biz Enterprise.

## Quick Start (Local)

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5174` (Admin) or `http://localhost:5174/pos` (POS). Ensure `kbiz-Backend` is running at `http://localhost:8000`.

## OpenAPI Client Sync

API types in `src/api/schema.d.ts` are generated from `openapi/schema.yaml` and must never be edited by hand.

```bash
npm run api:sync
npm run api:check
```

## Checks & Build

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
