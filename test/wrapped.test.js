process.env.TZ = 'Europe/Berlin';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeWrapped, yearToShow } from '../src/wrapped.js';

const HOUR = 3_600_000;
const at = (...a) => new Date(...a).getTime();

/** Hourly rows from `start`. null leaves a gap. */
const rows = (start, values, key = 'change') =>
  values.flatMap((v, i) => (v === null ? [] : [{ start: start + i * HOUR, [key]: v }]));

const SOURCES = {
  solar: [{ id: 'roof', name: 'Roof' }, { id: 'fence', name: 'Fence' }],
  dailySolar: [{ id: 'roof', name: 'Roof' }],
  imports: [{ id: 'import', priceId: 'price', price: null }],
  exports: ['export'], charge: ['charge'], discharge: ['discharge'], car: 'car', devices: [],
};
const compute = (stats, over = {}) =>
  computeWrapped({ year: 2026, now: at(2026, 11, 29, 11), stats, sources: { ...SOURCES, ...over }, currency: 'EUR' });

test('shows the past year in January', () => {
  assert.equal(yearToShow(new Date(2026, 11, 29)), 2026);
  assert.equal(yearToShow(new Date(2027, 0, 31, 23)), 2026);
  assert.equal(yearToShow(new Date(2027, 1, 1)), 2027);
});

test('finds the sunniest day from the chosen solar sources', () => {
  const roof = [...rows(at(2026, 4, 20, 12), [5, 6, 6, 4]), ...rows(at(2026, 5, 1, 12), [7, 1])];
  const { sunniest, solar } = compute({
    roof: roof,
    fence: rows(at(2026, 5, 1, 12), [30]),
  });
  assert.equal(sunniest.date, '2026-05-20');
  assert.equal(sunniest.kwh, 21);
  assert.deepEqual([sunniest.peak.kwh, sunniest.peak.from, sunniest.peak.to], [6, 13, 15]);
  assert.equal(sunniest.hours[12], 5);
  assert.equal(solar.daily, 29);
  assert.equal(solar.total, 59);
  const all = compute({ roof, fence: rows(at(2026, 5, 1, 12), [30]) }, { dailySolar: SOURCES.solar });
  assert.deepEqual([all.sunniest.date, all.sunniest.kwh, all.solar.daily], ['2026-06-01', 38, 59]);
});

test('finds the longest run without import', () => {
  const start = at(2026, 2, 28, 20); // crosses the change to summer time
  const { offGrid } = compute({
    import: rows(start, [0.1, 0, 0, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0]),
    roof: rows(start, Array(14).fill(1)),
    discharge: rows(start, Array(14).fill(0.5)),
  });
  assert.equal(offGrid.hours, 8);
  assert.equal(offGrid.start, start + 4 * HOUR);
  assert.equal(offGrid.end, start + 12 * HOUR);
  assert.deepEqual(offGrid.series[0], [1, 0.5]);
  assert.equal(offGrid.series.length, 8);
});

test('ends a run where data is missing', () => {
  const { offGrid } = compute({ import: rows(at(2026, 2, 1), [0, 0, 0, null, 0, 0]) });
  assert.equal(offGrid.hours, 3);
  assert.equal(compute({ import: rows(at(2026, 2, 1), [1, 1]) }).offGrid, null);
});

test('finds the hour with the highest amount paid', () => {
  const start = at(2026, 10, 10);
  const { dearest } = compute({
    import: rows(start, [2, 10, 16, 1]),
    price: rows(start, [0.4, 0.39, 0.38, 1.3], 'mean'),
    car: rows(start, [0, 8, 10, 0]),
    charge: rows(start, [0, 0, 4, 0]),
  });
  assert.equal(dearest.start, start + 2 * HOUR);
  assert.ok(Math.abs(dearest.cost - 6.08) < 1e-9);
  assert.deepEqual(dearest.split, { car: 10, battery: 4, house: 2 });
  assert.equal(dearest.cheapestOfDay, true);
  assert.equal(dearest.dayCosts.length, 24);
  assert.equal(dearest.dayCosts[0], 0.8);
});

test('leaves out hours without a price and after missing data', () => {
  const start = at(2026, 10, 10);
  const { dearest } = compute({
    import: rows(start, [2, 50, 1, null, 40, 3]),
    price: rows(start, [0.4, null, 0.5, 0.5, 0.5, 0.5], 'mean'),
  });
  assert.equal(dearest.start, start + 5 * HOUR);
  assert.equal(dearest.cheapestOfDay, false);
  assert.equal(compute({}).dearest, null);
});

test('works with a fixed price and with several meters', () => {
  const start = at(2026, 10, 10);
  const fixed = compute({ import: rows(start, [2, 10]) }, { imports: [{ id: 'import', priceId: null, price: 0.3 }] }).dearest;
  assert.equal(fixed.cost, 3);
  assert.equal(fixed.cheapestOfDay, false, 'with one price no hour is the cheapest');

  const imports = [{ id: 'day', priceId: null, price: 0.5 }, { id: 'night', priceId: null, price: 0.1 }];
  const two = compute({ day: rows(start, [0, 2, 0, 0, 3]), night: rows(start, [9, 1, 0, null, 0]) }, { imports });
  assert.equal(two.dearest.start, start + HOUR);
  assert.ok(Math.abs(two.dearest.cost - 1.1) < 1e-9);
  assert.ok(Math.abs(two.dearest.price - 1.1 / 3) < 1e-9);
  assert.equal(two.offGrid.hours, 1, 'an hour in which one meter has no value proves nothing');
  assert.equal(two.grid.bought, 15);

  assert.equal(compute({ import: rows(start, [2]) }, { imports: [{ id: 'import', priceId: null, price: null }] }).has.price, false);
});

test('counts the devices of a group together', () => {
  const start = at(2026, 0, 1);
  const devices = [{ id: 'car', name: 'Wallbox' }, { id: 'a', name: 'heat pump' }, { id: 'b', name: 'heat pump' }, { id: 'none', name: 'Unplugged' }];
  const result = compute({ car: rows(start, [5]), a: rows(start, [4, 1]), b: rows(start, [2]) }, { devices });
  assert.deepEqual(result.devices, [{ name: 'heat pump', kwh: 7 }, { name: 'Wallbox', kwh: 5 }]);
});
