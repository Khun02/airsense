import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { UPLOAD_DIR, removeUpload } from './config.js';
import sites from './routes/sites.js';
import readings from './routes/readings.js';
import alerts from './routes/alerts.js';
import dashboard from './routes/dashboard.js';
import ai from './routes/ai.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/sites', sites);
app.use('/api/readings', readings);
app.use('/api/alerts', alerts);
app.use('/api/dashboard', dashboard);
app.use('/api/ai', ai);

app.use((err, req, res, _next) => {
  console.error(err);
  if (req.file) removeUpload(req.file.filename); // don't leave an orphan photo if saving the reading failed
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Photo is larger than 5 MB.' });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That name already exists.' });
  res.status(500).json({ error: err.message || 'Server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`AirSense API on http://localhost:${port}`));
