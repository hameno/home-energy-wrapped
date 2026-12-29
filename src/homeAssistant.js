import { readSources, statisticIds } from './sources.js';

/** For each answer, not for all of them together. */
const TIMEOUT = 60_000;

export class TokenRejected extends Error {
  constructor() {
    super('Home Assistant rejected the token');
  }
}

/** A price per MWh or Wh, as a factor to get the price per kWh. */
const perKwh = (unit) => (/\/MWh$/.test(unit ?? '') ? 0.001 : /\/Wh$/.test(unit ?? '') ? 1000 : 1);

/** Reads the settings of the Energy dashboard and the hourly statistics from `start` to `end`. */
export async function loadStatistics({ url, token, settings, start, end, timeout = TIMEOUT, log }) {
  const connection = await connect(url, token, timeout);
  try {
    const prefs = await connection.request({ type: 'energy/get_prefs' });
    const { currency } = await connection.request({ type: 'get_config' });
    const sources = readSources(prefs, settings, log);
    const ids = statisticIds(sources);
    const units = ids.price.length ? await connection.request({ type: 'recorder/get_statistics_metadata', statistic_ids: ids.price }) : [];
    const stats = {};
    // One sensor at a time: a year of all of them in one message would be large.
    for (const id of [...ids.energy, ...ids.price]) {
      const isPrice = ids.price.includes(id);
      const result = await connection.request({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        statistic_ids: [id],
        period: 'hour',
        units: { energy: 'kWh' },
        types: [isPrice ? 'mean' : 'change'],
      });
      stats[id] = result[id] ?? [];
      const factor = isPrice ? perKwh(units.find((u) => u.statistic_id === id)?.statistics_unit_of_measurement) : 1;
      if (factor !== 1) stats[id] = stats[id].map((r) => ({ ...r, mean: r.mean == null ? null : r.mean * factor }));
    }
    return { stats, sources, currency: currency || 'EUR' };
  } finally {
    connection.close();
  }
}

function connect(url, token, timeout) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${url.replace(/^http/, 'ws').replace(/\/$/, '')}/api/websocket`);
    const waiting = new Map();
    let lastId = 0;
    let timer;

    const fail = (error) => {
      clearTimeout(timer);
      reject(error);
      for (const w of waiting.values()) w.reject(error);
      waiting.clear();
      socket.close();
    };
    const expectAnswer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(new Error('Home Assistant took too long')), timeout);
    };
    expectAnswer();

    const request = (message) =>
      new Promise((res, rej) => {
        const id = ++lastId;
        waiting.set(id, { resolve: res, reject: rej });
        expectAnswer();
        socket.send(JSON.stringify({ id, ...message }));
      });
    const close = () => {
      clearTimeout(timer);
      socket.close();
    };

    socket.onerror = () => fail(new Error('Cannot connect to Home Assistant'));
    socket.onclose = () => fail(new Error('Home Assistant closed the connection'));
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (message.type === 'auth_ok') resolve({ request, close });
      else if (message.type === 'auth_invalid') fail(new TokenRejected());
      else if (message.type === 'result') {
        const w = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.success) w?.resolve(message.result);
        else w?.reject(new Error(`Home Assistant: ${message.error?.message ?? 'request failed'}`));
      }
    };
  });
}
