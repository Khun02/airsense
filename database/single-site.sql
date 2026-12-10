-- Start fresh with ONE real site: "CTU Danao Campus".
-- Run in TiDB Cloud (SQL Editor) or MySQL Workbench, with the airsense database selected.
-- WARNING: this deletes ALL sites, readings and alerts. Uploaded photos are not touched.
DELETE FROM alerts;
DELETE FROM readings;
DELETE FROM sites;

-- Humidity limit is 95 because Danao is often above 85% (a lower limit would alert on almost every reading).
INSERT INTO sites (site_name, location, max_temperature, max_humidity, max_air_quality)
VALUES ('CTU Danao Campus', 'Cebu Technological University - Danao Campus, Danao City, Cebu', 35, 95, 100);
