# CivicFix — Smart Civic Issue Management (Complete Project & Presentation Guide)

> **Tagline:** *Report. Track. Resolve. Transform Your City.*  
> **Purpose:** This document contains the complete technical, architectural, functional, and presentation overview of **CivicFix**, structured so you can directly build a full PowerPoint / Google Slides presentation from it.

> **Disclaimer:** CivicFix is a full-stack university demonstration application using Pune, Maharashtra, India as its geographic demo area. It is **not** connected to the Pune Municipal Corporation (PMC). All 120 seeded complaints are synthetic demonstration records.

---

## 1. Suggested PowerPoint (PPT) Slide-by-Slide Outline

| Slide | Title | Key Talking Points |
| --- | --- | --- |
| **1** | **Title Slide** | **CivicFix — Smart Civic Issue Management** · *Report. Track. Resolve. Transform Your City.* · Full-Stack Web Platform |
| **2** | **Problem Statement** | Citizens lack a transparent, unified way to report local infrastructure issues (potholes, broken streetlights, drainage, garbage); duplicate reports waste time; no public accountability or proof of repair. |
| **3** | **Proposed Solution** | CivicFix: an end-to-end platform connecting Citizens, Department Authorities, and City Administrators with interactive mapping, AI-assisted drafting, automated department routing, database-backed in-app notifications, and citizen-verified resolutions. |
| **4** | **Key Features Overview** | 3-step reporting, interactive Leaflet map + heatmap, 100 m duplicate detection, priority scoring, role-based portals (Citizen / Authority / Admin), in-app notifications, Recharts analytics & CSV open data. |
| **5** | **System Architecture** | Next.js 15 App Router (Frontend) ↔ Express + TypeScript REST API ↔ Prisma ORM ↔ Railway PostgreSQL + persistent Railway uploads volume + Optional Gemini 2.5 Flash + Nodemailer/Gmail SMTP (configured; outbound delivery blocked on current Railway plan). |
| **6** | **Technology Stack** | React 19, Next.js 15, Tailwind CSS ("Coastal Vibes" theme), Leaflet & `leaflet.heat`, Recharts, Node.js 22, Express, Zod, Multer + Sharp, Prisma, PostgreSQL 16 (PostGIS), Docker Compose. |
| **7** | **Database Design (11 Models)** | `User`, `Department`, `Ward`, `IssueCategory`, `Complaint`, `ComplaintImage`, `Upvote`, `Follow`, `Comment`, `StatusHistory`, `Notification`, `AuditLog`. |
| **8** | **Smart Routing & Priority Engine** | 14 categories auto-route to 8 departments; priority formula (`0–100`) weighs severity, community upvotes, age in days, and public safety risk; SLA deadlines (24h critical / 72h standard). |
| **9** | **Citizen Workflow** | Register/Sign in → Upload photo (optional Gemini AI draft) → Pin location / GPS + 100 m duplicate check → Track timeline → Upvote/Follow/Comment → Verify or Reopen resolved issues. |
| **10** | **Authority & Admin Workflows** | Authority registers by issue category → Admin approves account & sets department authority email → Authority manages prioritized queue, posts official replies, and uploads required after-repair photo evidence. |
| **11** | **Email (SMTP) & Notification System** | Real-time in-app inbox + automated HTML/text emails via Nodemailer SMTP to both the reporter/followers and the assigned department's authority on submission, assignment, comments, status updates, and verification. |
| **12** | **Security, Privacy & Transparency** | HTTP-only JWT cookies, `bcrypt` hashing, Zod validation, `sharp` JPEG re-encoding (strips EXIF metadata), private-by-default images pending admin review, role/department guards, open-data CSV export. |
| **13** | **UI/UX Design ("Coastal Vibes")** | Accessible light & dark modes using Dusk Blue (`#3D5A80`), Powder Blue (`#98C1D9`), Light Cyan (`#E0FBFC`), Burnt Peach (`#EE6C4D`), and Jet Black (`#293241`). |
| **14** | **Testing, Limitations & Future Scope** | Unit tests (`node:test`), production build verification, and future roadmap (PostGIS geometry polygons, S3 storage, automated face/plate redaction, WebSockets, mobile PWA). |

---

## 2. System Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│                        Browser (Next.js 15 + React 19)               │
│   • Landing & Stats   • Live Leaflet Map & Heatmap   • Issue Detail  │
│   • 3-Step Reporter   • Citizen / Authority / Admin Portals          │
│   • Recharts Analytics & Open Data CSV Export                        │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │ HTTP JSON + HTTP-only JWT Cookie
                                    ▼
┌──────────────────────────────────────────────────────────────────────┐
│                   Express + TypeScript REST API (:4000)              │
│   • Auth & RBAC (CITIZEN / AUTHORITY / ADMIN)                        │
│   • Zod Validation, Helmet, CORS, Rate Limiting (150 req/min)        │
│   • Multer + Sharp Image Processing (JPEG re-encode, EXIF strip)     │
│   • Priority Scoring, Haversine Duplicate Check, State Machine       │
└───┬───────────────────────┬──────────────────────────┬───────────────┘
    │                       │                          │
    ▼                       ▼                          ▼
┌───────────────┐   ┌───────────────────┐   ┌──────────────────────────┐
│ Prisma ORM    │   │ Google Gemini API │   │ Nodemailer SMTP Service  │
│      │        │   │ (Optional)        │   │ • Reporter & Followers   │
│      ▼        │   │ • gemini-2.5-flash│   │ • Dept Authority Email   │
│ PostgreSQL 16 │   │ • Image-to-JSON   │   │ • Approved Dept Officers │
│ (PostGIS)     │   │ • Manual fallback │   │ • Skips .demo addresses  │
└───────────────┘   └───────────────────┘   └──────────────────────────┘
```

---

## 3. Complete Technology Stack

### Frontend (`frontend/`)
- **Framework:** Next.js `15.x` (App Router) + React `19.x` + TypeScript `5.8`
- **Styling:** Tailwind CSS `3.4` + PostCSS + Custom CSS variables (Light & Dark mode)
- **Maps & Visualization:** Leaflet `1.9.4`, `leaflet.heat` `0.2.0` (OpenStreetMap tiles), Recharts `2.15`
- **Icons:** `lucide-react`

### Backend (`backend/`)
- **Runtime & Framework:** Node.js `22+`, Express `4.21`, TypeScript `5.8`, `tsx`
- **Database & ORM:** PostgreSQL `16` (`postgis/postgis:16-3.4` via Docker Compose) + Prisma ORM `6.x`
- **Authentication & Security:** `jsonwebtoken` (7-day HTTP-only `SameSite=Lax` cookie), `bcryptjs` (cost 12), `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `zod`
- **Media Processing:** `multer` (8 MB memory limit) + `sharp` (auto-rotate, max 1600px width, JPEG quality 82, strips EXIF/GPS metadata)
- **Email Service:** `nodemailer` (SMTP with HTML + plain-text templates)
- **AI Integration (Optional):** Google Gemini `gemini-2.5-flash` multimodal REST API with strict Zod JSON validation and automatic manual-reporting fallback

---

## 4. Visual Design System ("Coastal Vibes" Palette)

| Color Name | Hex | Usage in CivicFix |
| --- | --- | --- |
| **Dusk Blue** | `#3D5A80` | Navigation pills, headers, primary brand icon, analytics bars, in-progress map markers |
| **Powder Blue** | `#98C1D9` | Card borders, secondary button outlines, dark-mode muted text, ambient accents |
| **Light Cyan** | `#E0FBFC` | Hero gradient backdrop, icon containers, code badges, light hover highlights |
| **Burnt Peach** | `#EE6C4D` | Primary CTAs (*Report Issue*, *Submit*), picker pin, pending markers, status chart |
| **Jet Black** | `#293241` | Primary typography, announcement bar, footer, dark-mode surfaces |
| **Coastal Teal** | `#2a9d8f` | Resolved & Verified status pills and map markers |

---

## 5. User Roles & End-to-End Workflows

### 1. Citizen (`CITIZEN`)
- **Account:** Register or sign in via `POST /api/auth/register` / `POST /api/auth/login`.
- **3-Step Issue Reporting:**
  1. **Photo & Details:** Upload up to 4 images (`JPEG`, `PNG`, `WebP`, `HEIC`, max 8 MB). Optionally run **Analyze photo with Gemini** to pre-fill title, description, category, severity (1–5), and safety risk (never auto-submitted without user confirmation; manual reporting works without an API key).
  2. **Location & Duplicates:** Interactive Leaflet map picker, browser GPS button (`Use my location`), manual lat/lng inputs, optional ward selector, and **Check nearby duplicates (100 m)** using the Haversine formula.
  3. **Review & Submit:** Auto-assigns to the category's department (`ASSIGNED`) and sets an SLA deadline (24h for severity ≥ 4, 72h otherwise).
- **Community Engagement:** Support (1 upvote per user per issue), Follow for updates, and post comments (2–1000 chars).
- **Resolution Verification:** Once an authority marks an issue `RESOLVED`, only the original reporter can **Verify fixed** (`VERIFIED`) or **Reopen** (`REOPENED`) with a reason.

### 2. Department Authority (`AUTHORITY`)
- **Registration & Approval:** Registers under **Authority (requires admin approval)** by choosing the **Issue category** they handle (automatically mapped to its department). Remains `CITIZEN` (`Pending authority approval`) until an Admin promotes them.
- **Authority Workspace:** Views complaints assigned to their department, sorted by calculated **Priority Score** (`0–100`), along with Critical, In Progress, and Overdue SLA counts.
- **Lifecycle Management:** Updates status along valid transitions (`ASSIGNED` → `IN_PROGRESS` → `RESOLVED`, or `REJECTED`). Marking `RESOLVED` strictly requires **after-repair photo evidence** and a **resolution note (≥ 12 characters)**.
- **Official Replies:** Posts department-badged official responses on complaints, notifying the citizen.

### 3. Administrator (`ADMIN`)
- **User Access Management:** Promotes pending authority requests to `AUTHORITY` (with department assignment) or adjusts user roles (`CITIZEN`, `AUTHORITY`, `ADMIN`), logged in `AuditLog`.
- **Department Authority Emails:** Configures a dedicated `authorityEmail` for each of the 8 departments so every issue in that department notifies the responsible mailbox.
- **Manual Routing & Image Privacy Review:** Assigns/reassigns complaints between departments and reviews private citizen/resolution photos before approving them (`publicApproved: true`) for public visibility.

---

## 6. Category-to-Department Routing Table

Every one of the 14 issue categories maps directly to one of the 8 municipal demo departments:

| Department | Issue Categories |
| --- | --- |
| **Road Maintenance** | `Potholes`, `Damaged roads` |
| **Solid Waste Management** | `Garbage accumulation`, `Illegal dumping` |
| **Water Supply** | `Water leakage` |
| **Electricity & Lighting** | `Broken streetlights`, `Exposed electrical wiring` |
| **Drainage & Sewerage** | `Blocked drainage`, `Sewage overflow` |
| **Public Works** | `Damaged footpaths`, `Damaged public property`, `Other civic issues` |
| **Parks & Trees** | `Fallen trees` |
| **Traffic Engineering** | `Traffic infrastructure problems` |

---

## 7. Core Algorithms & Business Rules (`backend/src/lib.ts`)

1. **Priority Score (`0–100`):**
   $$\text{score} = \min\left(100,\ \text{round}\big(\text{severity} \times 8 + \min(\text{votes}, 50) \times 0.4 + \min(\text{daysOpen}, 10) \times 2 + (\text{safetyRisk} ? 20 : 0)\big)\right)$$
   - **Critical:** `75–100` | **High:** `50–74` | **Medium:** `25–49` | **Low:** `0–24`
2. **Valid Status Transitions:**
   - `SUBMITTED` → `UNDER_REVIEW`, `ASSIGNED`, `REJECTED`
   - `UNDER_REVIEW` → `ASSIGNED`, `REJECTED`
   - `ASSIGNED` → `IN_PROGRESS`, `REJECTED`
   - `IN_PROGRESS` → `RESOLVED`
   - `RESOLVED` → `VERIFIED`, `REOPENED`
   - `REOPENED` → `ASSIGNED`, `IN_PROGRESS`
   - `VERIFIED` / `REJECTED` → Terminal states
3. **Nearby Duplicate Radius:** Haversine great-circle distance in metres (default `100 m`, configurable `20–2000 m`) filtering active complaints in the same category.

---

## 8. Database Schema (`backend/prisma/schema.prisma`)

- **Enums:** `Role` (`CITIZEN`, `AUTHORITY`, `ADMIN`), `Status` (`SUBMITTED`, `UNDER_REVIEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `VERIFIED`, `REOPENED`, `REJECTED`).
- **Models:**
  - `User` — accounts, bcrypt hashes, role, optional `departmentId` & `wardId`.
  - `Department` — 8 departments with unique `slug` and `authorityEmail`.
  - `Ward` — 10 seeded Pune wards.
  - `IssueCategory` — 14 categories linked to `Department`.
  - `Complaint` — unique code (`CF-YYYY-XXXXXXXX`), severity, `safetyRisk`, indexed `(latitude, longitude)`, status, `slaDueAt`, `resolvedAt`, `resolutionNote`.
  - `ComplaintImage` — `fileKey`, `mime`, `isResolution`, `publicApproved` (default `false`).
  - `Upvote` & `Follow` — composite primary key `(userId, complaintId)` enforcing 1 vote/follow per user.
  - `Comment`, `StatusHistory`, `Notification`, `AuditLog`.

---

## 9. Email and In-App Notification System (`backend/src/mailer.ts`)

- **Trigger Events:**
  1. New complaint submitted (`POST /api/issues`)
  2. Admin department assignment (`POST /api/admin/issues/:id/assign`)
  3. Comments & official authority replies (`POST /api/issues/:id/comments`)
  4. Status updates & resolutions (`POST /api/issues/:id/status`)
  5. Citizen resolution verification / reopening (`POST /api/issues/:id/verify`)
- **Recipients:** Deduplicated list of the reporting citizen, followers, the department's `authorityEmail`, and approved `AUTHORITY` users in that department (or `ADMIN` users if unassigned). Placeholder domains (`.demo`, `.example`, `.local`) are automatically skipped to prevent SMTP bounces.
- **Reliability:** Email sending runs asynchronously (`sendMailSafe`) so mail errors never block API responses; HTML-escapes all user content. The deployed Railway plan blocks outbound SMTP, so Gmail SMTP attempts time out and email delivery is currently unavailable. Database-backed in-app notifications continue to work. No Brevo API integration or Brevo credentials are used.

---

## 10. Complete REST API Map

| Group | Method & Path | Purpose |
| --- | --- | --- |
| **System** | `GET /api/health`, `GET /api/docs.json` | API health + SMTP configuration flag (configuration does not guarantee SMTP connectivity), OpenAPI summary |
| **Auth** | `POST /api/auth/register`, `login`, `logout`, `GET/PATCH /api/auth/me` | Session management & profile updates |
| **Metadata** | `GET /api/categories`, `/api/departments`, `/api/wards` | Lookup tables for forms & filters |
| **Media & AI** | `POST /api/uploads`, `GET /api/images/:id`, `POST /api/ai/analyze` | Sanitized JPEG upload, privacy-gated viewing, Gemini analysis |
| **Issues** | `GET /api/issues`, `GET /api/issues/:id`, `GET /api/issues/nearby`, `POST /api/issues` | Public directory, detail, 100 m duplicate check, submission |
| **Citizen** | `GET /api/me/issues`, `GET /api/me/notifications`, `POST /api/me/notifications/read` | Personal dashboard & notification inbox |
| **Engagement** | `POST /api/issues/:id/vote`, `/follow`, `/comments`, `/verify` | Upvotes, following, comments, citizen verification |
| **Authority** | `GET /api/authority/issues`, `POST /api/issues/:id/status` | Department queue & status/resolution updates |
| **Admin** | `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `POST /api/admin/issues/:id/assign`, `POST /api/admin/images/:id/approve`, `PATCH /api/admin/departments/:id` | Role approvals, routing, image privacy review, department emails |
| **Analytics** | `GET /api/analytics`, `GET /api/open-data.csv` | Aggregated stats & formula-safe CSV open-data export |

---

## 11. Running, Testing & Demo Credentials

### Start Commands
```bash
docker compose up -d db   # Starts PostgreSQL/PostGIS container
npm run db:generate       # Generates Prisma Client
npm run db:migrate        # Applies database migrations
npm run db:seed           # Seeds 8 departments, 14 categories, 10 wards, 120 demo issues
npm run dev               # Starts Backend (:4000) and Frontend (:3000)
```

### Tests & Production Build
```bash
npm run test              # Runs backend unit tests (priority, transitions, haversine)
npm run build             # Builds backend (tsc) and frontend (next build)
```

### Development Demo Accounts
| Role | Email | Password |
| --- | --- | --- |
| **Citizen** | `citizen@civicfix.demo` | `DemoPass123!` |
| **Authority (Road Maintenance)** | `authority@civicfix.demo` | `DemoPass123!` |
| **Administrator** | `admin@civicfix.demo` | `DemoPass123!` |

---

## 12. Production Deployment (Railway)\n\nThe deployed demo is available at [https://civicfix-frontend-production-88d51c7f.up.railway.app](https://civicfix-frontend-production-88d51c7f.up.railway.app). The frontend and backend run as separate Railway services; the backend is rooted at `/backend`, connects to Railway PostgreSQL, and uses a persistent `civicfix-uploads` volume mounted at `/app/uploads` (500 MB provisioned). The backend deployment was verified as `SUCCESS` and the service as `live` on 30 November 2026. The backend is accessed by the frontend through Railway's private network; no public backend domain is configured.\n\nThe backend's Railway build command is `npm install --include=dev && npm run build`; its pre-deploy command applies Prisma migrations and runs the seed script; its start command is `npm start`. Production bootstrap administrator credentials are supplied privately through `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` Railway variables. Do not publish those values or use development demo credentials in production.\n\n**Email delivery is not operational in this deployment.** The original Nodemailer/Gmail SMTP implementation is restored and SMTP variables are configured, but Railway's current plan blocks outbound SMTP connections. In-app notifications are database-backed and remain available. Use an HTTPS transactional email API or a Railway plan that permits SMTP before claiming that email notifications work. Brevo is not configured.\n\n## 13. Current Limitations & Future Roadmap

- **Current Scope:** In production, uploaded images are stored on the persistent Railway volume mounted at `/app/uploads`; local development uses `backend/uploads/`. Notifications are database-backed (no WebSockets). Indexed lat/lng bounding queries are used; PostGIS `geometry` polygon boundaries remain future scope. Uploaded photos require manual admin privacy review. Gmail SMTP is configured in code but outbound delivery is blocked by the current Railway plan.
- **Future Enhancements:** Cloud object storage (S3/Cloudinary), automated face & license-plate blurring, scheduled SLA escalation jobs, real-time WebSocket updates, mobile PWA with offline drafts, and full Playwright/e2e CI test suites.
