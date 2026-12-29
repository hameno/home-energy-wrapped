import { readFileSync } from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadStatistics } from './homeAssistant.js';
import { createLoader } from './loader.js';
import { parseSettings } from './sources.js';
import { computeWrapped, yearToShow } from './wrapped.js';

const root = new URL('../', import.meta.url);
const file = (path, type) => ({ type, body: readFileSync(new URL(path, root)) });
const JS = 'text/javascript; charset=utf-8';
const FILES = {
  '/': file('public/index.html', 'text/html; charset=utf-8'),
  '/main.css': file('public/main.css', 'text/css; charset=utf-8'),
  '/js/app.js': file('public/js/app.js', JS),
  '/js/animate.js': file('public/js/animate.js', JS),
  '/js/cards.js': file('public/js/cards.js', JS),
  '/js/charts.js': file('public/js/charts.js', JS),
  '/icon.svg': file('public/icon.svg', 'image/svg+xml'),
  '/font.woff2': file('node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2', 'font/woff2'),
};
const HEADERS = {
  'cache-control': 'no-cache',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

export function createServer(loader) {
  return http.createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { ...HEADERS, 'content-type': type });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const json = (status, value) => send(status, 'application/json', JSON.stringify(value));
    const path = req.url.split('?')[0];

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Only GET' });
    if (path === '/api/health') return json(200, { ok: true });
    if (path === '/api/wrapped') {
      const { data, loadedAt, problem } = loader.state();
      return json(data ? 200 : 503, { data, loadedAt, problem });
    }
    if (Object.hasOwn(FILES, path)) return send(200, FILES[path].type, FILES[path].body);
    return json(404, { error: 'Not found' });
  });
}

function main() {
  const port = Number(process.env.PORT) || 3456;
  const url = process.env.HA_URL;
  if (!url) throw new Error('HA_URL is missing, for example http://homeassistant.local:8123');
  const settings = parseSettings(process.env.SETTINGS);
  // Read again each time, so that a changed secret works without a restart.
  const readToken = () => {
    if (!process.env.HA_TOKEN_FILE) return process.env.HA_TOKEN ?? '';
    try {
      return readFileSync(process.env.HA_TOKEN_FILE, 'utf8');
    } catch {
      return '';
    }
  };
  const loader = createLoader({
    readToken,
    load: async (token) => {
      const now = new Date();
      const year = yearToShow(now);
      const start = new Date(year, 0, 1);
      const end = new Date(Math.min(now, new Date(year + 1, 0, 1)));
      const { stats, sources, currency } = await loadStatistics({ url, token, settings, start, end, log: console.log });
      return computeWrapped({ year, now: now.getTime(), stats, sources, currency });
    },
  });
  loader.tick();
  setInterval(() => loader.tick(), 30_000);

  const server = createServer(loader).listen(port, '0.0.0.0', () => console.log(`Listening on port ${port}, data from ${url}`));
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
      server.close(() => process.exit(0));
      server.closeIdleConnections();
      setTimeout(() => process.exit(0), 5_000).unref();
    });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
