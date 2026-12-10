USE airsense;
INSERT INTO sites (site_name, location, max_temperature, max_humidity, max_air_quality) VALUES
 ('Main Gate',      'Campus entrance, near the road',  35, 85, 100),
 ('Library Garden', 'Behind the library',              34, 90,  80),
 ('Cafeteria',      'Ground floor, open-air section',  36, 88, 110);
-- Then generate history:  cd server && npm run backfill
