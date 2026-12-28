const test = require('node:test');
const assert = require('node:assert');
const { qr } = require('../qr.js');

test('sizes follow the length, and too long is refused', () => {
  assert.equal(qr('a').length, 21);
  assert.equal(qr('x'.repeat(213)).length, 57);
  assert.throws(() => qr('x'.repeat(214)), /Too long/);
});
test('known code: every module of "a" as made by another program', () => {
  const rows = qr('a').map((r) => parseInt(r.join(''), 2));
  assert.deepEqual(
    rows,
    [
      2083711, 1070657, 1530461, 1529437, 1526109, 1066561, 2086271, 6144, 1070798, 1246137, 380256, 701418,
      1735679, 6405, 2084510, 1066055, 1527452, 1526760, 1526715, 1066984, 2086182,
    ],
  );
});
