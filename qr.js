/*
 * A QR code from text, without a library. Byte mode, error correction M,
 * versions 1 to 10, so up to 213 characters. qr(text) gives rows of 0 and 1.
 */
function qr(text) {
  const data = new TextEncoder().encode(text);
  // per version: check bytes per block, then [blocks, data bytes] groups
  const SPEC = [
    [10, [1, 16]],
    [16, [1, 28]],
    [26, [1, 44]],
    [18, [2, 32]],
    [24, [2, 43]],
    [16, [4, 27]],
    [18, [4, 31]],
    [22, [2, 38], [2, 39]],
    [22, [3, 36], [2, 37]],
    [26, [4, 43], [1, 44]],
  ];
  const room = (s) => s.slice(1).reduce((a, [n, k]) => a + n * k, 0);
  const v = SPEC.findIndex((s, i) => data.length + (i < 9 ? 2 : 3) <= room(s)) + 1;
  if (!v) throw Error('Too long for a label. Use a shorter name or ID.');
  const [ec, ...groups] = SPEC[v - 1],
    total = room(SPEC[v - 1]);

  /* The text as bytes, padded to fill the code */
  let bits = '0100' + data.length.toString(2).padStart(v < 10 ? 8 : 16, '0');
  for (const b of data) bits += b.toString(2).padStart(8, '0');
  bits += '0000'.slice(0, total * 8 - bits.length);
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const bytes = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let p = 0xec; bytes.length < total; p ^= 0xec ^ 0x11) bytes.push(p);

  /* Reed-Solomon check bytes, so a scratched label still reads */
  const exp = [],
    log = [];
  for (let i = 0, x = 1; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
  }
  const mul = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let gen = [1];
  for (let i = 0; i < ec; i++) {
    const next = [...gen, 0];
    gen.forEach((g, j) => (next[j + 1] ^= mul(g, exp[i])));
    gen = next;
  }
  const blocks = [];
  let at = 0;
  for (const [n, k] of groups)
    for (let i = 0; i < n; i++) {
      const d = bytes.slice(at, (at += k)),
        r = [...d, ...Array(ec).fill(0)];
      for (let j = 0; j < k; j++) {
        const f = r[j];
        if (f) gen.forEach((g, q) => (r[j + q] ^= mul(g, f)));
      }
      blocks.push([d, r.slice(k)]);
    }
  const out = [];
  for (const part of [0, 1])
    for (let i = 0; i < 50; i++) for (const b of blocks) if (i < b[part].length) out.push(b[part][i]);

  /* The fixed patterns */
  const N = 17 + 4 * v,
    m = Array.from({ length: N }, () => Array(N).fill(null)),
    set = (r, c, on) => r >= 0 && c >= 0 && r < N && c < N && (m[r][c] = on ? 1 : 0);
  for (const [r, c] of [
    [0, 0],
    [0, N - 7],
    [N - 7, 0],
  ])
    for (let i = -1; i < 8; i++)
      for (let j = -1; j < 8; j++) {
        const d = Math.max(Math.abs(i - 3), Math.abs(j - 3));
        set(r + i, c + j, d !== 2 && d < 4);
      }
  const mid = [[], [18], [22], [26], [30], [34], [22, 38], [24, 42], [26, 46], [28, 50]][v - 1],
    spots = v > 1 ? [6, ...mid] : [];
  for (const r of spots)
    for (const c of spots)
      if (m[r][c] === null)
        for (let i = -2; i < 3; i++)
          for (let j = -2; j < 3; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  for (let i = 8; i < N - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const check = (x, poly, n) => {
    let r = x << n;
    for (let i = 31 - Math.clz32(r); i >= n; i = 31 - Math.clz32(r)) r ^= poly << (i - n);
    return (x << n) | r;
  };
  if (v > 6) {
    const w = check(v, 0x1f25, 12);
    for (let i = 0; i < 18; i++) {
      set((i / 3) | 0, N - 11 + (i % 3), (w >> i) & 1);
      set(N - 11 + (i % 3), (i / 3) | 0, (w >> i) & 1);
    }
  }
  const format = (g, mask) => {
    const w = check(mask, 0x537, 10) ^ 0x5412, // level M is 00
      put = (r, c, i) => (g[r][c] = (w >> i) & 1);
    for (let i = 0; i < 15; i++) {
      if (i < 6) put(i, 8, i);
      else if (i < 8) put(i + 1, 8, i);
      else if (i < 9) put(8, 7, i);
      else put(8, 14 - i, i);
      if (i < 8) put(8, N - 1 - i, i);
      else put(N - 15 + i, 8, i);
    }
    g[N - 8][8] = 1;
  };
  format(m, 0); // reserves the places
  const free = m.map((r) => r.map((c) => c === null));

  /* The data, in a zigzag from the bottom right */
  const stream = out.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));
  let k = 0,
    up = true;
  for (let c = N - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < N; i++)
      for (const x of [c, c - 1]) {
        const r = up ? N - 1 - i : i;
        if (free[r][x]) m[r][x] = stream[k++] || 0;
      }
    up = !up;
  }

  /* Of the eight masks, take the one that is easiest to scan */
  const MASK = [
    (r, c) => (r + c) % 2,
    (r) => r % 2,
    (r, c) => c % 3,
    (r, c) => (r + c) % 3,
    (r, c) => (((r / 2) | 0) + ((c / 3) | 0)) % 2,
    (r, c) => ((r * c) % 2) + ((r * c) % 3),
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2,
  ];
  const cost = (g) => {
    let p = 0,
      dark = 0;
    for (const lines of [g, g[0].map((_, i) => g.map((r) => r[i]))])
      for (const l of lines) {
        const s = l.join('');
        for (const run of s.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
        p += 40 * (s.match(/(?=10111010000|00001011101)/g) || []).length;
      }
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        dark += g[r][c];
        if (r && c && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1])
          p += 3;
      }
    return p + 10 * Math.floor(Math.abs((dark * 20) / (N * N) - 10));
  };
  let best;
  MASK.forEach((f, i) => {
    const g = m.map((row, r) => row.map((b, c) => (free[r][c] && !f(r, c) ? b ^ 1 : b)));
    format(g, i);
    const p = cost(g);
    if (!best || p < best.p) best = { p, g };
  });
  return best.g;
}

if (typeof module !== 'undefined') module.exports = { qr };
