import { animate } from './animate.js';
import { cards } from './cards.js';
import { charts } from './charts.js';

const $ = (id) => document.getElementById(id);
const PROBLEMS = {
  loading: 'The numbers are being loaded from Home Assistant.',
  'token-missing': 'The access token for Home Assistant is missing. Set it as HA_TOKEN.',
  'token-rejected': 'Home Assistant rejected the access token. Set a new one as HA_TOKEN.',
  unreachable: 'Home Assistant cannot be reached at the moment.',
};

async function start() {
  let answer;
  try {
    answer = await (await fetch('/api/wrapped')).json();
  } catch {
    answer = { data: null, problem: 'offline' };
  }
  if (!answer.data) {
    $('wait').textContent = `${PROBLEMS[answer.problem] ?? 'The app cannot be reached.'} This page checks again by itself.`;
    setTimeout(start, 10_000);
    return;
  }
  show(answer);
}

function show({ data, loadedAt, problem }) {
  const main = $('cards');
  main.innerHTML = cards(data).join('');
  if (problem) $('stale').textContent = `, loaded ${new Date(loadedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;

  const paint = (svg) => {
    if (svg.clientWidth && svg.clientHeight) svg.innerHTML = charts[svg.dataset.chart](data, svg.clientWidth, svg.clientHeight);
  };
  const observer = new ResizeObserver((entries) => entries.forEach((e) => paint(e.target)));
  main.querySelectorAll('svg[data-chart]').forEach((svg) => observer.observe(svg));
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) animate(main);
  navigation(main);
}

function navigation(main) {
  const sections = [...main.children], nav = $('nav'), last = sections.length - 1;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  $('dots').innerHTML = sections.map(() => '<li></li>').join('');
  const update = () => {
    current = Math.max(0, Math.min(last, Math.round(main.scrollLeft / main.clientWidth)));
    [...$('dots').children].forEach((dot, i) => dot.classList.toggle('on', i <= current));
    nav.style.color = getComputedStyle(sections[current]).color;
    $('prev').disabled = current === 0;
    $('next').disabled = current === last;
  };
  const go = (i) => main.scrollTo({ left: Math.max(0, Math.min(last, i)) * main.clientWidth, behavior: still.matches ? 'auto' : 'smooth' });
  main.addEventListener('scroll', update, { passive: true });
  $('prev').onclick = () => go(current - 1);
  $('next').onclick = () => go(current + 1);
  addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    go(current + (e.key === 'ArrowRight' ? 1 : -1));
  });
  nav.hidden = false;
  update();
}

start();
