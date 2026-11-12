# GhorLagbe

GhorLagbe is an apartment rental and property management platform for owners, managers, and tenants. This repository contains the React dashboard, Express API, and PostgreSQL schema described by the project ERD.

## Stack

- React + Vite + TypeScript
- Express + TypeScript
- PostgreSQL with `pg`
- npm workspaces

## Development

```bash
npm install
cp server/.env.example server/.env
npm run dev
```

The web app runs at `http://localhost:5173` and the API runs at `http://localhost:4000`.

To initialize PostgreSQL:

```bash
createdb ghorlagbe
npm run db:migrate
```

Set `DATABASE_URL` in `server/.env` when PostgreSQL is not using the default local connection.

## API

The API uses JSON and returns resources inside a `{ "data": ... }` envelope. List endpoints also return `pagination`.

- `GET /api/health` — API and database connection status
- `GET /api/dashboard/summary` — portfolio counts and current-month financial totals
- `GET|POST /api/users`, `GET|PATCH|DELETE /api/users/:id`
- `GET /api/roles`
- `GET|POST /api/buildings`, `GET|PATCH|DELETE /api/buildings/:id`
- `GET|POST /api/apartments`, `PATCH|DELETE /api/apartments/:id`
- `GET|POST|PATCH|DELETE /api/rental-agreements/:id`
- `GET|POST|PATCH|DELETE /api/owner-agreements/:id`
- `GET|POST|PATCH|DELETE /api/payments/:id`
- `GET|POST|PATCH|DELETE /api/payouts/:id`
- `GET|POST /api/manager-assignments`, `DELETE /api/manager-assignments/:id`

List queries support `limit` and `offset`; buildings support `search`, apartments support `buildingId` and `status`, users support `search` and `role`, and payments support `status` and `apartmentId`.

## Authentication and access levels

The public website uses `GET /api/apartments/public` and does not require an account. Authentication uses a seven-day JWT stored by the client in local storage.

- `Tenant`: register, browse available homes, and view tenant-level resources
- `Owner`: view portfolio and owner financial resources
- `Manager`: manage buildings, apartments, agreements, payments, and payouts
- `Admin`: full management access, user management, roles, and assignments

Auth endpoints:

- `POST /api/auth/register` — creates a Tenant or Owner account only
- `POST /api/auth/login` — returns a JWT and user profile
- `GET /api/auth/me` — returns the authenticated user

Only Admin users can create Admin, Manager, Tenant, or Owner accounts through
the protected user-management API. Managers are limited to assigned buildings
and apartments. Owners can access their owned apartments, agreements, and
payouts. Tenants can access their own rental agreements and payments. Admins
have unrestricted access.

Set `JWT_SECRET` in `server/.env` to a long random value. To promote a registered account to an administrator, run this SQL as the database owner:

```sql
UPDATE users
SET role_id = (SELECT role_id FROM roles WHERE name = 'Admin')
WHERE email = 'your-admin-email@example.com';
```

## Project structure

```text
client/src/
  components/        Reusable public, auth, apartment, and dashboard UI
  hooks/              React stateful behavior such as authentication
  lib/                Browser persistence helpers
  api.ts              Typed HTTP client and token injection
  types.ts            Shared client domain types
  App.tsx             Application-level view switching

server/src/
  config/             Environment configuration and validation
  db/                 PostgreSQL pool, schema, and migration
  middleware/         JWT authentication and role authorization
  types/              Server authentication types
  utils/              Request validation, pagination, and DB errors
  index.ts            Express composition and resource routes
```
