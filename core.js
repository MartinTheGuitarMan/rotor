/*
 * Rotor's measuring and its verdict. Plain maths, no libraries, no AI.
 *
 *   const rec = analyze([samples], sampleRate, 'sound')
 *   const result = compare(rec, [healthy1, healthy2, healthy3])
 *   result.state  'few' under 3 healthy recordings, else 'in', 'edge' or 'out'
 *   result.bands  the difference per frequency band, with its limit
 *   result.rh     the difference in rhythm
 *
 * Rules: a band is out when it differs by more than 4 dB and more than 3
 * standard deviations of the healthy ones. One band out is 'edge', two or more
 * is 'out'. So is a rhythm that is off by over 1%, or 3 times the healthy spread.
 */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let L = 2; L <= n; L <<= 1) {
    const h = L >> 1,
      c = new Float64Array(h),
      s = new Float64Array(h);
    for (let k = 0; k < h; k++) {
      c[k] = Math.cos((2 * Math.PI * k) / L);
      s[k] = -Math.sin((2 * Math.PI * k) / L);
    }
    for (let i = 0; i < n; i += L)
      for (let k = 0; k < h; k++) {
        const a = i + k,
          b = a + h,
          x = re[b] * c[k] - im[b] * s[k],
          y = re[b] * s[k] + im[b] * c[k];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
}
const mean = (a) => {
    let s = 0;
    for (const v of a) s += v;
    return s / a.length;
  },
  median = (a) => {
    const b = Float64Array.from(a).sort(),
      m = b.length >> 1;
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  },
  dB = (p) => 10 * Math.log10(p + 1e-14),
  pow2 = (n) => 2 ** Math.floor(Math.log2(n));
/* Power per hertz, averaged over overlapping windows (Welch) */
function psd(x, fs, want) {
  const N = Math.min(want, pow2(x.length)),
    w = new Float64Array(N),
    p = new Float64Array(N / 2);
  let u = 0,
    c = 0;
  for (let i = 0; i < N; i++) {
    w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
    u += w[i] ** 2;
  }
  for (let s = 0; s + N <= x.length; s += N / 2) {
    const r = new Float64Array(N),
      m = new Float64Array(N);
    let a = 0;
    for (let i = 0; i < N; i++) a += x[s + i];
    a /= N;
    for (let i = 0; i < N; i++) r[i] = (x[s + i] - a) * w[i];
    fft(r, m);
    for (let i = 1; i < N / 2; i++) p[i] += 2 * (r[i] ** 2 + m[i] ** 2);
    c++;
  }
  for (let i = 0; i < N / 2; i++) p[i] /= c * u * fs;
  return { p, df: fs / N };
}
/* The n strongest tones between lo and hi, with their height over the noise */
function peaks(x, fs, lo, hi, n) {
  let L = Math.min(x.length, 262144),
    o = (x.length - L) >> 1,
    N = 2 ** Math.ceil(Math.log2(L * 2)),
    r = new Float64Array(N),
    m = new Float64Array(N),
    a = 0;
  for (let i = 0; i < L; i++) a += x[o + i];
  a /= L;
  for (let i = 0; i < L; i++) r[i] = (x[o + i] - a) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / L));
  fft(r, m);
  const df = fs / N,
    i0 = Math.max(1, Math.ceil(lo / df)),
    i1 = Math.min(N / 2 - 2, Math.floor(hi / df)),
    A = [];
  for (let i = i0 - 1; i <= i1 + 1; i++) A.push(Math.hypot(r[i], m[i]));
  if (A.length < 5) return [];
  const fl = median(A) + 1e-12,
    c = [];
  for (let i = 1; i < A.length - 1; i++) if (A[i] > A[i - 1] && A[i] >= A[i + 1]) c.push(i);
  c.sort((p, q) => A[q] - A[p]);
  const out = [],
    gap = (2.5 * fs) / L;
  for (const i of c) {
    const f = (i0 - 1 + i) * df;
    if (out.some((q) => Math.abs(q.f - f) < gap)) continue;
    const l = Math.log(A[i - 1] + 1e-12),
      k = Math.log(A[i] + 1e-12),
      z = Math.log(A[i + 1] + 1e-12),
      d = l - 2 * k + z ? (0.5 * (l - z)) / (l - 2 * k + z) : 0;
    out.push({ f: f + d * df, s: 20 * Math.log10(A[i] / fl) });
    if (out.length === n) break;
  }
  return out;
}
/* How the high-pitched part swells and fades. Its peaks are the machine's rhythm. */
function envelope(x, fs) {
  const h = Math.floor(fs / 250),
    n = Math.floor(x.length / h),
    e = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = Math.max(1, i * h); j < (i + 1) * h; j++) s += (x[j] - x[j - 1]) ** 2;
    e[i] = Math.sqrt(s / h);
  }
  return { e, r: fs / h };
}
/* chans: one array for sound, three axes for vibration */
function analyze(chans, fs, kind) {
  const snd = kind === 'sound',
    ps = chans.map((c) => psd(c, fs, snd ? pow2(fs * 0.75) : 512)),
    df = ps[0].df,
    p = ps[0].p.map((_, i) => ps.reduce((s, q) => s + q.p[i], 0)),
    top = Math.min(snd ? 16000 : 1e9, fs * 0.45);
  let tot = 0;
  for (let i = 1; i < p.length; i++) tot += p[i] * df;
  const bands = [];
  for (let k = snd ? 14 : 0; k < 43; k++) {
    const f = 10 ** (k / 10),
      a = f / 10 ** 0.05,
      b = f * 10 ** 0.05;
    if (b > top) break;
    const i = Math.ceil(a / df),
      j = Math.ceil(b / df);
    if (i < 1 || j - i < (snd ? 2 : 1)) continue;
    let s = 0;
    for (let q = i; q < j; q++) s += p[q];
    bands.push({ f: Math.round(f * 10) / 10, db: dB(s * df) });
  }
  const main = chans.reduce((a, b) => {
      const v = (c) => {
        const m = mean(c);
        let s = 0;
        for (const y of c) s += (y - m) ** 2;
        return s;
      };
      return v(b) > v(a) ? b : a;
    }),
    tones = peaks(main, fs, snd ? 20 : 1, top, 8);
  let rhythm = tones.slice(0, 6);
  if (snd) {
    const v = envelope(main, fs);
    rhythm = peaks(v.e, v.r, 0.8, 60, 6);
  }
  const lo = snd ? 20 : 0.8,
    curve = [];
  for (let i = 0; i < 160; i++) {
    const a = lo * (top / lo) ** (i / 160),
      b = lo * (top / lo) ** ((i + 1) / 160);
    let m = 0;
    for (
      let q = Math.max(1, Math.floor(a / df));
      q <= Math.min(p.length - 1, Math.max(Math.floor(a / df), Math.floor(b / df)));
      q++
    )
      m = Math.max(m, p[q]);
    curve.push(Math.round(dB(m) * 10) / 10);
  }
  return {
    kind,
    fs: Math.round(fs * 10) / 10,
    dur: chans[0].length / fs,
    level: dB(tot),
    rms: Math.sqrt(tot),
    bands,
    tones,
    rhythm,
    curve,
    lo,
    top,
  };
}
/* Shape is compared, not loudness: a phone held closer is louder, not sicker. */
function compare(rec, hs) {
  hs = hs.filter((h) => h.kind === rec.kind);
  const n = hs.length;
  if (!n) return { n };
  const get = (h, f) => h.bands.find((b) => b.f === f)?.db,
    F = rec.bands.map((b) => b.f).filter((f) => hs.every((h) => get(h, f) != null)),
    flat = (a) => {
      const m = median(a);
      return a.map((v) => v - m);
    };
  if (F.length < 3) return { n: 0 };
  const mu = F.map((f) => mean(hs.map((h) => get(h, f)))),
    H = hs.map((h) => flat(F.map((f, i) => get(h, f) - mu[i]))),
    d = flat(F.map((f, i) => get(rec, f) - mu[i]));
  const bands = F.map((f, i) => {
    const sd = n > 1 ? Math.sqrt(H.reduce((s, h) => s + h[i] ** 2, 0) / (n - 1)) : 0,
      lim = Math.max(4, 3 * sd);
    return { f, d: d[i], lim, out: Math.abs(d[i]) > lim };
  });
  const near = (r, f) =>
    r.rhythm.filter((q) => Math.abs(q.f / f - 1) < 0.08 && q.s > 12).sort((a, b) => b.s - a.s)[0]?.f;
  let rh = null;
  for (const c of hs[0].rhythm.slice(0, 3)) {
    const v = hs.map((h) => near(h, c.f)),
      now = near(rec, c.f);
    if (v.some((q) => q == null) || c.s < 15) continue;
    const m = mean(v),
      sp = Math.max(...v.map((q) => Math.abs(q / m - 1))),
      pct = now == null ? null : (now / m - 1) * 100;
    rh = {
      ref: m,
      now,
      pct,
      lim: Math.max(1, 300 * sp),
      out: now == null || Math.abs(pct) > Math.max(1, 300 * sp),
    };
    break;
  }
  const o = bands.filter((b) => b.out).length,
    lv = rec.level - mean(hs.map((h) => h.level));
  return {
    n,
    bands,
    rh,
    level: lv,
    state: n < 3 ? 'few' : o >= 2 || rh?.out ? 'out' : o === 1 ? 'edge' : 'in',
  };
}
if (typeof module !== 'undefined') module.exports = { analyze, compare };
