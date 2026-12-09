# Dewats-Om

DEWATS / Greywater O&M Monitoring App. A PWA for every role (React frontend, coming next) with a Node.js API on Supabase.

- What to build: [PLAN.md](PLAN.md)
- UI rules: [.claude/DESIGN.md](.claude/DESIGN.md)

## Layout

```
backend/              Node.js API (@dewats/api)
  src/db/             Drizzle schema + SQL migrations (all tables in the `app` schema)
  seed/               Module taxonomy, task catalogue, playbooks, config defaults, demo data
  contracts/          Shared zod schemas and API route table (@dewats/contracts), also used by the frontend
frontend/             React PWA for every role (@dewats/web)
  public/reference/   20 reference pictures from the CDD O&M manual, named by library key
  src/ui/             Ember Studio components
  src/features/       auth (OTP + PIN), operator, staff, help (reference pictures, module guides)
docs/                 Architecture diagram from the design document
```

## Run the frontend

```sh
npm run dev        # http://localhost:5173
```

With no `VITE_API_URL` set, sign-in runs in demo mode: pick a demo role, the SMS code is `123456`, then set a PIN.

## Run the backend checks

Needs Node 22+. Tests run on PGlite (in-memory Postgres), so no database install is needed.

```sh
npm install
npm run typecheck
npm test
```

## Connect to Supabase

1. Copy `backend/.env.example` to `backend/.env` and fill in the Supabase connection string (Session pooler, port 5432) and keys.
2. `npm run db:migrate`: create the `app` schema and tables
3. `npm run db:seed`: load the catalogue and defaults (add `-- --demo` for sample users and two demo systems; never in production)

After changing `backend/src/db/schema.ts`, run `npm run db:generate` to create a new migration.
