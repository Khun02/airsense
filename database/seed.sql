USE airsense;
-- Monitoring sites on the Cebu Technological University - Danao Campus (Danao City, Cebu).
-- Rename them or add more under "Sites" in the app so they match the real spots where your sensors are placed.
INSERT INTO sites (site_name, location, max_temperature, max_humidity, max_air_quality) VALUES
 ('Main Gate',      'CTU Danao Campus - main entrance, near the road',  35, 85, 100),
 ('Library Garden', 'CTU Danao Campus - behind the library',            34, 90,  80),
 ('Cafeteria',      'CTU Danao Campus - ground floor, open-air section', 36, 88, 110);
-- Then generate demo history:  cd server && npm run backfill
-- Already seeded the old text? Run:  UPDATE sites SET location = CONCAT('CTU Danao Campus - ', location) WHERE location NOT LIKE 'CTU Danao%';
