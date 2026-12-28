/*
 * The page: recording, drawing, saving. The measuring and the verdict are in
 * core.js, the optional model is in ai.js, files and packing in pack.js.
 */
const $ = (i) => document.getElementById(i),
  css = (v) => {
    const e = document.createElement('i');
    e.style.color = `var(${v})`;
    document.body.append(e);
    const c = getComputedStyle(e).color;
    e.remove();
    return c;
  },
  n1 = (v, d = 1) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }),
  fq = (f) => (f >= 1000 ? n1(f / 1000, 2) + ' kHz' : n1(f, f < 100 ? 2 : 0) + ' Hz');
const KEY = 'rotor.v1';
let db = { machines: [] };
try {
  db = JSON.parse(localStorage.getItem(KEY)) || db;
} catch {}
let unsaved = false;
const store = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    unsaved = false;
    return true;
  } catch {
    unsaved = true;
    say('This browser would not save it. Make a backup before you close the page.');
    return false;
  }
};
/* A scanned label can open Rotor in a second tab. Read what the other one saved before changing anything. */
const sync = () => {
  try {
    if (!unsaved) db = JSON.parse(localStorage.getItem(KEY)) || db;
  } catch {}
};
const say = (t) => {
  $('msg').textContent = t;
};
/* A made-up pump, so the page opens with something to look at */
function sim(seed, sick) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5,
    fs = 16000,
    x = new Float32Array(fs * 8),
    f = 24.6 * (sick ? 0.972 : 1 + 0.002 * rnd());
  let lp = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / fs,
      k = (t * f) % 1,
      w = rnd();
    lp += 0.2 * (w - lp);
    x[i] =
      0.05 * Math.sin(6.283 * f * t) +
      0.03 * Math.sin(6.283 * f * 6 * t) +
      0.012 * Math.sin(6.283 * f * 14 * t) +
      0.05 * lp * (1 + 1.5 * Math.exp(-k * 9)) +
      0.006 * w +
      (sick ? 0.09 * Math.sin(6.283 * 2900 * t) * Math.exp(-k * 40) + 0.02 * w : 0);
  }
  return { chans: [x], fs };
}
const demo = {
  id: 'demo',
  name: 'Simulated pump (example)',
  about: 'Centrifugal water pump, electric motor, nominal 1,475 rpm, steady load',
  recs: [],
};
[11, 222, 3333, 44444].forEach((s, i) => {
  const q = sim(s);
  demo.recs.push({ ...analyze(q.chans, q.fs, 'sound'), t: Date.now() - 864e5 * (4 - i), tag: 'healthy' });
});
let cur = null,
  raw = null,
  whole = null,
  kind = 'sound',
  secs = 10,
  busy = false,
  mid = 'demo';
try {
  mid = localStorage.getItem(KEY + '.sel') || 'demo';
} catch {}
const M = () => (mid === 'demo' ? demo : db.machines.find((m) => m.id === mid) || demo),
  healthy = () => M().recs.filter((r) => r.tag === 'healthy');

/* The needle follows the verdict rule: 0 to .5 is inside normal, to .67 one band out, above that outside */
const turn = (p) => {
    $('needle').style.transform = `rotate(${-120 + 240 * Math.max(-0.03, Math.min(1.02, p))}deg)`;
  },
  live = (p) => {
    $('dial').classList.add('live');
    $('lamp').dataset.on = 'live';
    $('verdict').textContent = kind === 'sound' ? 'Listening' : 'Hold still';
    turn(p);
  };
function gauge(c) {
  $('dial').classList.remove('live');
  const st = c?.state;
  $('lamp').dataset.on = st === 'few' ? '' : st || '';
  if (!st || st === 'few') return turn(-0.03);
  const q = c.bands.map((b) => Math.abs(b.d) / b.lim).sort((a, b) => b - a),
    h = c.rh ? (c.rh.now == null ? 3 : Math.abs(c.rh.pct) / c.rh.lim) : 0;
  turn(
    st === 'in'
      ? Math.max(q[0], h) * 0.5
      : st === 'edge'
        ? 0.52 + Math.min(1, q[0] - 1) * 0.13
        : 0.7 + Math.min(1, (Math.max(q[1] || 0, h) - 1) / 2) * 0.29,
  );
}
function ctx(c) {
  const r = devicePixelRatio || 1,
    w = c.clientWidth,
    h = c.clientHeight;
  c.width = w * r;
  c.height = h * r;
  const g = c.getContext('2d');
  g.scale(r, r);
  g.font = '13px Geist,system-ui,sans-serif';
  return { g, w, h };
}
function drawScale(now) {
  const { g, w, h } = ctx($('scale')),
    A = now || cur;
  if (!A || !w) return;
  const ink = css('--ink'),
    dim = css('--dim'),
    B = h - 30,
    X = (f) => (w * Math.log(f / A.lo)) / Math.log(A.top / A.lo),
    v = A.curve,
    mx = Math.max(...v),
    mn = mx - 70;
  const ref = !now && healthy().filter((r) => r.kind === A.kind && Math.abs(r.top - A.top) < 1);
  if (ref?.length) {
    g.fillStyle = css('--norm');
    g.beginPath();
    const lo = [],
      hi = [];
    for (let i = 0; i < 160; i++) {
      const q = ref.map((r) => r.curve[i] + A.level - r.level);
      lo.push(Math.min(...q));
      hi.push(Math.max(...q));
    }
    const Y = (d) => Math.max(0, Math.min(B, B - ((d - mn) / 75) * B));
    hi.forEach((d, i) => g.lineTo((i / 159) * w, Y(d + 1)));
    for (let i = 159; i >= 0; i--) g.lineTo((i / 159) * w, Y(lo[i] - 1));
    g.fill();
  }
  g.strokeStyle = ink;
  g.lineWidth = 1.8;
  g.beginPath();
  v.forEach((d, i) => g.lineTo((i / 159) * w, Math.max(2, Math.min(B, B - ((d - mn) / 75) * B))));
  g.stroke();
  g.fillStyle = ink;
  g.fillRect(0, B, w, 2);
  g.fillStyle = dim;
  g.lineWidth = 1;
  g.strokeStyle = ink;
  for (let e = 0; e < 5; e++)
    for (let m = 1; m < 10; m++) {
      const f = m * 10 ** e;
      if (f < A.lo || f > A.top) continue;
      g.beginPath();
      g.moveTo(X(f), B);
      g.lineTo(X(f), B + (m === 1 ? 11 : m === 5 ? 8 : 5));
      g.stroke();
      if (m === 1 || (m === 3 && w > 500)) {
        const s = f >= 1000 ? f / 1000 + 'k' : '' + f;
        g.textAlign = X(f) > w - 24 ? 'right' : X(f) < 12 ? 'left' : 'center';
        g.fillText(s + (X(f) > w - 70 && m === 1 ? ' Hz' : ''), X(f), h - 3);
      }
    }
  const t = A.tones?.[0];
  if (t) {
    g.fillStyle = css('--hot');
    const x = X(t.f);
    g.fillRect(x - 1.5, 0, 3, B);
    g.beginPath();
    g.moveTo(x - 7, 0);
    g.lineTo(x + 7, 0);
    g.lineTo(x, 11);
    g.fill();
  }
}
function drawDiff(c) {
  const { g, w, h } = ctx($('diff')),
    b = c.bands;
  if (!w) return;
  const R = Math.max(12, ...b.map((q) => Math.min(30, Math.abs(q.d) + 2))),
    m = (h - 22) / 2,
    W = w / b.length;
  b.forEach((q, i) => {
    g.fillStyle = css('--norm');
    const l = (q.lim / R) * m;
    g.fillRect(i * W + 1, m - l, W - 2, 2 * l);
    g.fillStyle = css(q.out && c.n >= 3 ? '--hot' : '--ink');
    const y = (Math.max(-R, Math.min(R, q.d)) / R) * m;
    g.fillRect(i * W + W * 0.3, y > 0 ? m - y : m, W * 0.4, Math.max(2, Math.abs(y)));
    if (i % Math.ceil(46 / W) === 0) {
      g.fillStyle = css('--dim');
      g.textAlign = 'left';
      g.fillText(q.f >= 1000 ? Math.round(q.f / 100) / 10 + 'k' : Math.round(q.f), i * W + 1, h - 4);
    }
  });
  g.fillStyle = css('--ink');
  g.fillRect(0, m - 0.5, w, 1);
}
function drawTime() {
  const on = !!raw;
  $('time').hidden = !on;
  if (!on) return;
  const x = raw.chans[0],
    fs = raw.fs,
    { g, w, h } = ctx($('lev'));
  if (!w) return;
  const N = Math.min(300, Math.floor(w / 2)),
    L = [];
  for (let i = 0; i < N; i++) {
    let s = 0,
      a = Math.floor((i * x.length) / N),
      b = Math.floor(((i + 1) * x.length) / N);
    for (const c of raw.chans) {
      let m = 0;
      for (let j = a; j < b; j++) m += c[j];
      m /= b - a;
      for (let j = a; j < b; j++) s += (c[j] - m) ** 2;
    }
    L.push(dB(s / (b - a)));
  }
  const mx = Math.max(...L),
    mn = Math.max(mx - 40, Math.min(...L) - 4);
  g.fillStyle = css('--ink');
  L.forEach((d, i) => {
    const y = Math.max(1, ((d - mn) / (mx - mn + 1)) * (h - 4));
    g.fillRect((i * w) / N, h - y, w / N - 0.6, y);
  });
  const S = ctx($('spg')),
    n = kind_(cur) ? 2048 : 64,
    cols = Math.min(260, Math.floor(S.w / 2)),
    rows = 90,
    Z = [];
  let hi = -1e9;
  for (let i = 0; i < cols; i++) {
    const o = Math.floor((i * (x.length - n)) / cols),
      r = new Float64Array(n),
      m = new Float64Array(n);
    for (let j = 0; j < n; j++) r[j] = x[o + j] * (0.5 - 0.5 * Math.cos((6.2832 * j) / n));
    fft(r, m);
    const c = [];
    for (let k = 0; k < rows; k++) {
      const lo = Math.max(cur.lo, fs / n),
        f = lo * (cur.top / lo) ** (k / rows),
        q = Math.min(n / 2 - 1, Math.max(1, Math.round((f * n) / fs))),
        d = dB(r[q] ** 2 + m[q] ** 2);
      c.push(d);
      if (d > hi) hi = d;
    }
    Z.push(c);
  }
  const ink = css('--ink');
  S.g.fillStyle = ink;
  Z.forEach((c, i) =>
    c.forEach((d, k) => {
      const a = (d - hi + 62) / 62;
      if (a > 0.04) {
        S.g.globalAlpha = a ** 1.6;
        S.g.fillRect((i * S.w) / cols, S.h - ((k + 1) * S.h) / rows, S.w / cols + 0.5, S.h / rows + 0.5);
      }
    }),
  );
  S.g.globalAlpha = 1;
  $('timecap').textContent =
    `Level above, tones below, from ${n1(Math.max(cur.lo, fs / n), 0)} Hz at the bottom to ${fq(cur.top)} at the top. ${n1(cur.dur, 1)} s.`;
  $('lists').textContent = '';
  [
    ['Rhythm: ', cur.rhythm],
    ['Tones: ', cur.tones],
  ].forEach(([a, l]) => {
    const s = document.createElement('span');
    s.textContent =
      a +
      l
        .slice(0, 5)
        .map((q) => fq(q.f))
        .join(', ');
    $('lists').append(s);
  });
}
const kind_ = (r) => r.kind === 'sound';
function words(c) {
  const o = [];
  if (c.rh?.out)
    o.push(
      c.rh.now == null
        ? `The usual rhythm at ${n1(c.rh.ref, 2)} per second is gone.`
        : `Rhythm is ${n1(Math.abs(c.rh.pct))}% ${c.rh.pct > 0 ? 'faster' : 'slower'}: ${n1(c.rh.now, 2)} per second, normally ${n1(c.rh.ref, 2)}.`,
    );
  const z = [
    ['Low (under 200 Hz)', 0, 200],
    ['Middle (200 to 2,000 Hz)', 200, 2000],
    ['High (over 2,000 Hz)', 2000, 1e9],
  ];
  for (const [t, a, b] of z) {
    const q = c.bands
      .filter((v) => v.out && v.f >= a && v.f < b)
      .sort((p, r) => Math.abs(r.d) - Math.abs(p.d));
    if (q.length)
      o.push(
        `${t}: ${q.length} band${q.length > 1 ? 's' : ''} outside normal, most at ${fq(q[0].f)} (${q[0].d > 0 ? '+' : '−'}${n1(Math.abs(q[0].d), 0)} dB).`,
      );
  }
  return o;
}
/*
 * Fixed advice, no AI. This is the file's most useful place to add what you
 * know about your own machines.
 */
function hints(c, kind) {
  const o = [];
  if (c.rh?.out)
    o.push(
      c.rh.now == null
        ? 'Is it running at its usual speed at all? Then look for a part that has stopped.'
        : c.rh.pct < 0
          ? 'Slower: more load than usual, weak supply, a slipping belt, or an engine with a cylinder not pulling.'
          : 'Faster: less load than usual, or someone changed the speed setting.',
    );
  const worst = (a, b, up) => c.bands.some((q) => q.out && q.f >= a && q.f < b && q.d > 0 === up);
  if (kind === 'vibration') {
    if (worst(0, 1e9, true)) o.push('Shakes more: loose mounting, imbalance or misalignment.');
  } else {
    if (worst(0, 200, true))
      o.push('More low sound: loose mounting, imbalance, or something resonating nearby.');
    if (worst(200, 2000, true)) o.push('More middle sound: gears, blades, or a loose cover.');
    if (worst(2000, 1e9, true)) o.push('More high sound: a leak, something rubbing, or a dry bearing.');
    if (worst(0, 1e9, false))
      o.push('Less sound in places: a blocked intake, or something covering the phone.');
  }
  o.push('Before any of that: same speed, same load, same phone spot as the healthy ones?');
  return o;
}
function render() {
  const m = M();
  $('machine').textContent = '';
  [demo, ...db.machines].forEach((q) => {
    const o = new Option(q.name, q.id);
    o.selected = q === m;
    $('machine').add(o);
  });
  if (cur) {
    const r = cur.rhythm[0],
      t = cur.tones[0];
    $('r1').textContent = r ? n1(r.f, 2) + '/s' : '–';
    $('r1s').textContent = r ? n1(r.f * 60, 0) + ' per minute' : 'none found';
    $('big').textContent = r ? n1(r.f * 60, 0) : '–';
    $('r2').textContent = t ? fq(t.f) : '–';
    $('r2s').textContent = t ? n1(t.s, 0) + ' dB over the noise' : '';
    $('r3').textContent = kind_(cur) ? n1(cur.level, 0) + ' dB' : n1(cur.rms, 2);
    $('r3s').textContent = kind_(cur) ? 'relative to full scale' : 'm/s², up to ' + n1(cur.fs / 2, 0) + ' Hz';
  }
  drawScale();
  const c = cur && compare(cur, healthy()),
    V = $('verdict'),
    W = $('why');
  W.textContent = '';
  $('check').hidden = !cur;
  $('diff').hidden = !c?.bands;
  $('graphs').hidden = !cur;
  gauge(c);
  if (!cur) {
    V.textContent = 'Ready';
    $('big').textContent = '–';
  }
  if (cur) {
    if (!c.n)
      ((V.textContent = 'No reference yet'),
        (W.innerHTML =
          '<li>Save this as healthy if the machine runs well now. Three healthy recordings are enough to start.</li>'));
    else {
      V.textContent = {
        few: `${c.n} of 3 healthy recordings`,
        in: 'Nothing to report',
        edge: 'Slightly unusual',
        out: 'Outside normal',
      }[c.state];
      const l =
        c.state === 'few'
          ? [
              `Too few to judge. The chart shows the difference from ${c.n === 1 ? 'the only healthy one' : 'the two you have'}.`,
            ]
          : c.state === 'in'
            ? [`Every band and the rhythm are within what ${c.n} healthy recordings show.`]
            : words(c);
      if (c.state === 'in') l.push('Nothing unusual noticed. That is not proof that it is healthy.');
      if (c.state === 'edge') l.push('One band alone can be chance. Record again before you act.');
      if (Math.abs(c.level) > 6)
        l.push(
          `${n1(Math.abs(c.level), 0)} dB ${c.level > 0 ? 'louder' : 'quieter'} overall. Check the phone's distance first: loudness does not count in the verdict.`,
        );
      l.forEach((t) => {
        const e = document.createElement('li');
        e.textContent = t;
        W.append(e);
      });
      drawDiff(c);
    }
    $('diffcap').textContent = c.bands
      ? 'Difference from healthy in each band, in Hz. The shaded band is normal variation, at least ±4 dB.' +
        (mid === 'demo' ? ' This pump is made up, with a planted fault.' : '')
      : '';
  }
  const hot = cur && (c.state === 'edge' || c.state === 'out');
  $('first').hidden = $('firsth').hidden = !hot;
  $('first').textContent = '';
  if (hot)
    hints(c, cur.kind).forEach((t) => {
      const e = document.createElement('li');
      e.textContent = t;
      $('first').append(e);
    });
  $('ask').hidden = !AI.model || !hot;
  $('share').hidden = !hot;
  if (!ctl) {
    $('exp1').hidden = !cur?.answer || !hot;
    $('ans').textContent = cur?.answer || '';
  }
  if (document.activeElement !== $('about')) $('about').value = m.about || '';
  drawTime();
  $('saveH').disabled = $('saveC').disabled = !cur || mid === 'demo' || cur.saved;
  $('wav').hidden = !raw || cur.kind !== 'sound' || (mid === 'demo' && cur.sim);
  const nh = (k) => m.recs.filter((r) => r.kind === k && r.tag === 'healthy').length;
  $('logp').textContent =
    m === demo
      ? 'Made-up recordings. Add your own machine to start for real.'
      : `Healthy so far: ${nh('sound')} sound, ${nh('vibration')} vibration.`;
  $('log').textContent = '';
  [...m.recs]
    .reverse()
    .slice(0, 40)
    .forEach((r) => {
      const li = document.createElement('li'),
        s = document.createElement('span');
      s.textContent =
        `${new Date(r.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${r.kind} · ${r.tag === 'healthy' ? 'healthy' : r.tag}` +
        (r.rhythm[0] ? ` · ${n1(r.rhythm[0].f, 2)}/s` : '') +
        (r.note ? ` · ${r.note}` : '') +
        (r.raw ? ' · recording kept' : '');
      li.append(s);
      if (m !== demo) {
        const b = document.createElement('button');
        b.textContent = 'Remove';
        b.onclick = () => {
          sync();
          const now = M();
          now.recs = now.recs.filter((q) => (r.id ? q.id !== r.id : q.t !== r.t));
          if (r.raw) Sounds.remove(r.id).catch(() => {});
          unpack();
          store();
          render();
        };
        li.append(b);
      }
      $('log').append(li);
    });
  $('noteb').hidden = m === demo || !cur || cur.saved;
  $('notes').replaceChildren(
    ...[...new Set(m.recs.map((r) => r.note).filter(Boolean))].slice(-8).map((t) => new Option(t, t)),
  );
  $('saveH').hidden = $('saveC').hidden = $('mine').hidden = m === demo;
  $('demom').hidden = m !== demo;
  /* The guide is for newcomers, so it sits high up until there is a machine */
  const spot = m === demo ? $('check') : $('more');
  if ($('how').nextElementSibling !== spot) spot.before($('how'));
  if (document.activeElement !== $('tag')) $('tag').value = m.tag || '';
  /* Until there are three healthy ones, that is the button to press */
  $('check').dataset.next =
    cur && healthy().filter((r) => r.kind === cur.kind).length < 3 ? 'healthy' : 'check';
  drawLabel();
}
function take(chans, fs, k, note, isSim) {
  ctl?.abort();
  raw = { chans, fs };
  cur = { ...analyze(chans, fs, k), t: Date.now(), sim: isSim };
  say(note || '');
  render();
}

const NO =
  'Open this page in Safari or Chrome. Browsers inside other apps often block the sensors, and the page must be https or localhost.';
let AC;
async function recSound() {
  AC = AC || new (window.AudioContext || window.webkitAudioContext)();
  AC.resume();
  if (!navigator.mediaDevices?.getUserMedia) throw Error(NO);
  const st = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    }),
    set = st.getAudioTracks()[0].getSettings?.() || {};
  await AC.resume();
  try {
    const src = AC.createMediaStreamSource(st),
      sp = AC.createScriptProcessor(4096, 1, 1),
      fs = AC.sampleRate,
      need = Math.round(secs * fs),
      out = new Float32Array(need);
    let at = -Math.round(0.4 * fs),
      last = 0; /* skip the tap on the screen */
    await new Promise((ok, no) => {
      const dead = setTimeout(() => no(Error('No sound came in from the microphone.')), (secs + 6) * 1000);
      sp.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < d.length; i++, at++) if (at >= 0 && at < need) out[at] = d[i];
        const now = performance.now();
        if (now - last > 180 && at > 8192) {
          last = now;
          const A = analyze([out.subarray(Math.max(0, at - 16384), Math.min(at, need))], fs, 'sound');
          drawScale(A);
          live((A.level + 75) / 75);
          $('rec').textContent = `Listening, ${Math.max(0, Math.ceil((need - at) / fs))} s`;
        }
        if (at >= need) {
          clearTimeout(dead);
          sp.onaudioprocess = null;
          ok();
        }
      };
      src.connect(sp);
      sp.connect(AC.destination);
    });
    src.disconnect();
    sp.disconnect();
    let clip = 0;
    for (const v of out) if (Math.abs(v) > 0.985) clip++;
    const on = ['echoCancellation', 'noiseSuppression', 'autoGainControl'].filter((k) => set[k] === true),
      notes = [];
    if (clip > fs * 0.001) notes.push('Too loud: the microphone is clipping. Step back and record again.');
    if (on.length)
      notes.push(
        'The phone kept its call filter on (' + on.join(', ') + '), so the machine sound may be altered.',
      );
    take(
      [out],
      fs,
      'sound',
      notes.join(' ') || `Recorded ${secs} s at ${n1(fs / 1000)} kHz, phone filters off.`,
    );
  } finally {
    st.getTracks().forEach((t) => t.stop());
  }
}
async function recMotion() {
  if (!('DeviceMotionEvent' in window)) throw Error('This device has no motion sensor. Use a phone.');
  if (DeviceMotionEvent.requestPermission) {
    let r;
    try {
      r = await DeviceMotionEvent.requestPermission();
    } catch (e) {
      throw Error('Tap Record once more to allow the motion sensor. If that does not help: ' + NO);
    }
    if (r !== 'granted') throw Error('The motion sensor was not allowed.');
  }
  const T = [],
    D = [[], [], []];
  let t0 = 0,
    sway = 0;
  await new Promise((ok, no) => {
    const h = (e) => {
        const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
        if (a?.x == null) return;
        const t = e.timeStamp / 1000;
        if (!t0) t0 = t;
        if (t - t0 < 0.7) return;
        const o = D[0].length - 1,
          v = o < 0 ? 0 : Math.hypot(a.x - D[0][o], a.y - D[1][o], a.z - D[2][o]);
        sway = sway * 0.8 + v * 0.2;
        live(Math.log10(1 + sway * 25) / 2);
        T.push(t);
        D[0].push(a.x);
        D[1].push(a.y);
        D[2].push(a.z);
        $('rec').textContent = `Hold still, ${Math.max(0, Math.ceil(secs + 0.7 - (t - t0)))} s`;
        if (t - t0 >= secs + 0.7) {
          end();
          ok();
        }
      },
      end = () => {
        removeEventListener('devicemotion', h);
        clearTimeout(q);
        clearTimeout(z);
      },
      q = setTimeout(() => {
        if (!t0) {
          end();
          no(Error('No motion data. ' + NO));
        }
      }, 2500),
      z = setTimeout(
        () => {
          end();
          T.length > 60 ? ok() : no(Error('The motion data stopped. Record again.'));
        },
        (secs + 5) * 1000,
      );
    addEventListener('devicemotion', h);
  });
  const du = T[T.length - 1] - T[0],
    fs = (T.length - 1) / du,
    N = Math.floor(du * fs);
  if (fs < 15) throw Error(`Only ${n1(fs, 0)} readings a second, too few to measure vibration.`);
  const R = D.map((d) => {
    const o = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const t = T[0] + i / fs;
      while (j < T.length - 2 && T[j + 1] < t) j++;
      const u = (t - T[j]) / (T[j + 1] - T[j] || 1);
      o[i] = d[j] + (d[j + 1] - d[j]) * Math.min(1, Math.max(0, u));
    }
    const m = mean(o);
    return o.map((v) => v - m);
  });
  take(
    R,
    fs,
    'vibration',
    `${n1(fs, 0)} readings a second, so it sees up to ${n1(fs / 2, 0)} Hz (${n1(fs * 30, 0)} rpm). Faster vibration can show up as a false slow one.`,
  );
}
$('rec').onclick = async () => {
  if (busy) return;
  busy = true;
  whole = null;
  $('part').hidden = true;
  $('rec').disabled = true;
  say('');
  $('big').textContent = '–';
  $('check').hidden = $('graphs').hidden = $('time').hidden = true;
  live(0);
  try {
    await (kind === 'sound' ? recSound() : recMotion());
  } catch (e) {
    say(
      e.name === 'NotAllowedError'
        ? 'The microphone was not allowed. If you were never asked: ' + NO
        : e.name === 'NotFoundError'
          ? 'No microphone found.'
          : e.message,
    );
    render();
  } finally {
    busy = false;
    $('rec').disabled = false;
    $('rec').textContent = 'Record';
    if (cur && !$('check').hidden)
      $('check').scrollIntoView({
        block: 'end',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }
};
const setKind = (k) => {
  kind = k;
  $('kS').setAttribute('aria-pressed', k === 'sound');
  $('kV').setAttribute('aria-pressed', k !== 'sound');
};
$('kS').onclick = () => setKind('sound');
$('kV').onclick = () => setKind('vibration');
document.querySelectorAll('[data-s]').forEach(
  (b) =>
    (b.onclick = () => {
      secs = +b.dataset.s;
      document.querySelectorAll('[data-s]').forEach((q) => q.setAttribute('aria-pressed', q === b));
    }),
);
const cut = () => {
  const a = +$('from').value;
  $('fromv').textContent = a;
  take([whole.x.slice(a * whole.fs, (a + 30) * whole.fs)], whole.fs, 'sound', whole.name);
};
$('open').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  say('Reading ' + f.name);
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const b = await AC.decodeAudioData(await f.arrayBuffer()),
      x = new Float32Array(b.length);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) x[i] += d[i] / b.numberOfChannels;
    }
    if (b.duration < 2) throw Error('short');
    whole = { x, fs: b.sampleRate, name: f.name };
    const long = b.duration > 31;
    $('part').hidden = !long;
    $('from').max = Math.max(0, Math.floor(b.duration - 30));
    $('from').value = 0;
    cut();
  } catch (q) {
    say(
      q.message === 'short' ? 'That file is under 2 seconds.' : 'Could not read that file. Try a wav or mp3.',
    );
  }
};
$('from').onchange = cut;
$('from').oninput = () => ($('fromv').textContent = $('from').value);
const pick = (id) => {
  ctl?.abort();
  if (id !== mid) {
    if (cur) cur.answer = null;
    $('note').value = '';
  }
  mid = id;
  try {
    localStorage.setItem(KEY + '.sel', id);
  } catch {}
  if (id !== 'demo' && cur?.sim) {
    cur = raw = null;
  }
  if (id === 'demo' && !cur) {
    const q = sim(77, true);
    take(q.chans, q.fs, 'sound', 'Example loaded. Add your own machine to start.', true);
  } else render();
};
$('machine').onchange = (e) => pick(e.target.value);
/* Two ways in: type a name, or scan a QR code */
let camCtl, newCode;
const endScan = () => {
  camCtl?.abort();
  camCtl = null;
  $('cam').hidden = true;
  $('scan').textContent = 'Scan a QR code';
};
$('add').onclick = () => {
  endScan();
  newCode = null;
  $('scann').textContent = '';
  $('newform').hidden = !$('newform').hidden;
};
$('scan').onclick = async () => {
  if (camCtl) return endScan();
  ctl?.abort();
  newCode = null;
  const me = (camCtl = new AbortController());
  $('cam').hidden = false;
  $('scan').textContent = 'Stop the camera';
  $('scann').textContent = 'Point the camera at the code.';
  let text;
  try {
    text = await scanQR($('cam'), me.signal);
  } catch (e) {
    if (camCtl === me) {
      endScan();
      $('scann').textContent = e.message || 'Could not start the camera.';
    }
    return;
  }
  if (camCtl !== me) return;
  endScan();
  $('scann').textContent = '';
  if (!text) return;
  const l = readLabel(text);
  if (l) {
    $('newform').hidden = true;
    return openMachine(l.id, l.name);
  }
  /* Somebody else's code, already on the machine: recognize it, or ask for a name once */
  sync();
  const m = db.machines.find((q) => q.code === text || q.tag === text);
  if (m) {
    $('newform').hidden = true;
    cur = raw = null;
    pick(m.id);
    return say('Ready. Hold the phone at the same spot as before.');
  }
  newCode = text;
  $('scann').textContent = 'Got the code. Now give the machine a name, and Rotor will know it next time.';
  $('newname').focus();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && camCtl) {
    endScan();
    $('scann').textContent = '';
  }
});
try {
  $('newname').value = localStorage.getItem(KEY + '.draft') || '';
} catch {}
$('newname').oninput = () => {
  try {
    localStorage.setItem(KEY + '.draft', $('newname').value);
  } catch {}
};
$('newform').onsubmit = (e) => {
  e.preventDefault();
  const n = $('newname').value.trim();
  if (!n) return;
  ctl?.abort();
  sync();
  endScan();
  const had = newCode && db.machines.find((q) => q.name === n && !q.code),
    m = had || { id: 'm' + Date.now(), name: n, recs: [] };
  if (!had) db.machines.push(m);
  if (newCode) m.code = newCode;
  newCode = null;
  $('scann').textContent = '';
  store();
  $('newname').value = '';
  try {
    localStorage.removeItem(KEY + '.draft');
  } catch {}
  $('newform').hidden = true;
  pick(m.id);
  say(had ? 'The code now belongs to this machine.' : 'Added. Record it while it runs well, and save as healthy.');
};
const save = async (tag) => {
  sync();
  const { sim: _, saved: __, answer: ___, ...r } = cur,
    { chans, fs } = raw,
    keep = $('keep').checked;
  r.id = 'r' + Date.now();
  if ($('note').value.trim()) r.note = $('note').value.trim();
  r.curve = r.curve.map((v) => +v.toFixed(1));
  r.t = Date.now();
  if (tag !== 'healthy') {
    const c = compare(cur, healthy());
    tag = { in: 'nothing to report', edge: 'slightly unusual', out: 'outside normal' }[c.state] || 'check';
  }
  r.tag = tag;
  M().recs.push(r);
  const ok = store();
  cur.saved = true;
  cur.note = r.note;
  $('note').value = '';
  unpack();
  render();
  if (!ok) return;
  say('Saved the numbers.');
  if (!keep) return;
  try {
    await Sounds.put(r.id, r.kind === 'sound' ? wavFile(chans[0], fs) : motionFile(chans, fs));
    sync();
    const q = db.machines.flatMap((m) => m.recs).find((q) => q.id === r.id);
    if (q) q.raw = true;
    store();
    render();
    say('Saved on this phone, with the recording.');
  } catch {
    say('Saved the numbers, but this browser had no room for the recording itself.');
  }
};
try {
  $('keep').checked = localStorage.getItem(KEY + '.keep') !== 'no';
} catch {}
$('keep').onchange = () => {
  try {
    localStorage.setItem(KEY + '.keep', $('keep').checked ? 'yes' : 'no');
  } catch {}
};
$('saveH').onclick = () => {
  const c = compare(cur, healthy());
  if (c.state === 'out' && !$('saveH').dataset.sure) {
    $('saveH').dataset.sure = 1;
    $('saveH').textContent = 'Outside normal. Save as healthy anyway?';
    setTimeout(() => {
      delete $('saveH').dataset.sure;
      $('saveH').textContent = 'Save as healthy';
    }, 5000);
    return;
  }
  delete $('saveH').dataset.sure;
  $('saveH').textContent = 'Save as healthy';
  save('healthy');
};
$('saveC').onclick = () => save('check');
const report = () => {
  const c = compare(cur, healthy()),
    was = [
      ...new Set(
        healthy()
          .filter((r) => r.kind === cur.kind && r.note)
          .map((r) => r.note),
      ),
    ].slice(-5);
  return [
    `Machine: ${M().name}${M().tag ? ` (${M().tag})` : ''}`,
    ...(M().about ? [`About it: ${M().about}`] : []),
    ...(cur.note || $('note').value.trim() ? [`Notes now: ${cur.note || $('note').value.trim()}`] : []),
    ...(was.length ? [`Notes on the healthy ones: ${was.join('; ')}`] : []),
    `Measured: ${new Date(cur.t).toLocaleString('en-GB')}, ${cur.kind}, ${n1(cur.dur)} s, ${cur.fs} samples per second`,
    `Level: ${kind_(cur) ? n1(cur.level) + ' dB relative to full scale (not calibrated)' : n1(cur.rms, 3) + ' m/s2 rms'}`,
    `Rhythm, strongest first (per second): ${cur.rhythm.map((q) => n1(q.f, 2)).join(', ')}`,
    `Tones, strongest first (Hz): ${cur.tones.map((q) => q.f.toFixed(1)).join(', ')}`,
    `Compared with ${c.n} healthy recordings: ${{ few: 'too few to judge', in: 'within normal', edge: 'one band slightly unusual', out: 'outside normal' }[c.state] || 'none saved'}`,
    ...(c.bands
      ? [
          ...words(c),
          'Difference per band (Hz: dB, normal limit): ' +
            c.bands.map((b) => `${b.f}: ${b.d.toFixed(1)} (${b.lim.toFixed(1)})`).join('; '),
        ]
      : []),
    'The comparison is done by fixed rules. Do not overrule it. Explain what could cause the difference, and say what is a guess.',
  ].join('\n');
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(report());
    say('Report copied.');
  } catch {
    say('The browser did not allow copying.');
  }
};
let ctl = null;
$('ask').onclick = async () => {
  if (ctl) return ctl.abort();
  const mine = cur,
    t0 = Date.now();
  ctl = new AbortController();
  let text = null;
  const put = () => {
    if (cur !== mine) return;
    mine.answer = text;
    $('ans').textContent = text || `Thinking, ${Math.round((Date.now() - t0) / 1000)} s`;
  };
  const tick = setInterval(put, 1000);
  $('ask').textContent = 'Stop';
  $('exp1').hidden = false;
  $('ansn').textContent = '';
  put();
  try {
    text = await AI.explain(report(), { signal: ctl.signal, onText: (t) => ((text = t), put()) });
    put();
    if (cur === mine)
      $('ansn').textContent = `Guesses from the numbers, by ${AI.model}. Check before you act.`;
  } catch (e) {
    if (cur === mine) {
      $('ans').textContent = text || '';
      $('ansn').textContent =
        e.name === 'AbortError' ? 'Stopped.' : e instanceof TypeError ? NOREACH : e.message;
    }
  } finally {
    clearInterval(tick);
    ctl = null;
    $('ask').textContent = 'Explain';
  }
};

/* No model connected? Hand the question to whatever AI app is on the phone. */
$('share').onclick = async () => {
  const text = PROMPT + report();
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      say('Question copied. Paste it into any AI.');
    }
  } catch (e) {
    if (e.name !== 'AbortError') say('The browser did not allow sharing. Try Copy report.');
  }
};

const NOREACH =
  'Could not reach the model. Is the server running, and does it allow this page (CORS)? Browsers often block a plain http server from an https page. serve.py solves both.';
const aiState = () => {
  $('aistate').textContent = AI.model ? AI.model : 'not connected';
  $('aioff').hidden = !AI.model;
};
$('aiform').onsubmit = async (e) => {
  e.preventDefault();
  const address = $('aiaddr').value.trim().replace(/\/+$/, '');
  AI.key = $('aikey').value.trim();
  $('ainote').textContent = 'Connecting';
  try {
    const list = await AI.models(address),
      want = $('aimodel').value.trim();
    if (!list.length && !want) throw Error('The server has no model loaded.');
    AI.address = address;
    AI.model = want || list[0];
    $('aimodel').value = AI.model;
    $('ailist').replaceChildren(...list.map((m) => new Option(m, m)));
    $('ainote').textContent = `Connected. ${list.length} model${list.length === 1 ? '' : 's'} on the server.`;
    try {
      localStorage.setItem(KEY + '.ai', JSON.stringify({ address, model: AI.model }));
    } catch {}
  } catch (q) {
    $('ainote').textContent = q instanceof TypeError ? NOREACH : q.message;
  }
  aiState();
  render();
};
$('aioff').onclick = () => {
  ctl?.abort();
  AI.address = AI.model = AI.key = $('aikey').value = '';
  try {
    localStorage.removeItem(KEY + '.ai');
  } catch {}
  $('ainote').textContent = 'Disconnected.';
  aiState();
  render();
};
/* A saved connection first, then a model behind serve.py */
(async () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY + '.ai'));
    if (s?.model) {
      Object.assign(AI, s);
      $('aiaddr').value = s.address;
      $('aimodel').value = s.model;
    } else if (location.protocol === 'http:' || !location.hostname.endsWith('github.io')) {
      const [m] = await AI.models('v1');
      if (m) Object.assign(AI, { address: 'v1', model: m });
    }
  } catch {}
  aiState();
  render();
})();

const field = (id) => () => {
  if (M() === demo) return;
  sync();
  M()[id] = $(id).value.trim();
  store();
  drawLabel();
};
$('about').oninput = field('about');
$('tag').oninput = field('tag');

/* The label: a link to this page with the machine's ID and name in it */
const link = (m) =>
  `${location.origin}${location.pathname}#${m.tag ? 'id=' + encodeURIComponent(m.tag) + '&' : ''}n=${encodeURIComponent(m.name)}`;
function drawLabel() {
  const c = $('label'),
    m = M();
  if (m === demo || !c.clientWidth) return;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  g.textBaseline = 'alphabetic';
  let q;
  $('labn').textContent = '';
  $('labs').disabled = $('labd').disabled = false;
  try {
    q = qr(link(m));
  } catch (e) {
    $('labn').textContent = e.message;
    $('labs').disabled = $('labd').disabled = true;
    return;
  }
  const S = Math.floor(480 / (q.length + 4)),
    o = 40 + Math.floor((480 - S * q.length) / 2);
  q.forEach((r, y) => r.forEach((v, x) => v && g.fillRect(o + x * S, o + y * S, S, S)));
  const put = (t, y, size, lines, bold) => {
    g.font = `${bold ? 700 : 600} ${size}px 'Barlow Semi Condensed', sans-serif`;
    const rows = [''];
    for (const w of t.split(/\s+/)) {
      const n = (rows[rows.length - 1] + ' ' + w).trim();
      if (g.measureText(n).width <= 410 || !rows[rows.length - 1]) rows[rows.length - 1] = n;
      else rows.push(w);
    }
    rows.slice(0, lines).forEach((r) => {
      g.fillText(r, 550, y, 410);
      y += size * 1.1;
    });
    return y;
  };
  const y = put(m.name, 110, 62, 3, true);
  if (m.tag) put(m.tag, y + 6, 42, 1);
  g.fillRect(550, 388, 410, 4);
  put('Hold the phone here.', 446, 44, 1, true);
  put('Scan, record, save.', 500, 38, 1);
}
const labelFile = () =>
  new Promise((ok) =>
    $('label').toBlob((b) =>
      ok(
        new File([b], `label-${(M().tag || M().name).replace(/[^\p{L}\p{N}]+/gu, '-')}.png`, {
          type: 'image/png',
        }),
      ),
    ),
  );
$('labd').onclick = async () => {
  const f = await labelFile();
  give(f.name, f);
};
$('labs').onclick = async () => {
  try {
    await navigator.share({ files: [await labelFile()] });
  } catch (e) {
    if (e.name !== 'AbortError')
      $('labn').textContent = 'The browser did not allow sharing. Save it instead.';
  }
};
$('labs').hidden = !navigator.canShare?.({ files: [new File(['a'], 'a.png', { type: 'image/png' })] });

/* Opened from a label: select the machine, or add it the first time */
function scanned() {
  const p = new URLSearchParams(location.hash.slice(1)),
    tag = (p.get('id') || '').trim().slice(0, 60),
    name = (p.get('n') || tag).trim().slice(0, 60);
  if (!name || busy) return;
  history.replaceState(null, '', location.pathname + location.search);
  openMachine(tag, name);
}
function openMachine(id, n) {
  const tag = id.trim().slice(0, 60),
    name = n.trim().slice(0, 60);
  if (!name) return;
  sync();
  let m = tag
    ? db.machines.find((q) => q.tag === tag) || db.machines.find((q) => !q.tag && q.name === name)
    : db.machines.find((q) => q.name === name);
  const fresh = !m;
  if (fresh) db.machines.push((m = { id: 'm' + Date.now(), name, recs: [] }));
  if (tag && !m.tag) m.tag = tag;
  store();
  cur = raw = null;
  pick(m.id);
  say(
    fresh
      ? 'New on this phone. Record it three times while it runs well.'
      : 'Ready. Hold the phone at the label.',
  );
}
addEventListener('hashchange', scanned);
const refresh = () => {
  if (busy || document.visibilityState !== 'visible') return;
  sync();
  render();
};
document.addEventListener('visibilitychange', refresh);
addEventListener('storage', (e) => e.key === KEY && refresh());
function give(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  say('Saved ' + name);
}
$('wav').onclick = () =>
  give('rotor-recording.wav', new Blob([wavFile(raw.chans[0], raw.fs)], { type: 'audio/wav' }));

/* Pack every machine: a table, a backup and the kept recordings */
const two = (v) => String(v).padStart(2, '0'),
  stamp = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  };
let packed = null;
const unpack = () => {
  packed = null;
  $('packed').hidden = true;
};
$('pack').onclick = async () => {
  unpack();
  $('pack').disabled = true;
  $('packn').textContent = 'Packing';
  try {
    const now = Date.now(),
      files = [],
      used = new Set(),
      rows = [
        'machine_id,machine,about,time_utc,time_phone,sensor,saved_as,notes,seconds,samples_per_second,level_db,vibration_rms,rhythm_1,rhythm_2,rhythm_3,tone_1_hz,tone_2_hz,tone_3_hz,file',
      ];
    let kept = 0,
      all = 0;
    for (const m of db.machines)
      for (const r of m.recs) {
        all++;
        const data = r.id && r.raw ? await Sounds.get(r.id) : null;
        let name = '';
        if (data) {
          const base = `recordings/${m.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}_${stamp(r.t).replace(/[: ]/g, '-')}`,
            ext = r.kind === 'sound' ? '.wav' : '.csv';
          for (let k = 1; !name || used.has(name); k++) name = base + (k > 1 ? '_' + k : '') + ext;
          used.add(name);
          files.push({ name, data, t: r.t });
          kept++;
        }
        const top = (l) => [0, 1, 2].map((k) => (l[k] ? +l[k].f.toFixed(3) : null)),
          snd = r.kind === 'sound';
        rows.push(
          [
            m.tag || '',
            m.name,
            m.about || '',
            new Date(r.t).toISOString().slice(0, 19) + 'Z',
            stamp(r.t),
            r.kind,
            r.tag,
            r.note || '',
            +r.dur.toFixed(1),
            Math.round(r.fs),
            snd ? +r.level.toFixed(1) : null,
            snd ? null : +r.rms.toFixed(4),
            ...top(r.rhythm),
            ...top(r.tones),
            name,
          ]
            .map(cell)
            .join(),
        );
      }
    if (!all) throw Error('Nothing saved yet. Add a machine and save a recording first.');
    const text = (t) => new TextEncoder().encode(t);
    files.unshift(
      { name: 'recordings.csv', data: text('\ufeff' + rows.join('\r\n') + '\r\n'), t: now },
      { name: 'rotor-backup.json', data: text(JSON.stringify(db)), t: now },
    );
    packed = new File([zipFile(files)], `rotor-${stamp(now).slice(0, 16).replace(/[: ]/g, '-')}.zip`, {
      type: 'application/zip',
    });
    $('packn').textContent =
      `${all} recording${all === 1 ? '' : 's'}, ${kept} with the original file, ${n1(packed.size / 1e6)} MB. Nothing is sent until you choose where.`;
    $('packed').hidden = false;
    $('packs').hidden = !navigator.canShare?.({ files: [packed] });
  } catch (e) {
    $('packn').textContent = e.message || 'Could not pack the recordings.';
  } finally {
    $('pack').disabled = false;
  }
};
$('packs').onclick = async () => {
  try {
    await navigator.share({ files: [packed] });
  } catch (e) {
    if (e.name !== 'AbortError')
      $('packn').textContent = 'The browser did not allow sharing. Save it instead.';
  }
};
$('packd').onclick = () => give(packed.name, packed);
$('exp').onclick = () =>
  give('rotor-backup.json', new Blob([JSON.stringify(db)], { type: 'application/json' }));
$('imp').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text()),
      ok = d.machines.every(
        (m) =>
          typeof m.name === 'string' &&
          Array.isArray(m.recs) &&
          m.recs.every(
            (r) =>
              Array.isArray(r.bands) &&
              Array.isArray(r.rhythm) &&
              Array.isArray(r.tones) &&
              Array.isArray(r.curve),
          ),
      );
    if (!ok) throw 0;
    sync();
    let n = 0;
    for (const m of d.machines)
      if (!db.machines.some((q) => q.id === m.id)) {
        m.recs.forEach((r) => delete r.raw); // a backup has no recordings in it
        db.machines.push(m);
        n++;
      }
    store();
    render();
    say(`Restored ${n} machine${n === 1 ? '' : 's'}. Machines already here were left alone.`);
  } catch {
    say('That is not a Rotor backup.');
  }
};
$('delm').onclick = () => {
  const b = $('delm');
  if (!b.dataset.sure) {
    b.dataset.sure = 1;
    b.textContent = 'Tap again to remove it for good';
    setTimeout(() => {
      delete b.dataset.sure;
      b.textContent = 'Remove this machine';
    }, 5000);
    return;
  }
  delete b.dataset.sure;
  b.textContent = 'Remove this machine';
  sync();
  for (const r of M().recs) if (r.raw) Sounds.remove(r.id).catch(() => {});
  unpack();
  db.machines = db.machines.filter((m) => m.id !== mid);
  store();
  pick('demo');
};
if (M() === demo) mid = 'demo';
pick(mid);
scanned();
const ro = new ResizeObserver(() => {
  if (!busy) render();
});
ro.observe($('console'));
document.querySelectorAll('details').forEach((d) =>
  d.addEventListener('toggle', () => {
    if (d.open && !busy) render();
  }),
);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', render);
const mo = new MutationObserver(render);
mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
document.fonts?.ready.then(() => {
  if (!busy) render();
});

for (const b of document.querySelectorAll('#bar button'))
  b.onclick = () => {
    const d = $(b.dataset.go);
    d.open = true;
    d.scrollIntoView();
    d.querySelector('summary').focus({ preventScroll: true });
  };
if (location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js').catch(() => {});
