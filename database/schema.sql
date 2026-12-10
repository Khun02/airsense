-- AirSense database (MySQL 8). Names follow the group's ERD.
-- Run in MySQL Workbench: File > Open SQL Script > Execute (lightning bolt).
CREATE DATABASE IF NOT EXISTS airsense CHARACTER SET utf8mb4;
USE airsense;

CREATE TABLE sites (
  site_id           INT AUTO_INCREMENT PRIMARY KEY,
  site_name         VARCHAR(100) NOT NULL UNIQUE,
  location          VARCHAR(255),
  max_temperature   DECIMAL(5,2) NOT NULL DEFAULT 35.00,   -- alert limits for this site
  max_humidity      DECIMAL(5,2) NOT NULL DEFAULT 85.00,
  max_air_quality   INT          NOT NULL DEFAULT 100
);

CREATE TABLE readings (
  reading_id      INT AUTO_INCREMENT PRIMARY KEY,
  site_id         INT NOT NULL,
  temperature     DECIMAL(5,2) NOT NULL,                   -- °C
  humidity        DECIMAL(5,2) NOT NULL,                   -- % relative humidity
  air_quality     INT NOT NULL,                            -- AQI-style index, 0-500
  source          ENUM('device','manual') NOT NULL DEFAULT 'manual',  -- device = IoT sensor (real or simulated) via HTTP
  recorded_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- added in chapters 9 and 12 (photo uploads + Teachable Machine):
  photo_path      VARCHAR(255) NULL,
  sky_label       VARCHAR(50)  NULL,
  sky_confidence  DECIMAL(4,3) NULL,
  notes           VARCHAR(255) NULL,
  CONSTRAINT fk_readings_site FOREIGN KEY (site_id) REFERENCES sites(site_id) ON DELETE CASCADE,
  INDEX idx_site_time (site_id, recorded_at)
);

CREATE TABLE alerts (
  alert_id      INT AUTO_INCREMENT PRIMARY KEY,
  reading_id    INT NOT NULL,
  metric        ENUM('temperature','humidity','air_quality') NOT NULL,
  message       VARCHAR(255) NOT NULL,
  acknowledged  TINYINT(1) NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_alerts_reading FOREIGN KEY (reading_id) REFERENCES readings(reading_id) ON DELETE CASCADE
);
