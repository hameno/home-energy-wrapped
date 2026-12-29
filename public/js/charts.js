import { hours } from './cards.js';

/** Each function returns the content of an SVG of w x h pixels. All values are numbers. */
const r = (n) => n.toFixed(1);
const label = (x, y, text, anchor = 'middle') => `<text x="${r(x)}" y="${r(y)}" text-anchor="${anchor}">${text}</text>`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PANELS = [['#8fd3ff', '#06263f'], ['#0b463f', '#ffd21f'], ['#c9164f', '#fff'], ['#d9c7ff', '#5b2be0']];

export const charts = {
  /** The year as four large digits, with a sun as the zero. */
  digits({ year }, w, h) {
    const cw = w / 2, ch = h / 2, size = Math.min(cw * 1.25, ch * 1.12);
    return [...String(year)].map((digit, i) => {
      const x = (i % 2) * cw, y = Math.floor(i / 2) * ch, mx = x + cw / 2, my = y + ch / 2, [bg, ink] = PANELS[i];
      const R = Math.min(cw, ch) * 0.45, a = R * 0.56;
      const rays = Array.from({ length: 24 }, (_, k) => {
        const t = (k / 24) * 2 * Math.PI, b = k % 2 ? R * 0.86 : R;
        return `<path d="M${r(mx + a * 1.2 * Math.cos(t))} ${r(my + a * 1.2 * Math.sin(t))}L${r(mx + b * Math.cos(t))} ${r(my + b * Math.sin(t))}"/>`;
      }).join('');
      const shape = digit === '0'
        ? `<g class="rays" stroke="${ink}" stroke-width="${r(R * 0.075)}" stroke-linecap="round">${rays}</g><circle cx="${r(mx)}" cy="${r(my)}" r="${r(a)}" fill="${ink}"/>`
        : `<text x="${r(mx)}" y="${r(my + size * 0.35)}" text-anchor="middle" style="font-size:${r(size)}px;font-weight:900;fill:${ink}">${digit}</text>`;
      return `<g class="pop" style="--i:${i}"><rect x="${r(x)}" y="${r(y)}" width="${r(cw + 0.5)}" height="${r(ch + 0.5)}" fill="${bg}"/>${shape}</g>`;
    }).join('');
  },

  /** A sun with one ray per day, January at the top, clockwise. */
  year({ days }, w, h) {
    const R = Math.min(w * 0.54, h / 1.36), a = R * 0.3, cx = w / 2, cy = (h - R * 1.36) / 2 + R * 0.36;
    const max = Math.max(...days, 1);
    const angle = (day) => (day / 365) * 2 * Math.PI - Math.PI / 2;
    const rays = days.map((v, i) => {
      const t = angle(i), b = a + 4 + ((R - a - 4) * v) / max;
      return `<path class="ray" pathLength="1" style="--t:${r(i / days.length * 100)}" d="M${r(cx + a * Math.cos(t))} ${r(cy + a * Math.sin(t))}L${r(cx + b * Math.cos(t))} ${r(cy + b * Math.sin(t))}"/>`;
    }).join('');
    const names = [['Jan', 10], ['Apr', 105], ['Jul', 196], ['Oct', 288]]
      .map(([n, day]) => label(cx + a * 0.74 * Math.cos(angle(day)), cy + a * 0.74 * Math.sin(angle(day)) + 5, n)).join('');
    return `<g stroke="#e8420e" stroke-width="${r(Math.max(1.4, a * 0.015))}" stroke-linecap="round">${rays}</g>` +
      `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(a)}" fill="#c93406"/><g style="color:#fff">${names}</g>`;
  },

  /** The yield of the sunniest day as a hill. */
  day({ sunniest: { hours: v, peak } }, w, h) {
    const base = h - 24, top = 34;
    const X = (t) => ((t - 4) / 18) * w, Y = (x) => base - ((base - top) * x) / peak.kwh;
    const pts = [[4.5, 0], ...Array.from({ length: 17 }, (_, i) => [i + 5.5, v[i + 5]]), [22, 0]];
    const at = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))];
    let path = `M${r(X(4.5))} ${r(base)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = at(i - 1), [x1, y1] = at(i), k = (x1 - x0) / 3;
      const c0 = Math.max(0, y0 + (y1 - at(i - 2)[1]) / 6), c1 = Math.max(0, y1 - (at(i + 1)[1] - y0) / 6);
      path += `C${r(X(x0 + k))} ${r(Y(c0))} ${r(X(x1 - k))} ${r(Y(c1))} ${r(X(x1))} ${r(Y(y1))}`;
    }
    const middle = Math.max(90, Math.min(w - 90, X((peak.from + peak.to) / 2)));
    return `<path class="hill" d="${path}Z" fill="#ffd21f"/>` +
      `<g class="late">${label(middle, top - 13, `${peak.kwh.toFixed(1)} at ${hours(peak.from, peak.to)}`)}</g>` +
      [[6, '6 am'], [12, 'Noon'], [18, '6 pm']].map(([t, l]) => label(X(t), base + 18, l)).join('');
  },

  /** Sun and battery for each hour without the grid. */
  run({ offGrid: { series, start } }, w, h) {
    const max = Math.max(...series.map(([a, b]) => a + b), 0.1), base = h - 22, s = w / series.length, bar = s * 0.78;
    let out = '';
    series.forEach(([sun, battery], i) => {
      const grow = `class="grow" style="--t:${r((i / series.length) * 100)}"`;
      const a = (sun / max) * (base - 4), b = (battery / max) * (base - 4);
      if (a > 0) out += `<rect ${grow} x="${r(i * s)}" y="${r(base - a)}" width="${r(bar)}" height="${r(a)}" fill="#ffd21f"/>`;
      if (b > 0) out += `<rect ${grow} x="${r(i * s)}" y="${r(base - a - b)}" width="${r(bar)}" height="${r(b)}" fill="#6ff0bd"/>`;
    });
    let last = -Infinity;
    series.forEach((_, i) => {
      const t = new Date(start + i * 3_600_000), x = (i + 0.5) * s;
      if (t.getHours() !== 13 || x - last < 40 || x < 16 || x > w - 16) return;
      out += label(x, h - 4, DAYS[t.getDay()]);
      last = x;
    });
    return out;
  },

  /** What each hour of the most expensive day cost. */
  hour({ dearest: { dayCosts, start } }, w, h) {
    const base = h - 24, top = 20, s = (w - 44) / 24, at = new Date(start).getHours(), max = Math.max(...dayCosts);
    const bars = dayCosts.map((v, i) => {
      const y = Math.max(2, ((base - top) * v) / max);
      return `<rect class="grow${i === at ? ' last' : ''}" style="--t:${r(i * 2.5)}" x="${r(22 + i * s)}" y="${r(base - y)}" width="${r(s - 3)}" height="${r(y)}" rx="2" fill="${i === at ? '#ffe14d' : '#ff8fb0'}"/>`;
    }).join('');
    const right = at < 14;
    return bars + `<g class="late">${label(22 + (right ? at + 1 : at) * s + (right ? 6 : -8), top + 12, hours(at, at + 1), right ? 'start' : 'end')}</g>` +
      label(22, base + 18, 'Midnight', 'start') + label(22 + 12 * s, base + 18, 'Noon') + label(22 + 24 * s, base + 18, 'Midnight', 'end');
  },
};
