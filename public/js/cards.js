/** Texts of the cards. Returns one <section> per card as HTML. */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);
const num = (n) => Math.round(n).toLocaleString('en');
const one = (n) => n.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const names = (list) => list.map(esc).join(', ').replace(/, ([^,]*)$/, ' and $1');
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (n, currency) => n.toLocaleString('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
const nb = (s) => s.replaceAll(' ', '\u00a0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WORDS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayMonth = (d) => nb(`${d.getDate()} ${MONTHS[d.getMonth()]}`);
const longDay = (d) => `${DAYS[d.getDay()]}, ${dayMonth(d)}`;
const clock = (h) => nb(`${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`);
/** 13, 15 becomes "1 to 3 pm" */
export function hours(from, to) {
  const same = (from % 24 < 12) === (to % 24 < 12);
  return `${same ? from % 12 || 12 : clock(from)} to ${clock(to)}`;
}

const section = (id, body) => `<section id="${id}">${body}</section>`;
const none = (title, text) => `<h2>${title}</h2><p class="none">${text}</p><div class="pic"></div>`;
const pic = (chart, label, cls = '') => `<div class="pic ${cls}"><svg data-chart="${chart}" role="img" aria-label="${label}"></svg></div>`;

export function cards(d) {
  const { has } = d;
  return [
    intro(d),
    has.solar && solarYear(d),
    has.solar && sunniestDay(d),
    has.offGrid && offGrid(d),
    has.price && dearestHour(d),
    has.devices && devices(d),
    summary(d),
  ].filter(Boolean);
}

function intro({ year, has }) {
  return section('intro', `<h1>Energy Wrapped</h1>
    ${pic('digits', String(year))}
    <p>${has.solar && has.price ? 'Your year at home, from the sunniest day to the most expensive hour.' : 'Your year in energy at home.'}</p>`);
}

function solarYear({ months, solar, until, year }) {
  const end = new Date(until - 1);
  const over = until >= new Date(year + 1, 0, 1).getTime();
  let compare = '';
  if (months.length > 1) {
    const best = months.indexOf(Math.max(...months)), worst = months.indexOf(Math.min(...months));
    if (best !== worst) compare = ` ${MONTHS[best]} brought ${num(months[best])} kWh, ${MONTHS[worst]} only ${num(months[worst])}.`;
  }
  return section('sun', `<h2>Every ray is one day of your solar power</h2>
    ${pic('year', 'One ray per day of the year, as long as that day’s solar yield')}
    <div class="big long">${num(solar.daily)}<small>kWh</small></div>
    <p>The longer the ray, the more solar power that day.${compare}</p>
    <p class="fine">${over ? `All of ${year}` : `${year} up to ${dayMonth(end)}`}<span id="stale"></span></p>`);
}

function sunniestDay({ sunniest, months, solar }) {
  if (!sunniest) return section('day', none('Your sunniest day', 'is still to come.'));
  const beaten = months.filter((m) => m < sunniest.kwh);
  const remark = beaten.length ? `<p>More than all of ${MONTHS[months.indexOf(Math.max(...beaten))]}, in a single day.</p>` : '';
  return section('day', `<h2>Your sunniest day was ${longDay(parseDay(sunniest.date))}</h2>
    <div class="big">${one(sunniest.kwh)}<small>kWh</small></div>${remark}
    ${pic('day', `Solar yield per hour, highest at ${one(sunniest.peak.kwh)} kWh from ${hours(sunniest.peak.from, sunniest.peak.to)}`)}
    <p class="fine">${names(solar.dailyNames) || 'Solar power'}, kWh per hour</p>`);
}

function offGrid({ offGrid: o, has }) {
  if (!o) return section('run', none('Hours without the grid', 'There has not been a full one yet.'));
  const days = Math.floor(o.hours / 24);
  const title = days >= 2 ? `For ${WORDS[days] ?? days} days, you needed nothing from the grid` : 'Your longest time without anything from the grid';
  const a = new Date(o.start), b = new Date(o.end);
  return section('run', `<h2>${title}</h2>
    <div class="big">${num(o.hours)}<small>${o.hours === 1 ? 'hour' : 'hours'}</small></div>
    <p>From ${longDay(a)}, ${clock(a.getHours())} to ${longDay(b)}, ${clock(b.getHours())}.</p>
    ${pic('run', 'Where the power came from in each hour', 'in')}
    <div class="legend">${has.solar ? '<span style="--c:#ffd21f">Sun</span>' : ''}${has.battery ? '<span style="--c:#6ff0bd">Battery</span>' : ''}</div>
    <p class="fine">Hours in which the meter counted 0.0 kWh of import</p>`);
}

function dearestHour({ dearest: x, currency }) {
  if (!x) return section('hour', none('Your most expensive hour', 'There is no hour with a price yet.'));
  const t = new Date(x.start), h = t.getHours();
  const price = `${money(x.price, currency)} per kWh`, cost = money(x.cost, currency);
  const remark = x.cheapestOfDay
    ? `The twist: it was the cheapest power of that day, at ${price}. You just used a lot of it.`
    : `Power cost ${price} at that time.`;
  const parts = [['Car', x.split.car, '#ffe14d'], ['Battery', x.split.battery, '#ffb3c9'], ['House', x.split.house, '#fff']]
    .filter(([, v]) => v > 0)
    .map(([n, v, c]) => `<div style="flex-grow:${v};background:${c}">${n}<br>${one(v)}</div>`).join('');
  return section('hour', `<h2>Your most expensive hour cost</h2>
    <div class="big${cost.length > 6 ? ' long' : ''}">${cost}</div>
    <p>${longDay(t)}, ${hours(h, h + 1)}. ${remark}</p>
    ${pic('hour', 'Grid cost per hour on that day')}
    <div class="split">${parts}</div>
    <p class="fine">Where the ${one(x.kwh)} kWh went</p>`);
}

function devices({ devices: list }) {
  if (!list.length) return section('dev', none('Your biggest consumer', 'No device has been measured yet.'));
  const [first, second] = list;
  const ratio = second && first.kwh / second.kwh;
  const items = list.map(({ name, kwh }, i) => {
    const share = (kwh / first.kwh) * 100;
    const inside = i === 0 || (share > 50 && name.length < 14);
    const label = i === 0 ? '' : `<b>${inside ? '' : `${esc(upper(name))} `}${num(kwh)}</b>`;
    return `<li style="--i:${list.length - 1 - i}"><i style="width:calc(${(share * 0.94).toFixed(1)}% + 22px)">${inside ? esc(upper(name)) : ''}</i>${label}</li>`;
  }).join('');
  return section('dev', `<h2>Nothing used more power than your ${esc(first.name)}</h2>
    <div class="big long">${num(first.kwh)}<small>kWh</small></div>
    ${ratio >= 1.1 ? `<p>${one(ratio)} times as much as the ${esc(second.name)}.</p>` : ''}
    <div class="pic in"><ol>${items}</ol></div>
    <p class="fine">kWh, among the devices with their own meter</p>`);
}

function summary({ year, has, currency, solar, sunniest, offGrid: o, dearest, devices: list, grid }) {
  const tile = (cls, label, value) => `<div class="${cls}"><span>${label}</span><b>${value}</b></div>`;
  const day = sunniest && parseDay(sunniest.date), cost = dearest ? money(dearest.cost, currency) : '–';
  return section('all', `<h2>Your ${year} in energy</h2>
    <div class="tiles">
      ${has.solar ? tile('t-sun', solar.names.length > 1 ? `Solar: ${names(solar.names)}` : 'Solar power', `${num(solar.total)} <small>kWh</small>`) : ''}
      ${has.solar ? tile('t-day', 'Sunniest day', day ? nb(`${day.getDate()} ${MONTHS[day.getMonth()].slice(0, 3)}`) : '–') : ''}
      ${has.offGrid ? tile('t-run', 'Without the grid', `${num(o?.hours ?? 0)} <small>hours</small>`) : ''}
      ${has.price ? tile(cost.length > 6 ? 't-hour long' : 't-hour', 'Most expensive hour', cost) : ''}
      ${has.devices ? tile('t-dev', 'Biggest consumer', list.length ? esc(upper(list[0].name)) : '–') : ''}
    </div>
    ${has.grid ? `<p>You bought ${num(grid.bought)} kWh from the grid${grid.sold > 0 ? ` and sold ${num(grid.sold)} kWh back` : ''}.</p>` : ''}
    ${has.solar ? '' : `<p class="fine">${year}<span id="stale"></span></p>`}`);
}
