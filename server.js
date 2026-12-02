import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OqClient } from './src/oq-client.js';
import { buildDashboard } from './src/metrics.js';
import { loadBreaks, saveWorkstationBreaks } from './src/breaks.js';
import { loadWorkstationStates, saveWorkstationState } from './src/workstations.js';
import {
  isDateKey,
  listDashboardDates,
  loadDashboardSnapshot,
  moscowDateKey,
  saveDashboardSnapshotIfNotRegressed
} from './src/history.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(root, 'public');
const historyDir = join(root, 'data', 'history');
const breaksFile = join(root, 'data', 'breaks.json');
const workstationsFile = join(root, 'data', 'workstations.json');
const port = Number(process.env.PORT || 8787);
const client = new OqClient({
  baseUrl: process.env.OQ_BASE_URL || 'https://line.copy.spb.ru/operator/1/',
  password: process.env.OQ_PASSWORD
});
const REFRESH_MS = Math.max(2000, Number(process.env.REFRESH_MS || 5000));
let cache = null;
let cacheAt = 0;
let loading = null;
let liveConnected = Boolean(process.env.OQ_PASSWORD);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8'
};

function authorized(request) {
  const user = process.env.MANAGER_USER;
  const password = process.env.MANAGER_PASSWORD;
  if (!user && !password) return true;
  const header = request.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  const pair = Buffer.from(header.slice(6), 'base64').toString('utf8');
  return pair === `${user || 'manager'}:${password || ''}`;
}

function mockSnapshot() {
  const today = new Date();
  const siteNow = new Date(today.getTime() + 180 * 60_000);
  const stamp = secondsAgo => new Date(siteNow.getTime() - secondsAgo * 1000).toISOString().slice(0, 19).replace('T', ' ');
  return {
    closed: [
      { Title: 'O-071', Position: 3, time_process: 720 },
      { Title: 'O-072', Position: 3, time_process: 390 },
      { Title: 'P-031', Position: 3, time_process: 85 },
      { Title: 'O-068', Position: 5, time_process: 1047 },
      { Title: 'P-029', Position: 5, time_process: 294 },
      { Title: 'O-070', Position: 7, time_process: 449 },
      { Title: 'P-030', Position: 7, time_process: 846 },
      { Title: 'P-032', Position: 9, time_process: 180 }
    ],
    process: [
      { ID: 101, Title: 'O-077', Position: 3, TimeStart: stamp(487), TimeWait: 1216 },
      { ID: 102, Title: 'P-034', Position: 5, TimeStart: stamp(1130), TimeWait: 455 },
      { ID: 103, Title: 'O-076', Position: 7, TimeStart: stamp(731), TimeWait: 1083 }
    ],
    waiting: [
      { ID: 201, Title: 'P-035', Position: 0, Created: stamp(620) },
      { ID: 202, Title: 'O-078', Position: 0, Created: stamp(405) },
      { ID: 203, Title: 'O-079', Position: 0, Created: stamp(178) },
      { ID: 204, Title: 'O-080', Position: 0, Created: stamp(42) }
    ]
  };
}

async function liveDashboardData() {
  if (cache && Date.now() - cacheAt < REFRESH_MS) return cache;
  if (loading) return loading;
  loading = (async () => {
    const selectedDate = moscowDateKey(new Date());
    const [snapshot, breaks, workstationStates] = await Promise.all([
      process.env.MOCK_DATA === '1' ? Promise.resolve(mockSnapshot()) : client.loadSnapshot(),
      loadBreaks(breaksFile, selectedDate),
      loadWorkstationStates(workstationsFile)
    ]);
    cache = {
      ...buildDashboard({ ...snapshot, breaks, workstationStates, now: new Date(), timezoneOffsetMinutes: 180 }),
      mode: process.env.MOCK_DATA === '1' ? 'mock' : 'live',
      selectedDate,
      isHistorical: false
    };
    await saveDashboardSnapshotIfNotRegressed(historyDir, selectedDate, cache);
    cacheAt = Date.now();
    return cache;
  })().finally(() => { loading = null; });
  return loading;
}

async function dashboardData(dateKey) {
  const today = moscowDateKey(new Date());
  if (!dateKey || dateKey === today) return liveDashboardData();
  if (!isDateKey(dateKey)) {
    const error = new Error('Некорректная дата');
    error.statusCode = 400;
    throw error;
  }
  const snapshot = await loadDashboardSnapshot(historyDir, dateKey);
  if (!snapshot) {
    const error = new Error('Нет сохранённых данных за выбранную дату');
    error.statusCode = 404;
    throw error;
  }
  return { ...snapshot, selectedDate: dateKey, isHistorical: true };
}

function json(response, status, payload) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  response.end(JSON.stringify(payload));
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': 'https://line.copy.spb.ru',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type'
      });
      return response.end();
    }

    if (request.url === '/api/connect' && request.method === 'POST') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const values = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      const password = values.get('oq_pass');
      if (!password) return json(response, 400, { error: 'Пароль не передан' });
      client.password = password;
      client.cookie = '';
      cache = null;
      cacheAt = 0;
      try {
        await client.login();
        liveConnected = true;
        response.writeHead(204, {
          'access-control-allow-origin': 'https://line.copy.spb.ru',
          'cache-control': 'no-store'
        });
        return response.end();
      } catch (error) {
        liveConnected = false;
        return json(response, 401, { error: error.message });
      }
    }

    if (!authorized(request)) {
      response.writeHead(401, { 'www-authenticate': 'Basic realm="OQ Manager"' });
      return response.end('Требуется авторизация');
    }

    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname === '/api/breaks' && request.method === 'GET') {
      const date = url.searchParams.get('date') || moscowDateKey(new Date());
      try { return json(response, 200, { date, breaks: await loadBreaks(breaksFile, date) }); }
      catch (error) { return json(response, 400, { error: error.message }); }
    }
    if (url.pathname === '/api/breaks' && request.method === 'PUT') {
      try {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const date = input.date;
        const savedBreaks = await saveWorkstationBreaks(breaksFile, date, input);
        if (date === moscowDateKey(new Date())) {
          cache = null;
          cacheAt = 0;
        }
        return json(response, 200, { date, breaks: savedBreaks });
      } catch (error) {
        return json(response, 400, { error: error.message });
      }
    }
    if (url.pathname === '/api/workstations' && request.method === 'GET') {
      return json(response, 200, { workstations: await loadWorkstationStates(workstationsFile) });
    }
    if (url.pathname === '/api/workstations' && request.method === 'PUT') {
      try {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const workstations = await saveWorkstationState(workstationsFile, input);
        cache = null;
        cacheAt = 0;
        return json(response, 200, { workstations });
      } catch (error) {
        return json(response, 400, { error: error.message });
      }
    }
    if (url.pathname === '/api/dashboard') {
      try { return json(response, 200, await dashboardData(url.searchParams.get('date'))); }
      catch (error) { return json(response, error.statusCode || 502, { error: error.message, generatedAt: new Date().toISOString() }); }
    }
    if (url.pathname === '/api/dates') {
      const today = moscowDateKey(new Date());
      const dates = await listDashboardDates(historyDir);
      return json(response, 200, { today, dates: [...new Set([today, ...dates])].sort((a, b) => b.localeCompare(a)) });
    }
    if (url.pathname === '/api/health') return json(response, 200, {
      ok: true,
      mode: process.env.MOCK_DATA === '1' ? 'mock' : 'live',
      connected: process.env.MOCK_DATA === '1' || liveConnected
    });

    const requested = url.pathname === '/' ? '/index.html' : url.pathname;
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, '');
    const filePath = join(publicDir, safePath);
    if (!filePath.startsWith(publicDir)) return json(response, 403, { error: 'Forbidden' });
    try {
      const content = await readFile(filePath);
      const extension = extname(filePath);
      response.writeHead(200, {
        'content-type': mime[extname(filePath)] || 'application/octet-stream',
        'cache-control': ['.html', '.js', '.css'].includes(extension)
          ? 'no-cache, no-store, must-revalidate'
          : 'public, max-age=3600',
        'x-content-type-options': 'nosniff'
      });
      response.end(content);
    } catch {
      json(response, 404, { error: 'Not found' });
    }
  } catch (error) {
    json(response, 500, { error: error.message });
  }
});

server.listen(port, () => {
  console.log(`OQ Manager Dashboard: http://localhost:${port}`);
  console.log(process.env.MOCK_DATA === '1' ? 'Режим: демонстрационные данные' : 'Режим: живая синхронизация');
});
