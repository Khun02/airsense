-- Run ONCE in TiDB Cloud (SQL Editor) to let sky photos show the town where they were taken.
-- Only the town name is stored (for example "Danao City, Cebu"), never coordinates.
ALTER TABLE sky_posts ADD COLUMN place_name VARCHAR(80) NULL AFTER caption;
