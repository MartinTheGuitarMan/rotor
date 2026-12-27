/*
 * The exam: 68 clips of a real diesel generator. Run it before and after you
 * change a rule.   node bench/bench.js
 *
 * Each clip is compared with the healthy clips from the other recordings, so
 * no clip is ever its own reference.
 */
const fs = require('fs');
const path = require('path');
const { analyze, compare } = require('../core.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f));

const RATE = 5000;
const LEN = 10 * RATE;
const buf = read('clips.i16');
const clips = JSON.parse(read('clips.json')).map((c, i) => {
  const x = new Float32Array(LEN);
  for (let j = 0; j < LEN; j++) x[j] = buf.readInt16LE((i * LEN + j) * 2) * c.scale;
  return { ...c, ...analyze([x], RATE, 'sound') };
});
const healthy = clips.filter((c) => c.label === 'Normal');
const table = {};
for (const c of clips) {
  const r = compare(
    c,
    healthy.filter((h) => h.recording !== c.recording),
  );
  const row = (table[c.label] ??= { normal: 0, 'slightly unusual': 0, outside: 0 });
  row[{ in: 'normal', edge: 'slightly unusual', out: 'outside' }[r.state]]++;
}
console.table(table);
