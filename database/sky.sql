USE airsense;
CREATE TABLE sky_posts (
  post_id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, reading_id INT NULL,
  caption VARCHAR(300), place_name VARCHAR(80), photo MEDIUMTEXT NOT NULL, sky_label VARCHAR(50), sky_confidence DECIMAL(4,3),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE sky_comments (
  comment_id INT AUTO_INCREMENT PRIMARY KEY, post_id INT NOT NULL, user_id INT NOT NULL,
  body VARCHAR(300) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (post_id)
);
CREATE TABLE sky_reacts (
  post_id INT NOT NULL, user_id INT NOT NULL, emoji VARCHAR(8) NOT NULL, PRIMARY KEY (post_id, user_id)
);
