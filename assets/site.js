// Homepage motion: the hero point-cloud brain, section highlighting in the nav, row reveals, figure zoom.
// No libraries. With reduced motion the brain is drawn once per view and nothing animates.
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const one = (q, el = document) => el.querySelector(q), all = (q, el = document) => [...el.querySelectorAll(q)];
document.documentElement.classList.add('js');

/* ---------- Hero brain ----------
   16 bytes per point (see tools/make-points.py): cortex position, grid cell inside the brain, position in the
   cluster view, sulcal depth, network, region id for four individuals, border bits.
   Views: signals on the cortex -> points gather by network -> regions whose borders move from one individual
   to the next -> the brain volume with one deep focus. */
async function heroBrain(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  let raw;
  try {
    const r = await fetch(canvas.dataset.src); if (!r.ok) return;
    raw = canvas.dataset.encoding === 'base64' ? Uint8Array.from(atob((await r.text()).trim()), ch => ch.charCodeAt(0)) : new Uint8Array(await r.arrayBuffer());
  } catch { return; }
  const small = matchMedia('(max-width:760px)').matches, S = 16, IND = 4;
  const N = Math.min(raw.length / S | 0, small ? 13000 : 20484);   // points that cover the grid come first in the file
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), E = new Float32Array(N * 3);
  const gyr = new Float32Array(N), net = new Uint8Array(N), lab = new Uint8Array(N * IND), bits = new Uint8Array(N), lag = new Float32Array(N);
  const i8 = v => v > 127 ? v - 256 : v, parNet = new Uint8Array(256), hc = new Float32Array(6), hn = [0, 0];
  for (let i = 0; i < N; i++) {
    const o = i * S, j = i * 3;
    for (let a = 0; a < 3; a++) { P[j + a] = i8(raw[o + a]); V[j + a] = i8(raw[o + 3 + a]); E[j + a] = i8(raw[o + 6 + a]); }
    gyr[i] = 1 - (raw[o + 9] >> 1) / 127; net[i] = raw[o + 10]; bits[i] = raw[o + 15];
    for (let s = 0; s < IND; s++) lab[i * IND + s] = raw[o + 11 + s];
    parNet[raw[o + 11]] = raw[o + 10];
    const h = P[j] < 0 ? 0 : 1; hc[h * 3] += P[j]; hc[h * 3 + 1] += P[j + 1]; hc[h * 3 + 2] += P[j + 2]; hn[h]++;
    lag[i] = ((i * 2654435761) >>> 0) / 4294967296;
  }
  for (let a = 0; a < 6; a++) hc[a] /= hn[a / 3 | 0];
  const tone = new Float32Array(256); for (let k = 0; k < 256; k++) tone[k] = ((k * 37) % 11) / 11 - .5;
  const netV = k => (k - 3) / 3;

  // Colour table: 33 steps along blue - pale - red, by 10 depth steps. On black, far points fade to black;
  // on white, they fade to white and the scale is deepened. Rebuilt when the theme changes.
  const C = 33, B = 10, light = () => document.documentElement.dataset.theme === 'light';
  let lut = [];
  const buildLut = () => {
    const L = light(), stops = L ? [[-1, 40, 62, 196], [-.5, 92, 124, 240], [0, 128, 132, 158], [.5, 238, 126, 98], [1, 204, 58, 40]] : [[-1, 66, 87, 216], [-.5, 108, 134, 250], [0, 217, 220, 236], [.5, 245, 158, 138], [1, 236, 102, 80]];
    lut = [];
    for (let b = 0; b < B; b++) for (let c = 0; c < C; c++) {
      const v = (c - 16) / 16, f = b / (B - 1); let k = 0; while (k < 3 && v > stops[k + 1][0]) k++;
      const a = stops[k], z = stops[k + 1], t = (v - a[0]) / (z[0] - a[0]), rgb = [1, 2, 3].map(n => a[n] + (z[n] - a[n]) * t);
      lut.push(L ? `rgb(${rgb.map(x => 255 + (x - 255) * (.24 + .76 * f) | 0)})` : `rgb(${rgb.map(x => x * (.26 + .74 * f) | 0)})`);
    }
  };
  buildLut();
  new MutationObserver(() => { buildLut(); draw(performance.now()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const key = new Uint16Array(N), sx = new Float32Array(N), sy = new Float32Array(N), ss = new Float32Array(N), order = new Uint32Array(N), start = new Uint32Array(C * B + 1);

  const modes = ['signals', 'features', 'atlas', 'stim'], buttons = all('[data-view]'), DWELL = 6200;
  let mode = 0, wE = 0, wA = 0, wT = 0, yaw = -0.95, yawDrag = 0, tilt = 0, tiltTo = 0, nudge = 0, nudgeTo = 0, W = 0, H = 0, dpr = 1;
  let t0 = performance.now(), last = t0, holdUntil = 0, visible = true, frame = 0, born = t0, cycleFrom = t0, cycleBase = 0;
  let indA = 0, indB = 0, indMix = 1, indNext = 0;
  const flows = all('.flow');
  const setMode = (i, manual) => {
    mode = i; for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.view === modes[i]));
    flows.forEach((f, k) => f.classList.toggle('is-on', k < i));      // the arrows light up from Signals to the current view
    if (manual) { holdUntil = performance.now() + 15000; cycleBase = i; cycleFrom = holdUntil; }
    if (i === 2) indNext = performance.now() + 1500;
    if (reduce) { wE = +(i === 1); wA = +(i === 2); wT = +(i === 3); draw(performance.now()); }
  };
  for (const b of buttons) b.addEventListener('click', () => setMode(modes.indexOf(b.dataset.view), true));

  function size() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); if (reduce) draw(performance.now());
  }
  new ResizeObserver(size).observe(canvas);

  const TX = -22, TY = 14, TZ = -12, G = 6;   // the focus: a deep cell left of the midline
  const ELEC = [[-.75, .55, .36], [-.78, -.5, .38], [.2, .5, .84], [.7, -.3, .65]].map(d => { const n = Math.hypot(d[0], d[1], d[2]); return [d[0] / n * 97, d[1] / n * 124, d[2] / n * 90]; });
  function draw(now) {
    const t = (now - t0) / 1000, th = yaw + yawDrag + nudge, ph = -0.2 + tilt, ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
    const scale = Math.min(W / 262, H / 214), cx = W * .5, cy = H * .5, intro = Math.min(1, (now - born) / 1400), ease = 1 - Math.pow(1 - intro, 3);
    const wS = Math.max(0, 1 - wE - wA - wT), dot = small ? 1.3 : 1.75, vox = G * scale * .36, tile = scale * (small ? 3.8 : 3.6);
    const hd = [0, 1].map(h => { const yr = hc[h * 3] * st + hc[h * 3 + 1] * ct; return hc[h * 3 + 2] * sp + yr * cp; });
    const swap = Math.sin(indMix * Math.PI), sA = indMix < .5 ? indA : indB, pulse = .86 + .14 * Math.sin(t * 3.1);
    start.fill(0);
    for (let i = 0; i < N; i++) {
      const j = i * 3, px = P[j], py = P[j + 1], pz = P[j + 2], d0 = lag[i] * .5;
      let e = Math.min(1, Math.max(0, wE * 1.5 - d0)); e = e * e * (3 - 2 * e);
      let g = Math.min(1, Math.max(0, wT * 1.5 - d0)); g = g * g * (3 - 2 * g);
      const x = px + (E[j] - px) * e + (V[j] - px) * g, y = py + (E[j + 1] - py) * e + (V[j + 1] - py) * g, z = pz + (E[j + 2] - pz) * e + (V[j + 2] - pz) * g;
      const xr = x * ct - y * st, yr = x * st + y * ct, zr = z * cp - yr * sp, d = z * sp + yr * cp, pers = 1 / (1 - d / 720);
      sx[i] = cx - xr * scale * pers * (.9 + .1 * ease); sy[i] = cy - zr * scale * pers * (.9 + .1 * ease) + 6;
      const near = Math.max(0, Math.min(1, .5 + d / 170));
      let v = 0, lum = 0, s = 0;
      if (wS > .002) {   // signals: slow waves travelling over the cortex
        const f = (Math.sin(px * .031 + py * .017 - pz * .012 + t * .62) + Math.sin(-px * .014 + py * .029 + pz * .021 - t * .44 + 1.7) + .8 * Math.sin(px * .019 - py * .011 + pz * .033 + t * .31 + 4.1)) * .68;
        const m = Math.min(1, Math.max(0, (Math.abs(f) - .34) / .44));
        v += wS * Math.sign(f) * m * m * (3 - 2 * m); lum += wS * (.06 + .62 * gyr[i] + .4 * near); s += wS * dot;
      }
      if (wE > .002) {   // features: one cloud per network
        v += wE * netV(net[i]); lum += wE * (.2 + .7 * near + .16 * tone[lab[i * IND]]); s += wE * dot * 1.12;
      }
      if (wA > .002) {   // atlas: solid regions on the side facing the viewer; borders move between individuals
        const la = lab[i * IND + indA], lb = lab[i * IND + indB], k = indMix < .5 ? la : lb, edge = (bits[i] >> sA) & 1;
        const facing = d - hd[px < 0 ? 0 : 1] > 6 ? 1 : 0, moved = la !== lb ? 1 - swap * .9 : 1;
        const block = wA * (1 - edge) * facing * moved + wA * (1 - wA) * 4 * (1 - facing) * .25;
        v += wA * netV(parNet[k]); lum += wA * (.3 + .56 * near + .2 * tone[k]) * (facing ? 1 : .5); s += tile * block;
      }
      if (wT > .002) {   // neuromodulation: the whole volume, one deep focus, rings leaving it
        const dx = V[j] - TX, dy = V[j + 1] - TY, dz = V[j + 2] - TZ, r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const focus = Math.exp(-r * r / 420) * pulse, w = Math.max(0, Math.sin(r * .17 - t * 2.9)), ring = r > 10 ? w * w * w * w * w * w * Math.exp(-r / 62) : 0;
        v += wT * Math.min(1, -.3 + focus * 1.5 + ring * .95); lum += wT * (.05 + .2 * near + focus * 1.1 + ring * .62); s += wT * vox * (.5 + 1.25 * focus + .7 * ring);
      }
      ss[i] = s * pers;
      const b = Math.max(0, Math.min(B - 1, (lum * ease * B) | 0)), c = Math.round((Math.max(-1, Math.min(1, v)) * .5 + .5) * (C - 1)), k2 = b * C + c;
      key[i] = k2; start[k2 + 1]++;
    }
    for (let k = 0; k < C * B; k++) start[k + 1] += start[k];
    const fill = start.slice(0, C * B);
    for (let i = 0; i < N; i++) order[fill[key[i]]++] = i;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (let k = 0; k < C * B; k++) {
      const a = start[k], e = start[k + 1]; if (a === e) continue;
      ctx.fillStyle = lut[k];
      for (let q = a; q < e; q++) { const i = order[q], s = ss[i]; if (s > .2) ctx.fillRect(sx[i] - s * .5, sy[i] - s * .5, s, s); }
    }
    if (wT > .02) {   // two electrode pairs on the scalp, their paths crossing at the focus
      const proj = (x, y, z) => { const xr = x * ct - y * st, yr = x * st + y * ct, zr = z * cp - yr * sp, pers = 1 / (1 - (z * sp + yr * cp) / 720); return [cx - xr * scale * pers, cy - zr * scale * pers + 6]; };
      const f = proj(TX, TY, TZ), glow = ctx.createRadialGradient(f[0], f[1], 0, f[0], f[1], 58 * scale);
      const Lt = light(), gc = Lt ? '212,83,61' : '240,112,90';
      glow.addColorStop(0, `rgba(${gc},${(Lt ? .28 : .42) * wT * pulse})`); glow.addColorStop(.4, `rgba(${gc},${(Lt ? .08 : .12) * wT})`); glow.addColorStop(1, `rgba(${gc},0)`);
      ctx.globalCompositeOperation = Lt ? 'multiply' : 'lighter'; ctx.fillStyle = glow; ctx.fillRect(f[0] - 60 * scale, f[1] - 60 * scale, 120 * scale, 120 * scale); ctx.globalCompositeOperation = 'source-over';
      ELEC.forEach((el, n) => {
        const q = proj(el[0], el[1], el[2]), col = n < 2 ? (Lt ? '61,89,214' : '142,162,255') : (Lt ? '212,83,61' : '245,158,138');
        ctx.strokeStyle = `rgba(${col},${.2 * wT})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(f[0], f[1]); ctx.stroke();
        ctx.strokeStyle = `rgba(${col},${.85 * wT})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 9]); ctx.lineDashOffset = -t * 18;
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(f[0], f[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${col},${.95 * wT})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, 6.2832); ctx.stroke();
        ctx.fillStyle = `rgba(${col},${.95 * wT})`; ctx.beginPath(); ctx.arc(q[0], q[1], 2, 0, 6.2832); ctx.fill();
      });
    }
  }
  function tick(now) {
    frame = 0;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (now > holdUntil) { const want = (cycleBase + Math.floor((now - cycleFrom) / DWELL)) % 4; if (want !== mode) setMode(want); }
    const k = 1 - Math.exp(-dt * 2.6);
    wE += ((mode === 1 ? 1 : 0) - wE) * k; wA += ((mode === 2 ? 1 : 0) - wA) * k; wT += ((mode === 3 ? 1 : 0) - wT) * k;
    if (indMix < 1) indMix = Math.min(1, indMix + dt / .9);
    else if (mode === 2 && now > indNext) { indA = indB; indB = (indB + 1) % IND; indMix = 0; indNext = now + 1900; }
    yaw += dt * .11; tilt += (tiltTo - tilt) * k; nudge += (nudgeTo - nudge) * k;
    draw(now);
    if (visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  const run = () => { if (!reduce && !frame && visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);

  // Drag to turn; the pointer position tilts the view a little.
  let dragX = null, dragYaw = 0;
  canvas.addEventListener('pointerdown', e => { dragX = e.clientX; dragYaw = yawDrag; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (dragX !== null) { yawDrag = dragYaw - (e.clientX - dragX) * .008; if (reduce) draw(performance.now()); } });
  const release = () => { dragX = null; };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  if (!reduce) canvas.closest('.hero').addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); tiltTo = ((e.clientY - r.top) / r.height - .5) * -.22; nudgeTo = ((e.clientX - r.left) / r.width - .5) * -.3; });
  // #view-atlas (signals, features, atlas, stim) opens on one view; used for stills.
  const asked = modes.indexOf((location.hash.match(/^#view-(\w+)/) || [])[1]);
  size(); born = t0 = cycleFrom = performance.now();
  if (asked > 0) { setMode(asked, true); wE = +(asked === 1); wA = +(asked === 2); wT = +(asked === 3); }
  if (reduce) draw(born + 2000); else run();
}

/* ---------- Nav: mark the section in view ---------- */
function spy() {
  const links = all('[data-nav]'), byId = new Map(links.map(a => [a.dataset.nav, a]));
  const targets = links.map(a => document.getElementById(a.dataset.nav)).filter(Boolean);
  const mark = () => {
    const y = innerHeight * .34; let current = null;
    for (const el of targets) if (el.getBoundingClientRect().top <= y) current = el.id;
    for (const a of links) { const on = a.dataset.nav === current; if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
    const active = current && byId.get(current), nav = active && active.parentElement;
    if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
  };
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mark(); }); } }, { passive: true });
  mark();
}

/* ---------- Rows settle in as they enter ---------- */
function reveals() {
  const rows = all('.reveal');
  if (reduce || !('IntersectionObserver' in window)) { for (const r of rows) r.classList.add('is-in'); return; }
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
  for (const r of rows) io.observe(r);
}

/* ---------- Figure zoom ---------- */
function zoom() {
  const dlg = one('dialog.zoom'); if (!dlg || !dlg.showModal) return;
  const img = one('img', dlg);
  for (const b of all('[data-zoom]')) b.addEventListener('click', () => { img.src = b.dataset.zoom; img.alt = one('img', b).alt; dlg.showModal(); });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target === img || e.target.closest('.zoom-close')) dlg.close(); });
}

const canvas = one('canvas[data-brain]');
if (canvas) heroBrain(canvas);
/* ---------- Black / white switch (black unless the visitor picked white) ---------- */
function themeSwitch() {
  const b = one('[data-mode]'); if (!b) return;
  const sync = () => { const L = document.documentElement.dataset.theme === 'light'; b.setAttribute('aria-label', L ? 'Switch to the black theme' : 'Switch to the white theme'); one('meta[name="theme-color"]')?.setAttribute('content', L ? '#ffffff' : '#000000'); };
  b.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next; try { localStorage.setItem('mw-theme', next); } catch {}
    sync();
  });
  sync();
}

spy(); reveals(); zoom(); themeSwitch();
