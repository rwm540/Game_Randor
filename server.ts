import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createPaidApiRouter } from './server/apiRouter';
import { loadServerSecurityConfig } from './server/config';

const PORT = 3000;

async function startServer() {
  const app = express();
  const cfg = loadServerSecurityConfig();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const supabaseOrigin = (() => {
    try {
      return cfg.supabaseUrl ? new URL(cfg.supabaseUrl).origin : '';
    } catch {
      return '';
    }
  })();

  const scriptSrc = isProd ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'";
  const connectSources = [
    "'self'",
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com',
    'https://rpc-amoy.polygon.technology',
    'https://polygon-rpc.com',
    'wss://relay.walletconnect.com',
    'wss://relay.walletconnect.org',
  ];
  if (!isProd) connectSources.push('ws://localhost:*', 'ws://127.0.0.1:*');
  if (supabaseOrigin) connectSources.push(supabaseOrigin);
  const cspHeader = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Content-Security-Policy', cspHeader);
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use('/api/paid', createPaidApiRouter(cfg));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API_ROUTE_NOT_FOUND' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  httpServer.listen(PORT, '0.0.0.0');
}

startServer();
