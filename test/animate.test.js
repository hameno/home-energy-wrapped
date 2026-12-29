import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countUp } from '../public/js/animate.js';

test('counts up to exactly the number on the card', () => {
  let time = 0, next = null;
  const clock = { now: () => time, frame: (f) => { next = f; } };
  for (const [text, zero] of [['6,780', '0'], ['50.9', '0.0'], ['€6.11', '€0.00'], ['CHF\u00a01,234.50', 'CHF\u00a00.00'], ['0', '0']]) {
    const node = { data: text };
    const play = countUp(node, clock);
    assert.equal(node.data, zero);
    play();
    const seen = [];
    for (let i = 0; next && i < 1000; i++) {
      const f = next;
      next = null;
      time += 16;
      f(time);
      seen.push(Number(node.data.replace(/[^\d.]/g, '')));
    }
    assert.equal(node.data, text);
    assert.ok(seen.length * 16 < 3000, 'within 3 seconds');
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'never counts down');
  }
});
