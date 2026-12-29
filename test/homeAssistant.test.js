import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { WebSocketServer } from 'ws';
import { loadStatistics as load, TokenRejected } from '../src/homeAssistant.js';
import { parseSettings } from '../src/sources.js';

const loadStatistics = (o) => load({ settings: parseSettings(''), ...o });

let server, url;
const seen = [];
let delay = 0;

before(async () => {
  server = new WebSocketServer({ port: 0, host: '127.0.0.1', path: '/api/websocket' });
  await new Promise((r) => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}`;
  server.on('connection', (ws) => {
    const send = (m) => ws.send(JSON.stringify(m));
    send({ type: 'auth_required' });
    ws.on('message', async (raw) => {
      const m = JSON.parse(raw);
      if (m.type === 'auth') {
        if (m.access_token === 'cut') return ws.close();
        return send({ type: m.access_token === 'good' ? 'auth_ok' : 'auth_invalid' });
      }
      seen.push(m);
      if (delay) await new Promise((r) => setTimeout(r, delay));
      if (m.type === 'energy/get_prefs') {
        return send({ id: m.id, type: 'result', success: true, result: { energy_sources: [
          { type: 'grid', stat_energy_from: 'sensor.import', entity_energy_price: 'sensor.price' }], device_consumption: [
          { stat_consumption: 'sensor.fridge', name: 'Fridge' }, { stat_consumption: 'sensor.tv_energy' }] } });
      }
      if (m.type === 'get_config') return send({ id: m.id, type: 'result', success: true, result: { currency: 'CHF' } });
      if (m.type === 'recorder/get_statistics_metadata') {
        return send({ id: m.id, type: 'result', success: true, result: [{ statistic_id: 'sensor.price', statistics_unit_of_measurement: 'CHF/MWh' }] });
      }
      const [id] = m.statistic_ids;
      if (id === 'sensor.price') return send({ id: m.id, type: 'result', success: true, result: { [id]: [{ start: 1, end: 2, mean: 250 }] } });
      const result = id === 'sensor.tv_energy' ? {} : { [id]: [{ start: 1, end: 2, change: 3, mean: null }] };
      send({ id: m.id, type: 'result', success: true, result });
    });
  });
});
after(() => { server.clients.forEach((c) => c.terminate()); server.close(); });

const start = new Date('2025-12-31T23:00:00Z'), end = new Date('2026-12-29T10:00:00Z');

test('loads the devices and the hourly statistics', async () => {
  const { stats, sources, currency } = await loadStatistics({ url, token: 'good', start, end });
  assert.deepEqual(sources.devices, [{ id: 'sensor.fridge', name: 'Fridge' }, { id: 'sensor.tv_energy', name: 'sensor.tv_energy' }]);
  assert.equal(stats['sensor.fridge'][0].change, 3);
  assert.deepEqual(stats['sensor.tv_energy'], []);
  assert.equal(stats['sensor.import'][0].change, 3);
  assert.equal(stats['sensor.price'][0].mean, 0.25, 'per kWh');
  assert.equal(currency, 'CHF');
  const requests = seen.filter((m) => m.type === 'recorder/statistics_during_period');
  assert.ok(requests.every((m) => m.period === 'hour' && m.units.energy === 'kWh' && m.start_time === start.toISOString()));
  assert.deepEqual([...new Set(seen.map((m) => m.type))].sort(), ['energy/get_prefs', 'get_config', 'recorder/get_statistics_metadata', 'recorder/statistics_during_period'], 'only reads');
});

test('tells a rejected token from a connection problem', async () => {
  await assert.rejects(loadStatistics({ url, token: 'bad', start, end }), TokenRejected);
  const other = (e) => !(e instanceof TokenRejected);
  await assert.rejects(loadStatistics({ url, token: 'cut', start, end }), other);
  await assert.rejects(loadStatistics({ url: 'http://127.0.0.1:1', token: 'good', start, end }), other);
});

test('waits for a slow Home Assistant as long as it keeps answering', async () => {
  delay = 40; // seven requests, so together above the limit
  try {
    await loadStatistics({ url, token: 'good', start, end, timeout: 200 });
    delay = 400;
    await assert.rejects(loadStatistics({ url, token: 'good', start, end, timeout: 200 }), /too long/);
  } finally { delay = 0; }
});
