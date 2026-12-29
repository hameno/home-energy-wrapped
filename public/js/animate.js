const COUNT = 1300;
/** Longer than every animation in main.css. */
const ALL = 3000;

/** Each card plays its animation once, when it comes into view. The movements are in main.css. */
export function animate(main) {
  main.classList.add('animated');
  const counters = new Map([...main.querySelectorAll('.big')].map((el) => [el, countUp(el.firstChild)]));
  const observer = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    observer.unobserve(target);
    target.classList.add('play');
    target.querySelectorAll('.big').forEach((el) => counters.get(el)());
    // From now on, a chart that is drawn again after a change of size stays still.
    setTimeout(() => target.classList.add('done'), ALL);
  }), { root: main, threshold: 0.6 });
  [...main.children].forEach((section) => observer.observe(section));
}

const browser = { now: () => performance.now(), frame: (f) => requestAnimationFrame(f) };

/** Shows 0 at first. The returned function counts up to the number in the text. */
export function countUp(node, { now, frame } = browser) {
  const text = node.data, number = text.match(/[\d,.]*\d/)[0];
  const value = Number(number.replaceAll(',', '')), digits = number.split('.')[1]?.length ?? 0;
  const show = (n) => {
    node.data = text.replace(number, n.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  };
  show(0);
  return () => {
    const start = now();
    const step = (time) => {
      const t = Math.min(1, Math.max(0, time - start) / COUNT);
      if (t === 1) {
        node.data = text;
        return;
      }
      show(value * (1 - (1 - t) ** 4));
      frame(step);
    };
    frame(step);
  };
}
