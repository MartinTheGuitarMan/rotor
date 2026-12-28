const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { wavFile, motionFile, cell, zipFile } = require('../pack.js');

test('zip opens in another program, with names and content intact', async () => {
  const wav = wavFile(Float32Array.of(0, 0.5, -1, 2), 48000);
  const blob = zipFile([
    { name: 'recordings/Kylpump-å_1.wav', data: wav, t: Date.now() },
    { name: 'empty.csv', data: new Uint8Array(0), t: Date.now() },
  ]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rotor-'));
  const file = path.join(dir, 'a.zip');
  fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
  const py = `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print(z.namelist(), len(z.read(z.namelist()[0])))`;
  const out = execFileSync('python3', ['-c', py, file], { env: { ...process.env, PYTHONUTF8: '1' } });
  assert.equal(out.toString().trim(), "['recordings/Kylpump-å_1.wav', 'empty.csv'] 52");
  fs.rmSync(dir, { recursive: true });
});
test('cells are quoted and cannot run as formulas', () => {
  assert.equal(cell('75% load, "calm"'), '"75% load, ""calm"""');
  assert.equal(cell('=1+1'), "'=1+1");
  assert.equal(cell(-3.5), '-3.5');
  assert.equal(cell(null), '');
});
test('vibration table has time and three axes', () => {
  const a = Float32Array.of(1, 2);
  assert.equal(
    new TextDecoder().decode(motionFile([a, a, a], 50)),
    'seconds,x,y,z\n0.0000,1.00000,1.00000,1.00000\n0.0200,2.00000,2.00000,2.00000\n',
  );
});
