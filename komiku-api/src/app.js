import express from 'express';
import { config } from './config.js';
import { komikuRouter } from './routes/komiku.js';
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const origin = req.headers.origin, allowed = config.corsOrigins.includes('*') || (origin && config.corsOrigins.includes(origin));
  if (allowed) { res.setHeader('Access-Control-Allow-Origin', config.corsOrigins.includes('*') ? '*' : origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
const counts = new Map();
app.use('/api/komiku', (req, res, next) => {
  const key = req.ip || req.socket.remoteAddress || 'unknown', now = Date.now();
  const entry = counts.get(key) || { count: 0, resetAt: now + 60000 };
  if (entry.resetAt <= now) { entry.count = 0; entry.resetAt = now + 60000; }
  entry.count++; counts.set(key, entry);
  if (entry.count > 180) return res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan. Coba lagi nanti.' } });
  next();
});
app.get('/', (_req, res) => res.json({
  success: true,
  service: 'trove-komiku-api',
  status: 'ok',
  message: 'Trove KOMIKU API aktif. Gunakan endpoint API di bawah ini.',
  health: '/health',
  endpoints: {
    providers: '/api/komiku/providers',
    search: '/api/komiku/search?q=naruto',
    trending: '/api/komiku/trending',
    latest: '/api/komiku/latest?language=en',
    mangaDetail: '/api/komiku/manga/:id',
    chapters: '/api/komiku/manga/:id/chapters',
    chapterPages: '/api/komiku/chapter/:id/pages',
    images: '/api/komiku/images/:chapterId/:file?token=...'
  },
  source: 'MangaDex'
}));
app.get('/health', (_req, res) => res.json({ success: true, service: 'trove-komiku-api', status: 'ok', timestamp: new Date().toISOString(), provider: 'MangaDex' }));
app.use('/api/komiku', komikuRouter);
app.use((req, res) => res.status(404).json({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Endpoint tidak ditemukan.' } }));
app.use((error, _req, res, _next) => { console.error('[KOMIKU API]', error?.message || error); res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan internal.' } }); });
export default app;
