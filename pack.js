/*
 * Keeping the sound and packing it. Nothing here sends anything: the package is
 * a zip file that you share or save yourself.
 */

/* The recordings themselves, as files, in the browser's own database */
const Sounds = {
  open() {
    return (this.db ??= new Promise((ok, no) => {
      const q = indexedDB.open('rotor', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('sounds');
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    }).catch((e) => {
      this.db = null;
      throw e;
    }));
  },
  async run(mode, f) {
    const t = (await this.open()).transaction('sounds', mode),
      q = f(t.objectStore('sounds'));
    return new Promise((ok, no) => {
      t.oncomplete = () => ok(q.result);
      t.onabort = t.onerror = () => no(t.error || q.error);
    });
  },
  put(id, bytes) {
    navigator.storage?.persist?.().catch(() => {});
    return this.run('readwrite', (s) => s.put(bytes, id));
  },
  get(id) {
    return this.run('readonly', (s) => s.get(id));
  },
  remove(id) {
    return this.run('readwrite', (s) => s.delete(id));
  },
};

/* 16-bit mono wav */
function wavFile(x, fs) {
  const b = new DataView(new ArrayBuffer(44 + x.length * 2)),
    s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF');
  b.setUint32(4, 36 + x.length * 2, true);
  s(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, fs, true);
  b.setUint32(28, fs * 2, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  s(36, 'data');
  b.setUint32(40, x.length * 2, true);
  x.forEach((v, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Uint8Array(b.buffer);
}

/* Vibration as a table: seconds and three axes in m/s2 */
function motionFile(chans, fs) {
  const o = ['seconds,x,y,z'];
  for (let i = 0; i < chans[0].length; i++)
    o.push([(i / fs).toFixed(4), ...chans.map((c) => c[i].toFixed(5))].join());
  return new TextEncoder().encode(o.join('\n') + '\n');
}

/* One csv cell. A leading = + - or @ in text would run as a formula in Excel. */
const cell = (v) => {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  const t = (/^[=+\-@\t\r]/.test(v) ? "'" : '') + v;
  return /[",\n\r;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});

/* A plain zip without compression. files: [{ name, data: Uint8Array, t }] */
function zipFile(files) {
  const parts = [],
    list = [];
  let at = 0;
  for (const { name, data, t } of files) {
    const n = new TextEncoder().encode(name),
      d = new Date(t);
    let c = 0xffffffff;
    for (const v of data) c = CRC[(c ^ v) & 255] ^ (c >>> 8);
    const mid = new DataView(new ArrayBuffer(26));
    mid.setUint16(0, 20, true);
    mid.setUint16(2, 0x800, true); // names are utf-8
    mid.setUint16(6, (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), true);
    mid.setUint16(8, ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), true);
    mid.setUint32(10, ~c >>> 0, true);
    mid.setUint32(14, data.length, true);
    mid.setUint32(18, data.length, true);
    mid.setUint16(22, n.length, true);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, at, true);
    list.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), mid.buffer, tail.buffer, n);
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4]), mid.buffer, n, data);
    at += 30 + n.length + data.length;
  }
  const size = list.reduce((a, p) => a + p.byteLength, 0),
    end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...list, end.buffer], { type: 'application/zip' });
}

if (typeof module !== 'undefined') module.exports = { wavFile, motionFile, cell, zipFile };
