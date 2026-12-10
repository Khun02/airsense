import 'dotenv/config';
import mysql from 'mysql2/promise';

// Cloud databases (TiDB Cloud, Aiven, ...) need TLS: set DB_SSL=true. Local MySQL leaves it off.
export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'airsense',
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  dateStrings: true, // keep DATETIME as 'YYYY-MM-DD HH:MM:SS', no timezone surprises
  waitForConnections: true,
  connectionLimit: 10,
});

// The campus is in the Philippines (UTC+8, no daylight saving). Cloud servers run on UTC,
// so make NOW() inside MySQL use Philippine time on every connection.
pool.on('connection', (conn) => conn.query("SET time_zone = '+08:00'"));
