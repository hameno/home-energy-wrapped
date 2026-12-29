const HOUR = 3_600_000;
const round = (n, digits = 3) => Number(n.toFixed(digits));
const sum = (rows) => rows.reduce((s, r) => s + (r.change ?? 0), 0);
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const byStart = (rows, key = 'change') => new Map(rows.filter((r) => r[key] != null).map((r) => [r.start, r[key]]));

/** The year so far, and in January the year that just ended. */
export function yearToShow(now) {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Everything the cards show. `stats` holds hourly rows per statistic: { start, change } or { start, mean }. */
export function computeWrapped({ year, now, stats, sources, currency }) {
  const { solar, dailySolar, imports, exports, charge, discharge, car, devices } = sources;
  const total = (ids) => ids.reduce((s, id) => s + sum(stats[id] ?? []), 0);
  const ids = (list) => list.map((s) => s.id);
  const daily = together(ids(dailySolar), stats);
  const bought = metered(ids(imports), stats);
  const until = [...daily, ...bought].reduce((a, r) => Math.max(a, r.start + HOUR), 0) || now;
  const days = dailyTotals(year, until, daily);
  const priced = imports.length > 0 && imports.every((s) => s.priceId || s.price != null);
  return {
    year,
    until,
    currency,
    has: {
      solar: solar.length > 0,
      grid: imports.length > 0,
      offGrid: imports.length > 0 && solar.length + discharge.length > 0,
      price: priced,
      devices: devices.length > 0,
      battery: discharge.length > 0,
    },
    days,
    months: monthlyTotals(year, until, days),
    solar: {
      daily: round(total(ids(dailySolar)), 1),
      total: round(total(ids(solar)), 1),
      dailyNames: names(dailySolar),
      names: names(solar),
    },
    sunniest: findSunniest(daily),
    offGrid: solar.length + discharge.length ? findOffGrid(bought, daily, together(discharge, stats)) : null,
    dearest: priced ? findDearest(bought, costs(imports, stats, bought), together(car ? [car] : [], stats), together(charge, stats)) : null,
    devices: rankDevices(devices, stats),
    grid: { bought: round(total(ids(imports)), 1), sold: round(total(exports), 1) },
  };
}

/** Names of the sources, or none if one of them has no name. */
const names = (list) => (list.every((s) => s.name) ? list.map((s) => s.name) : []);

/** Hourly sum of several statistics. A missing value counts as nothing. */
function together(ids, stats) {
  const hours = new Map();
  for (const id of ids) for (const r of stats[id] ?? []) hours.set(r.start, (hours.get(r.start) ?? 0) + (r.change ?? 0));
  return [...hours].sort(([a], [b]) => a - b).map(([start, change]) => ({ start, change }));
}

/** Like together(), but an hour is null if a meter that has started has no value for it. */
function metered(ids, stats) {
  const meters = ids.map((id) => ({ from: stats[id]?.[0]?.start ?? Infinity, values: byStart(stats[id] ?? []) }));
  return together(ids, stats).map(({ start, change }) => {
    const complete = meters.every((m) => start < m.from || m.values.has(start));
    return { start, change: complete ? change : null };
  });
}

/** The amount paid and the price for each hour in which all of it is known. */
function costs(imports, stats, bought) {
  const meters = imports.map((s) => ({ values: byStart(stats[s.id] ?? []), prices: s.priceId ? byStart(stats[s.priceId] ?? [], 'mean') : null, fixed: s.price }));
  const priceOf = (m, start) => (m.prices ? m.prices.get(start) : m.fixed);
  const result = new Map();
  for (const { start } of bought) {
    const parts = meters.filter((m) => m.values.has(start)).map((m) => ({ kwh: m.values.get(start), price: priceOf(m, start) }));
    if (parts.every((p) => p.price != null)) result.set(start, parts.reduce((s, p) => s + p.kwh * p.price, 0));
  }
  // Prices of a day can only be compared if there is one that changes.
  return { paid: result, prices: meters.length === 1 && meters[0].prices ? meters[0].prices : new Map() };
}

/** One number for each day from 1 January until the last day with data. */
function dailyTotals(year, until, rows) {
  const totals = new Map();
  for (const r of rows) totals.set(dayKey(r.start), (totals.get(dayKey(r.start)) ?? 0) + (r.change ?? 0));
  const days = [];
  for (const d = new Date(year, 0, 1); d.getFullYear() === year && d.getTime() < until; d.setDate(d.getDate() + 1)) {
    days.push(round(totals.get(dayKey(d.getTime())) ?? 0, 1));
  }
  return days;
}

/** Only months that are over, so that a started one is never called the weakest. */
function monthlyTotals(year, until, days) {
  const months = [];
  let first = 0;
  for (let m = 0; m < 12 && new Date(year, m + 1, 1).getTime() <= until; m++) {
    const length = new Date(year, m + 1, 0).getDate();
    months.push(round(days.slice(first, first + length).reduce((a, b) => a + b, 0), 1));
    first += length;
  }
  return months;
}

function hoursOfDay(rows, key, value) {
  const hours = Array(24).fill(0);
  for (const r of rows) if (dayKey(r.start) === key) hours[new Date(r.start).getHours()] += value(r);
  return hours.map((v) => round(v, 2));
}

function findSunniest(rows) {
  const totals = new Map();
  for (const r of rows) totals.set(dayKey(r.start), (totals.get(dayKey(r.start)) ?? 0) + (r.change ?? 0));
  const [date, kwh] = [...totals].reduce((a, b) => (b[1] > a[1] ? b : a), [null, 0]);
  if (!date) return null;
  const hours = hoursOfDay(rows, date, (r) => r.change ?? 0);
  const top = Math.max(...hours);
  const from = hours.indexOf(top);
  let to = from + 1;
  while (hours[to] === top) to++;
  return { date, kwh: round(kwh, 1), hours, peak: { kwh: top, from, to } };
}

function findOffGrid(imports, solar, battery) {
  let best = null, run = null, previous = null;
  for (const r of imports) {
    if (r.change == null || round(r.change) > 0) {
      run = null;
    } else {
      if (!run || r.start - previous !== HOUR) run = { start: r.start, hours: 0 };
      run.hours++;
      if (!best || run.hours > best.hours) best = { ...run };
    }
    previous = r.start;
  }
  if (!best) return null;
  const sun = byStart(solar), stored = byStart(battery);
  const series = Array.from({ length: best.hours }, (_, i) => {
    const t = best.start + i * HOUR;
    return [round(sun.get(t) ?? 0, 2), round(stored.get(t) ?? 0, 2)];
  });
  return { hours: best.hours, start: best.start, end: best.start + best.hours * HOUR, series };
}

const follows = (r, previous) => previous.change != null && r.start - previous.start === HOUR;

function findDearest(imports, { paid: amounts, prices }, car, battery) {
  // After a gap, the first value covers all missing hours, so it belongs to no single hour.
  const paid = imports
    .filter((r, i) => r.change != null && amounts.has(r.start) && (i === 0 || follows(r, imports[i - 1])))
    .map((r) => ({ start: r.start, kwh: r.change, cost: amounts.get(r.start) }));
  const top = paid.reduce((a, b) => (b.cost > (a?.cost ?? 0) ? b : a), null);
  if (!top) return null;
  const day = dayKey(top.start);
  const toCar = Math.min(byStart(car).get(top.start) ?? 0, top.kwh);
  const toBattery = Math.min(byStart(battery).get(top.start) ?? 0, top.kwh - toCar);
  const pricesOfDay = [...prices].filter(([t]) => dayKey(t) === day).map(([, p]) => p);
  const own = prices.get(top.start) ?? top.cost / top.kwh;
  return {
    start: top.start,
    cost: top.cost,
    kwh: round(top.kwh, 1),
    price: own,
    cheapestOfDay: pricesOfDay.length > 1 && own <= Math.min(...pricesOfDay),
    split: { car: round(toCar, 1), battery: round(toBattery, 1), house: round(top.kwh - toCar - toBattery, 1) },
    dayCosts: hoursOfDay(paid, day, (r) => r.cost),
  };
}

function rankDevices(devices, stats) {
  const totals = new Map();
  for (const { id, name } of devices) {
    totals.set(name, (totals.get(name) ?? 0) + sum(stats[id] ?? []));
  }
  return [...totals]
    .map(([name, kwh]) => ({ name, kwh: round(kwh, 1) }))
    .filter((d) => d.kwh > 0)
    .sort((a, b) => b.kwh - a.kwh)
    .slice(0, 7);
}
