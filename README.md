# BloodCare: Blood Bank Inventory and Donor Coordination System

Express + MongoDB (Mongoose) backend with a plain HTML/CSS/JS frontend (no build step).

## What it does
- Secure admin sign-in (signed, expiring tokens; every API route is protected)
- Dashboard: stock by blood group (bag gauges), low and critical stock alerts, expiring units, urgent requests
- Donors: add, edit, delete, search and filter, with a **56-day donation gap** enforced
- Donations: recording one adds stock to inventory with a **42-day expiry**
- Inventory: filter by group and status, discard damaged units, **expired units are marked automatically**
- Hospitals: add, edit, delete
- Blood requests: Pending → Approved → Fulfilled (or Rejected), urgent and critical requests listed first
- Fulfilment: ABO/Rh compatibility, **same group first**, then compatible groups, **earliest expiry first**; records exactly which groups were supplied

## Setup
1. Install Node.js 18 or newer.
2. Have a MongoDB: either a free [Atlas](https://www.mongodb.com/atlas) cluster (create a database user and allow your IP under *Network Access*) or a local MongoDB.
3. In a terminal:
   ```bash
   cd server
   npm install
   cp .env.example .env      # Windows: copy .env.example .env
   ```
4. Edit `server/.env`:
   - `MONGO_URI`: your connection string (local: `mongodb://127.0.0.1:27017/bloodbank`). If you leave it out, the app tries a local MongoDB.
   - `JWT_SECRET`: any long random string. Without it everyone is signed out on each restart.
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD`: your sign-in. Defaults are `admin` / `BloodBank@123`.
5. Load demo data and start:
   ```bash
   npm run seed          # fills empty collections with demo donors, stock, requests
   npm start             # or: npm run dev (auto-restart)
   ```
6. Open http://localhost:5000 and sign in.

`npm run seed:reset` wipes all data first. `npm test` runs the logic tests (no database needed).

## Project layout
```
server/
  server.js           start-up: connect to MongoDB, then listen
  app.js              Express app, security headers, central error handler
  config.js           environment settings and warnings
  models/index.js     all schemas with validation and indexes
  routes/             auth, dashboard, donors, donations, inventory, hospitals, requests, distributions
  services/           donations.js, fulfillment.js (stock allocation), inventory.js (expiry)
  lib/                blood.js (compatibility rules), auth.js, http.js
  seed.js             demo data (uses the same models and rules as the app)
  test/logic.test.js  tests for compatibility, allocation and auth
client/               index.html, style.css, app.js
```

## API summary (all except `/api/health` and `/api/auth/login` need `Authorization: Bearer <token>`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Sign in, returns a token |
| GET | `/api/dashboard` | Totals, stock per group, alerts, recent activity |
| GET/POST | `/api/donors` | List / add donors |
| PUT/DELETE | `/api/donors/:id` | Edit / delete (delete is refused if the donor has donations) |
| GET/POST | `/api/donations` | History / record a donation (adds inventory) |
| GET | `/api/inventory` | All stock batches (expired ones are marked first) |
| PATCH | `/api/inventory/:id/discard` | Remove an available batch from stock |
| GET/POST | `/api/hospitals` | List / add hospitals |
| PUT/DELETE | `/api/hospitals/:id` | Edit / delete (refused if requests exist) |
| GET/POST | `/api/requests` | List / create requests |
| PATCH | `/api/requests/:id/status` | `Approved` or `Rejected` |
| POST | `/api/requests/:id/fulfill` | Allocate stock and record the distribution |
| GET | `/api/distributions` | Distribution history |
| GET | `/api/health` | Server and database status |

## What was fixed from the original
**Backend and database**
- Login was cosmetic and the API was open to anyone. It is now token-protected, with a login rate limit.
- "Available units" counted documents, not units. It now sums quantities.
- Expired units stayed "Available" forever. They are now marked Expired automatically (on start-up, every 15 minutes, and on reads).
- Request bodies went straight into the database. Fields are now whitelisted and validated (age 18-65, phone, email, units 1-20, valid IDs, unique phone).
- Fulfilment could double-allocate or leave half-updated stock. A request is now locked while processing, each unit is claimed with an atomic update, and everything is rolled back if something changes mid-way.
- The seed script used its own schemas and created no donations or requests. It now uses the real models and creates a realistic, consistent data set.
- The server started even when MongoDB was unreachable. It now exits with a clear message about what to check.
- Added: donor eligibility gap, "Approved" status actually usable, edit and delete for hospitals, discard for units, referential-integrity checks, JSON error messages that say what is wrong.

**Frontend**
- Redesigned: sidebar layout, SVG icons, blood-bag stock gauges, status chips, modals instead of browser pop-ups, toasts, empty states and loading skeletons.
- Fixed: the dashboard's "Recent requests" was always empty on first load; the session was lost on refresh; there was no edit for donors or hospitals.
- Responsive with a slide-out menu on phones; keyboard-friendly (visible focus, Esc closes dialogs).
- URL hash routing, so refresh and the browser back button work.

## Notes and limits
- This is an educational project. Blood compatibility here is a simplified red-cell ABO/Rh rule; real transfusions need clinical testing and crossmatching. Do not use it for real clinical decisions.
- Before any real deployment: set a strong `ADMIN_PASSWORD` and `JWT_SECRET`, serve over HTTPS, and consider multiple user accounts with roles. Fulfilment uses atomic updates rather than transactions so it works on a standalone MongoDB; on an Atlas replica set you could switch it to transactions.
- Lists load up to a few hundred records and are filtered in the browser. Add server-side paging if the data grows large.
