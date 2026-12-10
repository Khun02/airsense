# AirSense

Campus air monitoring for **Cebu Technological University - Danao Campus (CTU Danao)**: manage monitoring sites, record readings (IoT device or manual form), browse filtered history, get alerts when a reading passes a limit, and compare sites on a dashboard.
CC316 + PC3180 final project, Cvt Coders (BSIT 3A-Day).

| Layer | Tech |
|---|---|
| Database | MySQL 8, ERD in `docs/ERD.png` |
| API | Node.js 20+, Express, mysql2, multer (photo uploads) |
| Dashboard | React (Vite), Chart.js, plain CSS |
| AI #1 | Teachable Machine image model you train (sky photo → Clear / Hazy / Smoggy) |
| AI #2 | Google Gemini API (plain-language insights from the readings) |
| Emerging tech | IoT readings sent over HTTP (simulated if no device) |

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

## Run it
**1. Database.** In MySQL Workbench open `database/schema.sql` and run it, then `database/seed.sql`. Try the queries in `database/joins.sql`. For the diagram of your own database: Database > Reverse Engineer.

**2. API**
```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env, then put your MySQL password in DB_PASSWORD
npm run dev               # http://localhost:4000/api/health
npm run backfill          # in a second terminal: 7 days of demo readings
npm run simulate          # optional: a live fake sensor, one reading per site every 5 s
```

**3. Dashboard**
```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

**4. Train your sky classifier (Teachable Machine).**
1. https://teachablemachine.withgoogle.com > Image Project > Standard image model.
2. Make three classes: **Clear**, **Hazy**, **Smoggy**, with 50+ sky photos each (take your own around campus, at different times of day).
3. Train, test with new photos, then Export Model > TensorFlow.js > Download.
4. Copy `model.json`, `metadata.json` and `weights.bin` into `client/public/model/`.
5. Readings page: choose a photo, click **Classify sky photo**. The label is saved with the reading.

**5. Gemini.** Create a key at https://aistudio.google.com/apikey, put it in `server/.env` as `GEMINI_API_KEY=...` (never commit it), restart the server, then use **AI insights**. The model name is `GEMINI_MODEL`; if Google retires it, use the current name from the Gemini docs.

## Sending data from a real device
Any microcontroller (ESP32 + DHT22 + MQ-135, for example) can POST JSON. Without a device, `npm run simulate` sends the same request.
```
POST http://<server-ip>:4000/api/readings
{ "site_id": 1, "temperature": 31.2, "humidity": 68, "air_quality": 74, "source": "device" }
```
Online, add the header `x-api-key: <DEVICE_KEY>`. For the simulator: `$env:API="https://<your-api>/api"; $env:DEVICE_KEY="<key>"; npm run simulate` (PowerShell).

## API
| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/sites` | list, create |
| GET, PUT, DELETE | `/api/sites/:id` | read, update, delete |
| GET | `/api/readings?site_id&from&to&source&limit` | history with filters |
| POST | `/api/readings` | create (JSON, or multipart with `photo`) |
| GET, PUT, DELETE | `/api/readings/:id` | read, update, delete |
| GET | `/api/alerts?acknowledged=0` | alert list |
| PATCH, DELETE | `/api/alerts/:id/acknowledge`, `/api/alerts/:id` | acknowledge, delete |
| GET | `/api/dashboard`, `/api/dashboard/trend?site_id&days` | per-site stats, daily averages |
| POST | `/api/ai/insight` | Gemini summary for a site |

## Online version (Vercel + Render + TiDB) and real-time
- The dashboard updates by itself: the API pushes a message over Server-Sent Events (`GET /api/stream`) whenever a reading, site or alert changes. If the connection drops it polls every 30 s.
- Anyone can **read**. Changing data needs a key: `ADMIN_KEY` (dashboard, "Staff: unlock editing") or `DEVICE_KEY` (sensors, `POST /api/readings` only). Send it as the `x-api-key` header.
- Full publishing guide (GitHub, collaborators, Vercel, Render, database): `docs/DEPLOY.md`.
- SEO and launch checklist, backlink plan, Search Console steps: `docs/SEO-CHECKLIST.md`.
