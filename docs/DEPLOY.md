# Putting AirSense online (CTU Danao Campus)

```
Browser  ->  Vercel (React dashboard)  ->  Render (Express API + live stream)  ->  TiDB Cloud (MySQL-compatible database)
IoT sensor / simulator  ----------------->  Render API  (x-api-key: DEVICE_KEY)
```
Vercel hosts only the dashboard. The API must run on a normal server (Render) because it keeps a live connection open for real-time updates and talks to MySQL. Vercel serverless functions are not a good fit for that.

Free plans change often. Check each provider's pricing page before you start.

---
## Part 1. GitHub

1. Create an account at https://github.com/signup (use an email you will keep). Verify the email.
2. Install Git for Windows (https://git-scm.com/download/win) if `git --version` fails in the terminal.
3. Tell Git who you are. Use the **same email as your GitHub account**, because Vercel Hobby checks the commit author:
   ```powershell
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
4. On GitHub click **+ > New repository**. Name: `airsense`. Choose Public or Private. **Do not** tick "Add a README". Click **Create repository**.
5. Your folder is already a Git repository with history. In VS Code's terminal, in `D:\Project\airsense`:
   ```powershell
   git status                      # make sure no .env file is listed (it is git-ignored)
   git add .
   git commit -m "Online version: real-time, SEO, deploy config"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/airsense.git
   git push -u origin main
   ```
   A browser window asks you to sign in the first time.
6. Refresh the repo page. You should see `client`, `server`, `database`, `docs`. If you ever see `.env`, stop, delete it from the repo and change every key inside it.

## Part 2. Adding members and collaborators

**Personal repository (simplest, works with Vercel Hobby):**
1. Repo > **Settings > Collaborators > Add people**.
2. Type their GitHub username or email > **Add**. They get an email and must click **Accept invitation**.
3. Collaborators can push branches and open pull requests. Good team habit: nobody pushes to `main` directly. Repo > **Settings > Branches > Add branch protection rule** > branch `main` > tick **Require a pull request before merging**.

**Organization (a shared "Cvt Coders" home with roles and teams):**
1. Profile picture > **Your organizations > New organization** (Free plan).
2. Org > **People > Invite member**. Roles: Owner (full control), Member (default). Under **Teams** you can group members and give a team Read / Write / Admin on a repo.
3. Create or transfer the repo into the organization.

**Important Vercel limitation:** on Vercel's free **Hobby** plan, private repositories owned by an *organization* cannot be deployed, and for private repos only the Hobby account owner's commits can trigger deployments (Vercel docs, checked December 2026). Choose one:
- Keep the repo in **one teammate's personal account** and make that person the Vercel owner (collaborators open pull requests, the owner merges), or
- Make the repo **public** (never commit secrets), or
- Pay for Vercel Pro if you need team deployments from a private org repo.

If a teammate's commit is "blocked due to insufficient permissions", that is this rule. The owner can pull the branch and push it, or use Pro.

## Part 3. Database (TiDB Cloud Starter, MySQL-compatible)
As of December 2026 Aiven has closed its free MySQL tier, PlanetScale has no free tier, and Render's free database is Postgres only. TiDB Cloud Starter advertises a free tier. Check https://www.pingcap.com/pricing before you rely on it. Note: AirSense was tested on MariaDB/MySQL, **not yet on TiDB**, so run the SQL below and tell me if anything errors.

1. Sign up at https://tidbcloud.com > create a **Starter** cluster (choose a region near the Philippines, e.g. Singapore).
2. Click **Connect**. Note **host, port (4000), username, password**. Choose "General" and generate a password.
3. Open **SQL Editor**. Paste the contents of `database/schema.sql`, run. Then `database/seed.sql`, run.
   If `CREATE DATABASE` is denied: delete the first `CREATE DATABASE` and `USE airsense;` lines from both files, add `USE test;` at the top and use `DB_NAME=test` below.
4. Keep these values for Part 4: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and use `DB_SSL=true`.

## Part 4. API on Render
1. https://render.com > sign up with GitHub > **New > Web Service** > pick the `airsense` repo.
2. Settings: **Root Directory** `server` - **Runtime** Node - **Build Command** `npm install` - **Start Command** `npm start` - **Instance type** Free.
3. **Environment Variables** (Add each):

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | from TiDB |
   | `DB_SSL` | `true` |
   | `ADMIN_KEY` | a long random password only staff know |
   | `DEVICE_KEY` | a different long random value, put into the sensors |
   | `GEMINI_API_KEY` | your Gemini key (optional) |
   | `CORS_ORIGIN` | leave empty for now, fill in at Part 6 |

   Make random keys in PowerShell: `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 32 | % {[char]$_})`
4. **Create Web Service**. When it says Live, open `https://YOUR-API.onrender.com/api/ready`. You want `{"ok":true,"db":true}`.

**Free-plan facts (render.com/free):** the API sleeps after 15 minutes without traffic and takes about a minute to wake. Files saved on its disk are deleted on every restart, so **uploaded sky photos will disappear** (the readings stay in the database). A sensor posting every few minutes keeps it awake. For permanent photos you would add cloud storage later (for example Cloudinary), or use a paid instance with a disk.

## Part 5. Dashboard on Vercel
1. https://vercel.com/signup > **Continue with GitHub**.
2. **Add New > Project** > import `airsense`.
3. **Root Directory: `client`** (click Edit). Framework preset should say **Vite**.
4. **Environment Variables:**
   - `VITE_API_URL` = `https://YOUR-API.onrender.com` (no trailing slash)
   - `VITE_SITE_URL` = the final website address, e.g. `https://airsense-ctu-danao.vercel.app` (use the exact URL Vercel assigns, or your custom domain)
   - `VITE_GSC_TOKEN` = add later (SEO checklist)
5. **Deploy**. If the assigned URL differs from what you typed in `VITE_SITE_URL`, fix the variable and **Redeploy** (Deployments > ... > Redeploy).
6. Optional custom domain: Project > **Settings > Domains > Add**, follow the DNS instructions. HTTPS certificates are automatic.

## Part 6. Connect the two
1. Render > your service > **Environment** > set `CORS_ORIGIN` to your Vercel address (e.g. `https://airsense-ctu-danao.vercel.app`; add a second one after a comma if you also use a custom domain). Save, it redeploys.
2. Open your Vercel site. The rail should say **Live: updates appear instantly**.
3. Open `https://your-site/staff` (not linked anywhere), enter `ADMIN_KEY`. Editing unlocks for 30 minutes. Visitors without the key can only look.

## Part 7. Send live data
**Demo data (once):** from your PC in `server`:
```powershell
$env:API="https://YOUR-API.onrender.com/api"; $env:DEVICE_KEY="your-device-key"; npm run backfill
$env:API="https://YOUR-API.onrender.com/api"; $env:DEVICE_KEY="your-device-key"; npm run simulate   # live fake sensor
```
**Real sensor (ESP32 etc.):** `POST https://YOUR-API.onrender.com/api/readings` with header `x-api-key: <DEVICE_KEY>`, `Content-Type: application/json`, body `{"site_id":1,"temperature":31.2,"humidity":68,"air_quality":74,"source":"device"}`. Use HTTPS in the firmware.

Keep the whole system inside the campus: only create sites for places on CTU Danao Campus (Sites page, staff unlocked).

## Troubleshooting
| Symptom | Fix |
|---|---|
| Site shows "Failed to fetch" | `CORS_ORIGIN` on Render must equal the website address exactly (https, no trailing slash). |
| `/api/ready` says `db:false` | Wrong `DB_*` values, or `DB_SSL` not `true`. Check Render logs. |
| First load takes ~1 minute | Render free instance was asleep. Expected on the free plan. |
| "Editing is locked" | Wrong `ADMIN_KEY`, or you are not unlocked. |
| Deploy blocked on Vercel | See the Hobby limitation in Part 2. |
| Page refresh on `/sites` shows 404 | `client/vercel.json` missing, or Root Directory not set to `client`. |
