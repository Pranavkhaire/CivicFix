# CivicFix — Smart Civic Issue Management

**Report. Track. Resolve. Transform Your City.**

CivicFix is a full-stack university demonstration application for reporting and tracking local infrastructure problems. The initial geographic demo uses Pune, Maharashtra, India. **This is not connected to the Pune Municipal Corporation.** All seeded incidents are **synthetic**; department routing is to accounts inside this application.

## Stack

Next.js App Router + React 19 + TypeScript + Tailwind CSS + Leaflet/OpenStreetMap + Recharts frontend; Express + TypeScript + Prisma + PostgreSQL (PostGIS-compatible Docker image) backend. Session authentication uses JWT in HTTP-only cookies, bcryptjs hashing, Zod validation, restricted image uploads and optional Gemini multimodal analysis.

## Implemented workflows

- Citizen registration, login, logout and persistent sessions; user roles are **CITIZEN**, **AUTHORITY**, **ADMIN**. Authority/admin privileges are server-side and set by admins only.
- Multi-step incident reporting with image upload, optional Gemini-generated draft, editable details, map location picker, geolocation button, nearby-category duplicate check (100 m), confirmation and internal category-to-department routing.
- Public issue directory, searchable/filterable Leaflet map, map marker details, heatmap toggle, priorities, and public complaint detail pages with timelines.
- Community one-vote-per-person support, following, moderated-length comments, and persistent notification inbox.
- Citizen dashboard, submission history, resolution verification and reopening.
- Authority-specific work queue, progress status updates, resolution notes and required photo evidence.
- Administrator user-role assignment, manual department routing and audit records.
- Public aggregated analytics with Recharts and limited CSV open-data export.
- 120 **explicitly synthetic** Pune-area sample complaints across ten illustrative wards and eight departments; three development-only demo accounts.
- Unit tests for priority formula, status rules and distance calculation.

### Not yet implemented / production limitations

This is a **functional starter implementation**, not a fully production-certified municipal system or complete implementation of every feature in the original specification. Specifically: full PostGIS spatial operators and verified ward polygons; robust image/semantic duplicate comparison; automated image-face/plate redaction; mail/Socket.IO realtime notifications; scheduled SLA escalations; field-worker Kanban workflows; comprehensive configurable routing/SLA rules; multilingual/PWA/offline features; password-reset emails; complete Swagger endpoint schemas; advanced moderation, pagination across all dashboards, integration tests, e2e tests, and CI/CD are future work. Notification delivery is database-based. Uploaded images are private by default; production image privacy review needs additional work. Do not use this system with real citizen data without a security/privacy audit.

The application **never** claims municipal submission or real government repair. Administrators should use only appropriately reviewed photos if publishing.

## Quick start (macOS, Windows or Linux)

Prerequisites: **Node.js 22+**, npm, Docker Desktop / Docker Engine. These instructions work in macOS Terminal, Windows PowerShell or Linux shell.

```bash
git clone https://github.com/Pranavkhaire/CivicFix.git
cd CivicFix
cp .env.example backend/.env
```

Copy the same example into `frontend/.env.local` as well (only `NEXT_PUBLIC_*` variables are needed there). On Windows PowerShell use `Copy-Item .env.example backend/.env` and `Copy-Item .env.example frontend/.env.local`.

**Important:** Replace `JWT_SECRET` in `backend/.env` with a random secret of at least 32 characters. On macOS/Linux generate one with `openssl rand -hex 32`.

```bash
docker compose up -d db
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

- Website: **http://localhost:3000**
- REST API: **http://localhost:4000/api/health**
- Minimal OpenAPI schema: **http://localhost:4000/api/docs.json**

If your DB is already running, you can use its PostgreSQL URL in `backend/.env`. For database schema updates in development run `npm run db:migrate` and accept the Prisma migration prompt. Never check committed `.env` files or credentials into Git.

### Demo accounts (development only)

| Role | Email | Password |
| --- | --- | --- |
| Citizen | `citizen@civicfix.demo` | `DemoPass123!` |
| Authority (Roads) | `authority@civicfix.demo` | `DemoPass123!` |
| Administrator | `admin@civicfix.demo` | `DemoPass123!` |

Demo accounts are created by the seed command and should **never be left enabled in a production deployment**. All sample reports contain language identifying them as synthetic. The Road Maintenance authority account can only change road-department complaints.

## Gemini (optional)

Add `GEMINI_API_KEY=...` to `backend/.env`. The AI backend sends user-uploaded image bytes to Google's Gemini endpoint and parses a constrained JSON response. If the key is absent or the external service fails, reporting continues manually. AI suggestions are **never silently accepted as verified facts**. Treat images as data subject to relevant privacy and vendor policies. No fake AI predictions are returned.

## API map

| Purpose | Endpoint |
| --- | --- |
| Health | `GET /api/health` |
| Sign up / sign in / sign out | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` |
| Session | `GET /api/auth/me` |
| Categories, departments, wards | `GET /api/categories`, `/api/departments`, `/api/wards` |
| Upload image | `POST /api/uploads` (multipart image) |
| Image | `GET /api/images/:id` (public approved or authorized viewer) |
| Image AI | `POST /api/ai/analyze` |
| Public issues | `GET /api/issues`, `GET /api/issues/:id` |
| Nearby duplicates | `GET /api/issues/nearby?latitude=...&longitude=...&categoryId=...&radius=100` |
| Submit issue | `POST /api/issues` |
| My issues | `GET /api/me/issues` |
| Voting / following / comments | `POST /api/issues/:id/vote`, `/follow`, `/comments` |
| Notifications | `GET /api/me/notifications`, `POST /api/me/notifications/read` |
| Authority work | `GET /api/authority/issues`, `POST /api/issues/:id/status` |
| Citizen resolution check | `POST /api/issues/:id/verify` |
| Admin users | `GET /api/admin/users`, `PATCH /api/admin/users/:id` |
| Admin routing | `POST /api/admin/issues/:id/assign` |
| Image publication | `POST /api/admin/images/:id/approve` |
| Aggregates / open data | `GET /api/analytics`, `GET /api/open-data.csv` |

Auth uses the HTTP-only cookie. On local development, frontend and backend must use consistent host names; do not mix `127.0.0.1` and `localhost` because of cookie policy.

## Structure

```text
CivicFix/
├── frontend/
│   ├── app/                 # public UI and portal views
│   ├── components/          # map, issue card, API client
│   └── types/
├── backend/
│   ├── src/                 # API, auth, validation and unit tests
│   └── prisma/              # relational schema and seed script
├── docker-compose.yml       # PostgreSQL/PostGIS-compatible database
└── .env.example
```

### Security/privacy notes

Registration only creates citizens; privileges cannot be self-selected. Sensitive routes check role and department server-side. Passwords are hashed and sessions are in HTTP-only same-site cookies. Browser cross-origin mutations are rejected when `Origin` is present and does not match the configured frontend. User uploads are decoded and re-encoded to JPEG to strip metadata, capped in size, and unpublished by default. **Do not publish unredacted images of people or vehicle plates.** For a production public deployment, add a trusted privacy review queue, privacy policy, malware/scanning protections, S3/Cloudinary storage, CSRF hardening, stronger abuse controls, secret rotation, backups, and regulatory review.

### Testing

```bash
npm run test
npm run build
```

**Note:** Automated build/test execution must be run in an environment with access to the npm registry and a running PostgreSQL instance; they were not executed in the code-generation environment. The repository does not contain a precompiled distribution.

## Architecture

```text
Browser (Next.js)
      |
      | HTTP JSON + HTTP-only session cookie
      v
Express API (validation, auth, roles, routing)
      |                    \
      v                     \--> Optional Gemini API (image analysis)
Prisma ORM
      |
      v
PostgreSQL / PostGIS container
      |
      +--> complaints, categories, ward links, users, images,
           histories, votes, follows, comments, notifications, audit
```

Relationship overview: `User 1—N Complaint`; `Department 1—N Complaint`; `IssueCategory 1—N Complaint`; `Ward 1—N Complaint`; `Complaint 1—N StatusHistory`; `Complaint 1—N ComplaintImage`; `User N—N Complaint` via `Upvote` and `Follow`. Spatial coordinates use indexed latitude/longitude fields; the Docker DB image includes PostGIS, but full geospatial `geometry` indexes are future scope.

## Troubleshooting

- **Database connection refused:** run `docker compose ps` and `docker compose up -d db`; verify port 5432 isn't used by another Postgres instance.
- **JWT startup error:** set a 32+ character `JWT_SECRET` in `backend/.env`.
- **Blank map:** verify browser network access to OpenStreetMap tiles and that the client map loaded.
- **Login fails across ports:** ensure `FRONTEND_URL=http://localhost:3000` and `NEXT_PUBLIC_API_URL=http://localhost:4000`.
- **No demo issues:** run `npm run db:seed` and refresh.
- **Gemini unavailable:** manual issue reporting remains supported.
- **UI/API errors:** verify both services are running and migrations have been applied.

### Responsible use

This platform is intended for coursework, hackathon demos and further software-engineering development. Never present demo assignments as official governmental action or sample analytics as real Pune public-sector statistics.

MIT licensed; see LICENSE.
