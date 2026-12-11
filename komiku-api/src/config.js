const parseOrigins = (value = '*') => value.split(',').map((item) => item.trim()).filter(Boolean);
export const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  userAgent: process.env.APP_USER_AGENT || 'Trove-KOMIKU/0.1.0 (set APP_USER_AGENT in environment)',
  imageProxySecret: process.env.IMAGE_PROXY_SECRET || '',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS || '*'),
  defaultLanguage: process.env.DEFAULT_LANGUAGE || 'en',
  cacheTtlMs: Math.max(30, Number.parseInt(process.env.CACHE_TTL_SECONDS || '120', 10)) * 1000,
  upstreamBaseUrl: 'https://api.mangadex.org',
  maxLimit: 100,
  maxFeedLimit: 500,
};
