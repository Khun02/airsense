# SEO and launch checklist (AirSense, CTU Danao)

Status: **Done** = built into the code. **You** = needs your account or a decision. Nothing here can guarantee ranking, and no one can promise "no mistakes": run the checks in the last section after you deploy.

| # | Item | Status | Where / what to do |
|---|---|---|---|
| 1 | noindex tags | Done, where they belong | The API sends `X-Robots-Tag: noindex, nofollow` and its `robots.txt` disallows everything. Unknown URLs get `<meta name="robots" content="noindex">` (`client/src/seo.js`). Real pages are deliberately **indexable**, otherwise Google would never list the site. Vercel normally marks preview deployments noindex; confirm in the response headers. |
| 2 | Meta titles | Done | One per page, under 60 characters (`client/src/seo.js`, `index.html`). |
| 3 | Meta descriptions | Done | One per page, under 160 characters. |
| 4 | Alt text | Done | Sky photos get "Sky photo taken at SITE on DATE"; the preview image has alt text. There are no other content images. The charts are drawn on a canvas, so screen readers cannot read them; the same numbers appear as text in the site cards on the dashboard. |
| 5 | Core Web Vitals | Improved, you measure | Heavy TensorFlow scripts load only on click; pages are code-split; fonts load without blocking; space is reserved to limit layout shift; assets cached for a year. Measure on https://pagespeed.web.dev after deploy. The dashboard chunk is about 64 KB gzipped because of Chart.js. |
| 6 | sitemap.xml | Done | Generated at build for `/`, `/readings`, `/sites`, `/ai-insights` using `VITE_SITE_URL`. |
| 7 | og:image | Done | `client/public/og-image.png`, 1200x630, 16 KB. Test with https://www.opengraph.xyz after deploy. |
| 8 | No broken links | Check after deploy | Run `npx linkinator https://YOUR-SITE --recurse`. All internal links are real `<a href>` links. |
| 9 | Header hierarchy | Done | One `h1` (site name), page titles `h2`, sections `h3`. |
| 10 | Backlink strategy | See below | Needs your outreach. |
| 11 | Clean URL slugs | Done | `/`, `/readings`, `/sites`, `/ai-insights` (lowercase, no query strings, no trailing slash). |
| 12 | Internal links | Done | Sidebar and footer link every page. |
| 13 | Canonical tags | Done | Per page, built from `VITE_SITE_URL`, so `*.vercel.app` duplicates point to your main address. |
| 14 | Enforce HTTPS | Done by hosts + header | Vercel and Render redirect HTTP to HTTPS and issue certificates. `Strict-Transport-Security` is also sent. |
| 15 | Compress images | Done | The only image is the preview (palette PNG, 16 KB). Favicon is a 1 KB SVG. User photos are uploaded as-is (max 5 MB) and are not part of the public SEO pages. |
| 16 | Schema markup | Done | JSON-LD `WebSite` + `WebApplication` about CTU Danao in `index.html`. Validate at https://validator.schema.org and https://search.google.com/test/rich-results. |
| 17 | Only one H1 per page | Done | See 9. The `<noscript>` fallback has its own h1, shown only when JavaScript is off. |
| 18 | robots.txt | Done | Generated at build, allows all, points to the sitemap. |
| 19 | Search Console | You | Steps below. |
| 20 | Mobile responsiveness | Improved, you test | Nav becomes a scrolling bar under 800 px, tables scroll sideways, forms stack. Test on a real phone and in Chrome DevTools (Ctrl+Shift+M). |

## Search Console steps
1. https://search.google.com/search-console > **Add property > URL prefix** > your exact `https://...` address.
2. Choose **HTML tag**. Copy only the value inside `content="..."`.
3. Vercel > Settings > Environment Variables > `VITE_GSC_TOKEN` = that value > **Redeploy**.
4. Back in Search Console click **Verify**. Then **Sitemaps** > enter `sitemap.xml` > Submit.
5. Use **URL Inspection** on `/` and click **Request indexing**. Indexing can take days.

## Backlink strategy (honest version)
A dashboard for one campus will not attract many links by itself. Earn a few relevant ones, do not buy any.
1. Ask CTU Danao (IT department, student council, the campus's official Facebook page or website) to link to AirSense from a news or projects page. This is the most valuable link you can get.
2. Add the live URL to your GitHub repo's About section and README, and to each teammate's GitHub and LinkedIn profile.
3. Write one short article about how the project was built (Dev.to or Medium) linking to the live site.
4. Share it with student orgs, environmental or science clubs, and local government pages for Danao City when you have a few weeks of real data.
5. Keep one public, useful page worth linking to: for example a weekly "air at CTU Danao" summary.
6. Avoid link farms, paid links and comment spam. They can get the site penalised.

## Run these after the first deploy
- https://pagespeed.web.dev (mobile and desktop)
- `npx linkinator https://YOUR-SITE --recurse`
- Search Console > Pages and Core Web Vitals (data appears after a few days)
- View page source: confirm title, description, canonical, og tags and JSON-LD show your real address, not `localhost`
