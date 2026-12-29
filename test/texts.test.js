process.env.TZ = 'Europe/Berlin';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cards } from '../public/js/cards.js';

const at = (...a) => new Date(...a).getTime();
const data = (over = {}) => ({
  year: 2026,
  currency: 'EUR',
  has: { solar: true, grid: true, offGrid: true, price: true, devices: true, battery: true },
  until: at(2026, 11, 29, 11),
  days: Array(363).fill(10),
  months: Array(11).fill(300).with(0, 45).with(5, 1050),
  solar: { daily: 6250, total: 6600, dailyNames: ['Roof'], names: ['Roof', 'Fence'] },
  sunniest: { date: '2026-06-03', kwh: 48.2, hours: Array(24).fill(1), peak: { kwh: 6, from: 13, to: 15 } },
  offGrid: { hours: 122, start: at(2026, 3, 10, 5), end: at(2026, 3, 15, 7), series: Array(122).fill([0, 0.5]) },
  dearest: {
    start: at(2026, 10, 10, 3), cost: 5.30, kwh: 16, price: 0.331, cheapestOfDay: true,
    split: { car: 10, battery: 4, house: 2 }, dayCosts: Array(24).fill(0.5),
  },
  devices: [{ name: 'heat pump', kwh: 2900 }, { name: 'Wallbox', kwh: 1800 }],
  grid: { bought: 4900, sold: 1500 },
  ...over,
});
const text = (d) => cards(d).join('\n').replaceAll('\u00a0', ' ');

test('tells the results of 2026 as in the design', () => {
  const t = text(data());
  for (const part of ['6,250', 'June brought 1,050 kWh, January only 45', 'Wednesday, 3 June', '48.2', 'For five days', '122',
    'From Friday, 10 April, 5 am to Wednesday, 15 April, 7 am', '€5.30', 'Tuesday, 10 November, 3 to 4 am', 'at €0.33 per kWh',
    'than your heat pump', '1.6 times as much as the Wallbox', '6,600', '4,900', '1,500', '2026 up to 29 December', 'Roof, kWh per hour', 'Solar: Roof and Fence', '>Heat pump<']) {
    assert.ok(t.includes(part), part);
  }
  assert.equal(cards(data()).length, 7);
});

test('opens with the year under review', () => {
  for (const year of [2026, 2027]) {
    const first = cards(data({ year }))[0];
    assert.ok(first.includes('Energy Wrapped'));
    assert.ok(first.includes(`aria-label="${year}"`));
    assert.doesNotMatch(first.replaceAll(/<[^>]+>/g, ''), /\d/);
  }
});

test('leaves out cards that the home has no sources for', () => {
  const none = { solar: false, grid: false, offGrid: false, price: false, devices: false, battery: false };
  const ids = (has) => cards(data({ has: { ...none, ...has } })).map((c) => c.match(/id="(\w+)"/)[1]);
  assert.deepEqual(ids({}), ['intro', 'all']);
  assert.deepEqual(ids({ solar: true }), ['intro', 'sun', 'day', 'all']);
  assert.deepEqual(ids({ offGrid: true }), ['intro', 'run', 'all']);
  assert.deepEqual(ids({ price: true }), ['intro', 'hour', 'all']);
  assert.deepEqual(ids({ devices: true }), ['intro', 'dev', 'all']);
  const t = text(data({ has: { ...none, grid: true, devices: true } }));
  assert.doesNotMatch(t, /[Ss]olar|[Ss]unniest|expensive|Without the grid/);
  assert.match(t, /You bought 4,900/);
  assert.equal(t.match(/id="stale"/g).length, 1);
  assert.equal(text(data()).match(/id="stale"/g).length, 1);
});

test('shows amounts in the currency of the home', () => {
  assert.match(text(data({ currency: 'USD' })), /\$5\.30/);
  const chf = text(data({ currency: 'CHF' }));
  assert.match(chf, /CHF 5\.30/);
  assert.doesNotMatch(chf, /€/);
});

test('makes a remark only when it is true', () => {
  assert.match(text(data()), /cheapest power of that day/);
  assert.match(text(data()), /More than all of January/);
  const other = data({
    months: Array(11).fill(300),
    dearest: { ...data().dearest, cheapestOfDay: false },
    offGrid: { ...data().offGrid, hours: 7, series: Array(7).fill([0, 0.5]) },
  });
  assert.doesNotMatch(text(other), /cheapest power/);
  assert.doesNotMatch(text(other), /More than all of/);
  assert.doesNotMatch(text(other), /days, you needed/);
});

test('copes with results that do not exist yet', () => {
  const t = text(data({ sunniest: null, offGrid: null, dearest: null, devices: [], months: [] }));
  assert.doesNotMatch(t, /undefined|NaN|null/);
});

test('shows names from Home Assistant as text, never as markup', () => {
  const t = text(data({ devices: [{ name: '<img src=x>', kwh: 5 }, { name: 'A & "B"', kwh: 1 }] }));
  assert.ok(!t.includes('<img'));
  assert.ok(t.includes('&lt;img src=x&gt;'));
  assert.ok(t.includes('A &amp; &quot;B&quot;'));
});
