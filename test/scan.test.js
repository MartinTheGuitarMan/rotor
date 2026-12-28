const test = require('node:test'),
  assert = require('node:assert');
const { readLabel } = require('../scan.js');
test('a Rotor label is recognized, other codes are not', () => {
  assert.deepEqual(readLabel('https://x.io/rotor/#id=P-12&n=Kitchen%20fan'), { id: 'P-12', name: 'Kitchen fan' });
  assert.deepEqual(readLabel('https://x.io/rotor/#n=Fl%C3%A4kt'), { id: '', name: 'Fläkt' });
  for (const t of ['P-1234', 'https://maker.com/serial/99', 'https://maker.com/#top', 'A#n=1'])
    assert.equal(readLabel(t), null);
});
