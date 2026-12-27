/* node --test */
const test = require('node:test');
const assert = require('node:assert');
const { analyze, compare } = require('../core.js');

/* A made-up pump: a hum, some noise and a thump per turn */
function pump(seed, { speed = 24.6, hiss = 0, gain = 1 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const fs = 16000;
  const x = new Float32Array(fs * 8);
  for (let i = 0; i < x.length; i++) {
    const t = i / fs;
    const thump = Math.exp(-((t * speed) % 1) * 9);
    x[i] = gain * (0.05 * Math.sin(2 * Math.PI * speed * t) + 0.02 * rnd() * (1 + 3 * thump));
    x[i] += gain * hiss * Math.sin(2 * Math.PI * 2900 * t) * thump;
  }
  return analyze([x], fs, 'sound');
}
const healthy = [11, 222, 3333, 44444].map((s) => pump(s));

test('finds the rhythm', () => assert.ok(Math.abs(pump(5).rhythm[0].f - 24.6) < 0.05));
test('finds a tone', () => {
  const x = Float32Array.from({ length: 80000 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 16000));
  assert.ok(Math.abs(analyze([x], 16000, 'sound').tones[0].f - 440) < 0.1);
});
test('healthy is normal', () => assert.equal(compare(pump(77), healthy).state, 'in'));
test('louder is not sicker', () => assert.equal(compare(pump(77, { gain: 4 }), healthy).state, 'in'));
test('3% slower is outside', () => {
  const c = compare(pump(77, { speed: 23.86 }), healthy);
  assert.equal(c.state, 'out');
  assert.ok(Math.abs(c.rh.pct + 3) < 0.2);
});
test('a new hiss is noticed', () => {
  const c = compare(pump(77, { hiss: 0.1 }), healthy);
  assert.notEqual(c.state, 'in');
  assert.ok(c.bands.some((b) => b.out && b.f > 2000));
});
test('two healthy recordings are too few', () =>
  assert.equal(compare(pump(77), healthy.slice(0, 2)).state, 'few'));
test('vibration takes three axes', () => {
  const ax = [0, 1, 2].map((k) =>
    Float32Array.from({ length: 600 }, (_, i) => (k + 1) * Math.sin((2 * Math.PI * 12 * i) / 60)),
  );
  assert.ok(Math.abs(analyze(ax, 60, 'vibration').tones[0].f - 12) < 0.05);
});
