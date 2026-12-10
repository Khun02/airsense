-- Chapter 4: SQL JOINs on the AirSense database. Run each query separately in Workbench.
USE airsense;

-- 1. INNER JOIN: every reading with the name of its site
SELECT r.reading_id, s.site_name, r.temperature, r.humidity, r.air_quality, r.recorded_at
FROM readings r
INNER JOIN sites s ON s.site_id = r.site_id
ORDER BY r.recorded_at DESC
LIMIT 20;

-- 2. LEFT JOIN: all sites, even those that have no readings yet (count = 0)
SELECT s.site_name, COUNT(r.reading_id) AS total_readings
FROM sites s
LEFT JOIN readings r ON r.site_id = s.site_id
GROUP BY s.site_id, s.site_name;

-- 3. LEFT JOIN + IS NULL: sites that have NEVER sent a reading
SELECT s.site_name
FROM sites s
LEFT JOIN readings r ON r.site_id = s.site_id
WHERE r.reading_id IS NULL;

-- 4. Three-table JOIN: each alert, the reading that caused it, and the site
SELECT a.alert_id, s.site_name, a.metric, a.message, r.recorded_at
FROM alerts a
JOIN readings r ON r.reading_id = a.reading_id
JOIN sites s    ON s.site_id = r.site_id
ORDER BY r.recorded_at DESC;

-- 5. JOIN + GROUP BY: average, lowest and highest per site and per day (the dashboard trend chart)
SELECT s.site_name, DATE(r.recorded_at) AS day,
       ROUND(AVG(r.temperature),1) AS avg_temp, ROUND(AVG(r.humidity),1) AS avg_humidity,
       ROUND(AVG(r.air_quality)) AS avg_aqi, MIN(r.air_quality) AS lowest_aqi, MAX(r.air_quality) AS highest_aqi
FROM readings r
JOIN sites s ON s.site_id = r.site_id
GROUP BY s.site_id, s.site_name, DATE(r.recorded_at)
ORDER BY s.site_name, day;

-- 6. JOIN with a comparison between two tables: readings over their own site's air-quality limit
SELECT s.site_name, r.air_quality, s.max_air_quality, r.recorded_at
FROM readings r
JOIN sites s ON s.site_id = r.site_id
WHERE r.air_quality > s.max_air_quality
ORDER BY r.air_quality DESC;

-- 7. Alerts per site (HAVING filters groups)
SELECT s.site_name, COUNT(a.alert_id) AS alert_count
FROM sites s
JOIN readings r ON r.site_id = s.site_id
JOIN alerts a   ON a.reading_id = r.reading_id
GROUP BY s.site_id, s.site_name
HAVING alert_count > 0
ORDER BY alert_count DESC;
