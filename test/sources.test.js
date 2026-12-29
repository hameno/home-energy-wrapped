import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSettings, readSources, statisticIds } from '../src/sources.js';

const PREFS = {
  energy_sources: [
    { type: 'solar', stat_energy_from: 's.roof', name: 'Roof' },
    { type: 'solar', stat_energy_from: 's.fence', name: 'Fence' },
    { type: 'battery', stat_energy_from: 's.out', stat_energy_to: 's.in' },
    { type: 'grid', stat_energy_from: 's.import', stat_energy_to: 's.export', entity_energy_price: 's.price', number_energy_price: null },
    { type: 'gas', stat_energy_from: 's.gas' },
  ],
  device_consumption: [
    { stat_consumption: 's.box', name: 'Wallbox' }, { stat_consumption: 's.a', name: 'Compressor' },
    { stat_consumption: 's.b', name: 'Fan' }, { stat_consumption: 's.tv' },
  ],
};
const NONE = parseSettings('');

test('takes everything from the Energy dashboard', () => {
  const s = readSources(PREFS, NONE);
  assert.deepEqual(s.solar.map((x) => x.id), ['s.roof', 's.fence']);
  assert.deepEqual(s.imports, [{ id: 's.import', priceId: 's.price', price: null }]);
  assert.deepEqual([s.exports, s.charge, s.discharge], [['s.export'], ['s.in'], ['s.out']]);
  assert.deepEqual(statisticIds(s), {
    energy: ['s.roof', 's.fence', 's.import', 's.box', 's.a', 's.b', 's.tv', 's.export', 's.in', 's.out'],
    price: ['s.price'],
  });
  const old = readSources({ energy_sources: [{ type: 'grid', flow_to: [{ stat_energy_to: 'e' }],
    flow_from: [{ stat_energy_from: 'i1', number_energy_price: 0.3 }, { stat_energy_from: 'i2', number_energy_price: 0.2 }] }] }, NONE);
  assert.deepEqual(old.imports, [{ id: 'i1', priceId: null, price: 0.3 }, { id: 'i2', priceId: null, price: 0.2 }]);
  assert.deepEqual(old.exports, ['e']);
  assert.deepEqual(statisticIds(readSources({}, NONE)), { energy: [], price: [] });
});

test('applies the settings', () => {
  const settings = parseSettings('{"dailySolar": ["roof"], "car": "Wallbox", "groups": {"heat pump": ["Compressor", "s.b"]}}');
  const s = readSources(PREFS, settings, assert.fail);
  assert.deepEqual(s.dailySolar.map((x) => x.id), ['s.roof']);
  assert.equal(s.car, 's.box');
  assert.deepEqual(s.devices.map((d) => d.name), ['Wallbox', 'heat pump', 'heat pump', 's.tv']);
});

test('works without settings and reports unknown names', () => {
  const s = readSources(PREFS, NONE, assert.fail);
  assert.deepEqual(s.dailySolar, s.solar);
  assert.equal(s.car, null);
  const log = [];
  const wrong = readSources(PREFS, parseSettings('{"dailySolar": "Garage", "car": "Tesla", "groups": {"x": ["y"]}}'), (m) => log.push(m));
  assert.deepEqual(wrong.dailySolar, wrong.solar);
  assert.deepEqual(log.map((m) => m.match(/"(.*)"/)[1]).sort(), ['Garage', 'Tesla', 'y']);
});
