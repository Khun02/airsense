import path from 'path';
import fs from 'fs';

export const UPLOAD_DIR = path.resolve('uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const removeUpload = (photoPath) => {
  if (!photoPath) return;
  fs.unlink(path.join(UPLOAD_DIR, path.basename(photoPath)), () => {});
};

// Empty string / missing -> NaN so required-number checks catch it
export const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));
