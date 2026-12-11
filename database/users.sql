USE airsense;
CREATE TABLE users (
  user_id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(60) NOT NULL,
  email VARCHAR(190) UNIQUE, pass_hash VARCHAR(200),
  google_id VARCHAR(64) UNIQUE, facebook_id VARCHAR(64) UNIQUE,
  avatar_path VARCHAR(255), is_guest BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE sessions (
  token_hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);
CREATE TABLE otps (
  email VARCHAR(190), purpose VARCHAR(10), code_hash CHAR(64) NOT NULL, data TEXT,
  attempts INT NOT NULL DEFAULT 0, sent_at DATETIME NOT NULL, expires_at DATETIME NOT NULL,
  PRIMARY KEY (email, purpose)
);
