# AirSense

Campus air monitoring for **Cebu Technological University – Danao Campus (CTU Danao)**. Manage monitoring sites, record readings (IoT device, manual form, or automatic live data), browse filtered history, get alerts when a reading passes a limit, see a 5-day outlook, and compare sites on a dashboard. Visitors can also create an account and share sky photos that are classified by an image model.

CC316 + PC3180 final project, Cvt Coders (BSIT 3A-Day).

> Readings are for campus awareness and are not an official government advisory.

**Live site:** _https://airsense-cvt.vercel.app_

## Features

- **Sites and readings:** full CRUD for monitoring sites and readings (temperature, humidity, air quality), with optional photo upload.
- **Alerts:** a reading that passes its site's limit creates an alert that staff can acknowledge or delete.
- **Dashboard:** per-site stats, daily trend charts and a site comparison.
- **Live data:** the server saves a real weather and air-quality reading for Danao City every 30 minutes (Open-Meteo, with MET Norway as a fallback).
- **Forecast and "Your area":** a 5-day outlook for the campus and a lookup for the visitor's own location (Cebu only; coordinates are not stored).
- **Real time:** the API pushes changes over Server-Sent Events; the dashboard falls back to polling every 30 s.
- **Accounts:** email sign-up with a one-time code, guest mode, and Google or Facebook login.
- **Sky Photos:** users post sky photos with captions, comments and reactions; each photo is labelled Clear / Hazy / Smoggy.
- **AI #1:** a Teachable Machine image model (already trained, in `client/public/model/`).
- **AI #2:** Google Gemini writes plain-language insights from the readings.
- **IoT:** any microcontroller can POST readings over HTTP; `npm run simulate` fakes a sensor.

## Tech

| Layer | Tech |
|---|---|
| Database | MySQL 8 (TiDB Cloud online), ERD in `docs/ERD.png` |
| API | Node.js 20+, Express, mysql2, multer, cors, dotenv |
| Dashboard | React 18 (Vite), Chart.js, plain CSS |
| AI #1 | Teachable Machine image model (sky photo → Clear / Hazy / Smoggy), loaded in the browser |
| AI #2 | Google Gemini API |
| Data sources | Open-Meteo (weather and air quality), MET Norway (weather fallback) |
| Email | Brevo (one-time codes) |
| Hosting | Vercel (dashboard), Render (API), TiDB Cloud (database) |

## Where each chapter lives (one commit per chapter, `git log --oneline`)

| Ch | Topic | Files |
|---|---|---|
| 2 | ERD | `docs/ERD.png`, `docs/ERD.md` |
| 3 | MySQL | `database/schema.sql`, `database/seed.sql` |
| 4 | SQL JOINs | `database/joins.sql` |
| 5 | Normalization | `docs/normalization.md` |
| 6 | Git and GitHub | `.gitignore`, `docs/git-workflow.md` |
| 7 | Express setup | `server/src/index.js`, `db.js`, `config.js` |
| 8 | CRUD routes | `server/src/routes/*`, `server/scripts/simulate.js` |
| 9 | Photo uploads | `server/src/routes/readings.js` (multer) |
| 10 | React | `client/src/*` |
| 11 | CSS | `client/src/styles.css` |
| 12 | Machine learning | `client/src/components/SkyCheck.jsx`, `client/public/model/` |
| 13 | Gemini | `server/src/routes/ai.js`, `Insights.jsx` |

Later additions (accounts, Sky Photos, live collector, forecast, deployment) are not tied to a chapter.

## Run it locally

**You need:** Node.js 20 or newer, MySQL 8 and MySQL Workbench.

**1. Database.** In MySQL Workbench, open and run these files **in this order**:

1. `database/schema.sql` (sites, readings, alerts)
2. `database/users.sql` (users, sessions, otps)
3. `database/sky.sql` (sky_posts, sky_comments, sky_reacts)
4. `database/seed.sql` (three demo sites)

Then try the queries in `database/joins.sql`. For a diagram of your own database: Database > Reverse Engineer.

Optional scripts (read the comment at the top of each first):

| File | Purpose |
|---|---|
| `database/location.sql` | Adds `place_name` to `sky_posts`. Only for databases created before `sky.sql` had that column. It fails if the column already exists. |
| `database/single-site.sql` | **Deletes all sites, readings and alerts**, then creates one site, "CTU Danao Campus". Use it only to start fresh. |

**2. API**

```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Open `.env` and set `DB_PASSWORD` to your MySQL password. Then:

```bash
npm run dev               # http://localhost:4000/api/health
npm run backfill          # in a second terminal: 7 days of demo readings
npm run simulate          # optional: a live fake sensor, one reading per site every 5 s
```

When `ADMIN_KEY` and `DEVICE_KEY` are empty (and `NODE_ENV` is not `production`), writes are allowed so nothing blocks you locally. Check `http://localhost:4000/api/ready` to confirm the database connection.

**3. Dashboard**

```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

Leave the `VITE_*` variables empty locally: Vite proxies `/api` to `localhost:4000`.

**4. Sky classifier.** The trained model is already in `client/public/model/` (`model.json`, `metadata.json`, `weights.bin`), so nothing to do. The TensorFlow.js and Teachable Machine libraries load from jsDelivr, so the browser needs internet access. Readings page: choose a photo and click **Classify sky photo**; the label is saved with the reading.

To train your own model: https://teachablemachine.withgoogle.com > Image Project > Standard image model, make classes **Clear**, **Hazy**, **Smoggy** (50+ photos each), train, then Export Model > TensorFlow.js > Download, and replace the three files in `client/public/model/`.

**5. Gemini.** Create a key at https://aistudio.google.com/apikey, put it in `server/.env` as `GEMINI_API_KEY=...` (never commit it), restart the server, then open **AI insights**. Set `GEMINI_MODEL` to a current model name from the Gemini docs; if it is empty the server uses its built-in default. Insights are limited to 10 requests per IP per hour.

## Environment variables

**`server/.env`** (copy from `.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | no | API port (default 4000) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | yes | MySQL connection |
| `DB_SSL` | online | `true` for cloud databases such as TiDB Cloud |
| `CORS_ORIGIN` | online | Your website address(es), comma separated, no trailing slash. Empty = allow any (local only). |
| `ADMIN_KEY` | online | Unlocks editing in the dashboard ("Staff: unlock editing") |
| `DEVICE_KEY` | online | For sensors; only `POST /api/readings` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | for AI insights | Gemini access |
| `BREVO_API_KEY`, `MAIL_FROM` | for sign-up codes | Sends one-time codes by email |
| `GOOGLE_CLIENT_ID`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | optional | Social login |

Never commit `.env`. It is in `.gitignore`.

**`client/.env.production`** (or Vercel > Settings > Environment Variables)

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Address of the API on Render, no trailing slash |
| `VITE_SITE_URL` | Public website address (canonical tags, sitemap, og:image) |
| `VITE_GSC_TOKEN` | Optional Google Search Console verification token |
| `VITE_GOOGLE_CLIENT_ID`, `VITE_FACEBOOK_APP_ID` | Optional social login |
| `VITE_CONTACT_EMAIL` | Shown on the privacy and terms pages |

## Alert limits

Each site has its own limits in the `sites` table: `max_temperature` (default 35 °C), `max_humidity` (default 85 %) and `max_air_quality` (default 100, on a 0–500 AQI-style scale). A reading above a limit creates an alert. Edit them on the **Sites** page.

## Sending data from a real device

Any microcontroller (ESP32 + DHT22 + MQ-135, for example) can POST JSON. Without a device, `npm run simulate` sends the same request.

```
POST http://<server-ip>:4000/api/readings
{ "site_id": 1, "temperature": 31.2, "humidity": 68, "air_quality": 74, "source": "device" }
```

Online, add the header `x-api-key: <DEVICE_KEY>`. For the simulator (PowerShell):

```powershell
$env:API="https://<your-api>/api"; $env:DEVICE_KEY="<key>"; npm run simulate
```

## Live data collector

The API saves a real reading for Danao City (weather and air quality from Open-Meteo) every 30 minutes, using one request per site, and skips it if a device reading is already recent. Because the free Render server sleeps when idle, `GET /api/collect` wakes it and saves a reading only if one is due, so extra calls are harmless. `.github/workflows/live-readings.yml` pings that URL every 10 minutes; a free pinger such as cron-job.org can do the same.

If you deploy your own copy, change the Render address in `.github/workflows/live-readings.yml`.

Two one-off scripts in `server/scripts/` post real data with your `DEVICE_KEY` (run `node scripts/<name>.js --dry` first to preview):

- `live.js` posts the current reading.
- `backfill-live.js` loads the last 7 days of real hourly data. Run it **once**: running it twice adds every reading twice.

## API

Anyone can **read**. Changing data needs the `x-api-key` header (see Security below).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health`, `/api/ready` | server up, database reachable |
| GET | `/api/stream` | real-time events (Server-Sent Events) |
| GET | `/api/collect` | save a live reading if one is due |
| GET, POST | `/api/sites` | list, create |
| GET, PUT, DELETE | `/api/sites/:id` | read, update, delete |
| GET | `/api/readings?site_id&from&to&source&limit` | history with filters |
| POST | `/api/readings` | create (JSON, or multipart with `photo`) |
| GET, PUT, DELETE | `/api/readings/:id` | read, update, delete |
| GET | `/api/alerts?acknowledged=0` | alert list |
| PATCH, DELETE | `/api/alerts/:id/acknowledge`, `/api/alerts/:id` | acknowledge, delete |
| GET | `/api/dashboard`, `/api/dashboard/trend?site_id&days`, `/api/dashboard/compare` | per-site stats, daily averages, site comparison |
| GET | `/api/forecast` | 5-day campus outlook |
| GET | `/api/area` | air data for the visitor's own location (Cebu only) |
| POST | `/api/ai/insight` | Gemini summary for a site (rate limited) |
| POST | `/api/auth/register`, `/verify`, `/login`, `/guest`, `/forgot`, `/reset`, `/social` | accounts |
| GET, POST | `/api/auth/me`, `/api/auth/profile`, `/api/auth/logout` | signed-in user |
| GET, POST | `/api/posts`, `/api/posts/:id/comments`, `/react`, `/delete` | Sky Photos |

## Online version and security

```
Browser -> Vercel (React) -> Render (Express API + live stream) -> TiDB Cloud (MySQL-compatible)
Sensor / simulator ----------> Render API (x-api-key: DEVICE_KEY)
```

- **Keys:** `ADMIN_KEY` can change anything; `DEVICE_KEY` can only `POST /api/readings`. In production the server refuses writes if no key is set.
- **Rate limit:** AI insights are limited to 10 per IP per hour. The API also sends `noindex` and basic security headers, and redirects HTTP to HTTPS.
- **Privacy:** "Your area" uses the visitor's coordinates for one lookup and does not store them.
- **Full guides:** publishing (GitHub, collaborators, Vercel, Render, database) is in `docs/DEPLOY.md`; the SEO and launch checklist is in `docs/SEO-CHECKLIST.md`.
