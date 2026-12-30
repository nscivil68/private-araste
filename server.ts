import express, { type NextFunction, type Request, type Response } from 'express';
import cluster from 'node:cluster';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './server/core/config.ts';
import { closeRedis, initRedis } from './server/core/redis.ts';
import { initDatabase, shutdownDatabase } from './server/db/index.ts';
import { createApiRouter } from './server/routes.ts';
import { store } from './server/store.ts';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  "frame-src https://www.youtube-nocookie.com https://www.aparat.com https://player.vimeo.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');

function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (config.isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    if (!req.path.startsWith('/api/')) res.setHeader('Content-Security-Policy', CSP);
  }
  next();
}

/** Same-origin only: reflect CORS headers solely for explicitly allowed origins (never "*" with credentials). */
function cors(req: Request, res: Response, next: NextFunction) {
  const origin = req.header('origin');
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key, X-Audience-View, X-Request-Id');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return void res.sendStatus(204);
  next();
}

async function bootstrap() {
  await initRedis();
  await initDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(securityHeaders);
  app.use(cors);

  // Liveness/readiness for orchestrators (no secrets, no business data).
  app.get('/healthz', (_req, res) => void res.json({ status: 'ok' }));
  app.get('/readyz', (_req, res) => void res.json({ status: 'ready', uptimeSec: Math.round(process.uptime()) }));

  app.use('/api/v1', express.json({ limit: config.limits.jsonBodyBytes }));
  app.use('/api/v1', createApiRouter());
  app.use('/api', (req, res) => void res.status(404).json({ code: 'NOT_FOUND', message: 'مسیر یافت نشد.' }));

  const distPath = path.resolve(process.cwd(), 'dist');
  if (!config.isProd || !fs.existsSync(distPath)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // The Sandbox forwarding host is different from localhost; allow only
        // the Manus development domain so Vite does not return 403 for Preview.
        allowedHosts: ['.manus.computer'],
        // The WebDev Preview proxy does not forward Vite's websocket endpoint.
        // Keep the browser on the stable HTTP preview surface instead of emitting
        // a client that repeatedly fails to connect to HMR.
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '365d', index: false, fallthrough: false })
    );
    app.use(express.static(distPath, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Central error handler: JSON only, never leaks stack traces or internals.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error & { status?: number; type?: string }, req: Request, res: Response, _next: NextFunction) => {
    const status = err.type === 'entity.too.large' ? 413 : err.type === 'entity.parse.failed' ? 400 : err.status && err.status < 600 ? err.status : 500;
    if (status >= 500) console.error('[error]', req.method, req.path, err.message);
    if (res.headersSent) return;
    res.status(status).json({
      code: status === 413 ? 'PAYLOAD_TOO_LARGE' : status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR',
      message: status === 413 ? 'حجم درخواست بیش از حد مجاز است.' : status === 400 ? 'درخواست نامعتبر است.' : 'خطای داخلی سرور. لطفاً دوباره تلاش کنید.',
    });
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`Arasteh server listening on :${config.port} (${config.isProd ? 'production' : 'development'})`);
  });
  server.keepAliveTimeout = 65_000; // > typical LB idle timeout
  server.headersTimeout = 66_000;
  server.requestTimeout = config.limits.requestTimeoutMs;

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`[shutdown] ${signal}: draining…`);
    server.close(async () => {
      store.flush();
      await shutdownDatabase();
      await closeRedis();
      process.exit(0);
    });
    setTimeout(() => {
      store.flush();
      process.exit(1);
    }, 15_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (r) => console.error('[unhandledRejection]', r));
  process.on('uncaughtException', (e) => {
    console.error('[uncaughtException]', e);
    store.flush();
    process.exit(1);
  });
}

const requestedWorkers = Number(process.env.WEB_CONCURRENCY || 0);
const workerCount = config.isProd && config.redisUrl
  ? Math.max(1, Math.min(4, requestedWorkers > 0 ? Math.floor(requestedWorkers) : os.availableParallelism()))
  : 1;

if (cluster.isPrimary && workerCount > 1) {
  cluster.setupPrimary({ exec: process.argv[1] });
  console.log(`[cluster] primary ${process.pid} starting ${workerCount} workers`);
  let stopping = false;
  for (let i = 0; i < workerCount; i += 1) cluster.fork();
  cluster.on('exit', (worker, code, signal) => {
    console.error(`[cluster] worker ${worker.process.pid} exited code=${code ?? 'none'} signal=${signal ?? 'none'}`);
    if (cluster.isPrimary && !stopping) cluster.fork();
  });
  const stopWorkers = () => {
    stopping = true;
    for (const worker of Object.values(cluster.workers ?? {})) worker?.process.kill('SIGTERM');
    setTimeout(() => process.exit(0), 15_000).unref();
  };
  process.on('SIGTERM', stopWorkers);
  process.on('SIGINT', stopWorkers);
} else {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
