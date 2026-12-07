// AURORA WAKE — a survey of the Veil Reach.
// Original canvas game, no libraries, no network requests. Keyboard + mouse.
// You are Captain Ilya Voss of the survey ship AURORA WAKE, last ship of the lost
// Meridian convoy. Chart five worlds, recover their Beacon Shards, return to the
// Waystation and reignite the Veil Gate to bring the convoy home.
'use strict';
const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const ctx = canvas.getContext('2d');
const mini = $('#minimap');
const mctx = mini.getContext('2d');
const W = 1280, H = 800;
const WORLD = { w: 2200, h: 1600 };

// ---------- helpers ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const rand = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
function fmtTime(s) { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return m + ':' + String(ss).padStart(2, '0'); }

// ---------- audio (synthesized WebAudio, no files) ----------
let AC = null, soundOn = true, humOsc = null, humGain = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } return AC; }
function beep(freq, dur, type, vol) {
  if (!soundOn) return; const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
function chime() { beep(660, 0.12, 'sine', 0.09); setTimeout(() => beep(990, 0.18, 'sine', 0.09), 90); }
function thud() { beep(90, 0.25, 'triangle', 0.12); }
function alarm() { beep(440, 0.15, 'square', 0.05); setTimeout(() => beep(440, 0.15, 'square', 0.05), 200); }

// ---------- world ----------
const PLANETS = [
  { id: 'keth',  name: 'Keth',  x: 420,  y: 380,  r: 70, c1: '#e8a34c', c2: '#8a5a1e', atmo: '#ffcf8a', find: 'Glass Desert of Keth',   terrain: '#c98f3f', sky: '#2a1a08' },
  { id: 'vire',  name: 'Vire',  x: 1500, y: 320,  r: 58, c1: '#3fc9b8', c2: '#14584e', atmo: '#8af0dd', find: 'The Tidal Gardens of Vire', terrain: '#2a7a6a', sky: '#06231e' },
  { id: 'sable', name: 'Sable', x: 1850, y: 900,  r: 80, c1: '#d95f43', c2: '#7a2413', atmo: '#ff9a7a', find: 'The Rust Canyons of Sable', terrain: '#a34a2e', sky: '#2a0e06' },
  { id: 'iona',  name: 'Iona',  x: 700,  y: 1150, r: 64, c1: '#a78bfa', c2: '#4c2a86', atmo: '#cdb4ff', find: 'The Singing Caves of Iona', terrain: '#7a5ac0', sky: '#160a2e' },
  { id: 'thren', name: 'Thren', x: 1200, y: 1350, r: 52, c1: '#9ccc65', c2: '#3d6420', atmo: '#c8f09a', find: 'The Spore Fields of Thren', terrain: '#6a9a3f', sky: '#0e2206' },
];
const STATION = { x: 1100, y: 750, r: 26 };
const NEBULA = [
  { x: 300, y: 300, r: 420, c: 'rgba(90,60,160,0.20)' },
  { x: 1700, y: 500, r: 480, c: 'rgba(20,110,140,0.18)' },
  { x: 1000, y: 1300, r: 460, c: 'rgba(160,60,90,0.16)' },
  { x: 1900, y: 1300, r: 360, c: 'rgba(60,90,180,0.15)' },
];
const stars = [];
{ const r = rand(1234); for (let i = 0; i < 340; i++) stars.push({ x: r() * WORLD.w, y: r() * WORLD.h, s: 0.5 + r() * 1.8, tw: r() * 6.28, layer: 0.3 + r() * 0.7 }); }
const rocks = [];
{ const r = rand(777); for (let i = 0; i < 26; i++) { const a = r() * 6.283, rr = 470 + r() * 110; rocks.push({ a, rr, r: 10 + r() * 16, sp: 0.02 + r() * 0.03, rot: r() * 6.28 }); } }
const comet = { x: -100, y: 200, vx: 90, vy: 34 };

// ---------- state ----------
const S = {
  mode: 'orbit', // 'orbit' | 'surface' | 'over' | 'win'
  ship: { x: 1100, y: 620, vx: 0, vy: 0, angle: -Math.PI / 2 },
  fuel: 100, hull: 100, credits: 120, samples: 0, shards: 0,
  planet: {}, // per-planet: { landed, samplesGot, shard, pits: [], sampleX: [] }
  nav: null, // planet id
  log: [], elapsed: 0, started: false,
  flare: { next: 42, warn: 0, active: 0 },
  hitCd: 0, cam: { x: 0, y: 0 }, toast: '', toastT: 0,
  rover: { x: 200, y: 0, vy: 0, onGround: true, dir: 1 },
  surfacePlanet: null, docked: false, endReason: '',
};
PLANETS.forEach((p, i) => {
  const r = rand(900 + i * 137);
  const pits = [300 + r() * 200, 800 + r() * 200];
  const sampleX = [180 + r() * 160, 560 + r() * 160, 950 + r() * 160];
  S.planet[p.id] = { landed: false, samplesGot: 0, shard: false, pits, sampleX, pitHit: [false, false] };
});
function terrainY(px, planet) {
  // rolling hills from summed sines, seeded by planet position
  const base = 560;
  return base - 46 * Math.sin(px * 0.004 + planet.x * 0.01) - 22 * Math.sin(px * 0.011 + planet.y * 0.013) - 12 * Math.sin(px * 0.023);
}
function log(text, kind) {
  S.log.push({ t: fmtTime(S.elapsed), text, kind: kind || '' });
  if (S.log.length > 40) S.log.shift();
  const el = $('#logEntries');
  el.innerHTML = S.log.slice(-6).map((e) => `<div><span class="t">[${e.t}]</span> <span class="${e.kind}">${e.text}</span></div>`).join('');
}
function toast(text, secs) { S.toast = text; S.toastT = secs || 3; const el = $('#toast'); el.textContent = text; el.style.opacity = '1'; }
function objective() {
  const next = PLANETS.find((p) => !S.planet[p.id].shard);
  if (S.mode === 'win') return '📡 The Veil Gate is lit — the Meridian convoy is coming home.';
  if (S.mode === 'over') return '📡 The survey has ended. Press ↺ to fly again.';
  if (S.mode === 'surface') {
    const p = S.surfacePlanet, st = S.planet[p.id];
    return `📡 Surface of <b>${p.name}</b>: collect ${3 - st.samplesGot} more sample${3 - st.samplesGot === 1 ? '' : 's'} — press <b>E</b> to return to orbit.`;
  }
  if (!next) return '📡 All five Beacon Shards recovered — dock at the <b>Waystation</b> (press <b>E</b>) to reignite the Veil Gate.';
  return `📡 Objective: reach <b>${next.name}</b> and land — press <b>E</b> near a planet to land, <b>E</b> at the Waystation to dock.`;
}

// ---------- orbit ----------
const keys = {};
function nearestPlanet(x, y, maxD) {
  let best = null, bd = maxD;
  for (const p of PLANETS) { const d = dist(x, y, p.x, p.y) - p.r; if (d < bd) { bd = d; best = p; } }
  return best;
}
function updateOrbit(dt) {
  const sh = S.ship;
  let thrust = false;
  const ax = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  const ay = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if ((ax || ay) && S.fuel > 0) {
    thrust = true;
    const len = Math.hypot(ax, ay) || 1;
    sh.vx += (ax / len) * 150 * dt; sh.vy += (ay / len) * 150 * dt;
    S.fuel = Math.max(0, S.fuel - 2.4 * dt);
    sh.angle = Math.atan2(ay, ax);
    if (S.fuel <= 0) { toast('⚠ Fuel exhausted — drifting. Dock at the Waystation soon.'); }
  }
  sh.vx *= Math.pow(0.4, dt); sh.vy *= Math.pow(0.4, dt);
  const sp = Math.hypot(sh.vx, sh.vy);
  if (sp > 280) { sh.vx *= 280 / sp; sh.vy *= 280 / sp; }
  sh.x = clamp(sh.x + sh.vx * dt, 40, WORLD.w - 40);
  sh.y = clamp(sh.y + sh.vy * dt, 40, WORLD.h - 40);
  if ((sh.x <= 40 || sh.x >= WORLD.w - 40 || sh.y <= 40 || sh.y >= WORLD.h - 40) && sp > 60) { sh.vx *= -0.4; sh.vy *= -0.4; }
  // thrust hum
  if (thrust && soundOn) { const ac = audio(); if (ac) { if (!humOsc) { humOsc = ac.createOscillator(); humGain = ac.createGain(); humGain.gain.value = 0.03; humOsc.type = 'sawtooth'; humOsc.frequency.value = 70; humOsc.connect(humGain); humGain.connect(ac.destination); humOsc.start(); } } }
  else if (humOsc) { try { humOsc.stop(); } catch (e) {} humOsc = null; humGain = null; }
  // asteroids
  S.hitCd = Math.max(0, S.hitCd - dt);
  for (const rk of rocks) {
    rk.a += rk.sp * dt;
    const rx = 1100 + Math.cos(rk.a) * rk.rr, ry = 800 + Math.sin(rk.a) * rk.rr * 0.82;
    if (S.hitCd <= 0 && dist(sh.x, sh.y, rx, ry) < rk.r + 12) {
      S.hull = Math.max(0, S.hull - 6); S.hitCd = 1.2;
      sh.vx = -sh.vx * 0.5; sh.vy = -sh.vy * 0.5;
      toast('☄ Asteroid strike! Hull −6.'); alarm();
      log('Asteroid strike in the belt — hull −6.', '');
      if (S.hull <= 0) return endGame(false, 'The AURORA WAKE broke apart in the asteroid belt.');
    }
  }
  // solar flares
  S.flare.next -= dt;
  if (S.flare.warn > 0) { S.flare.warn -= dt; if (S.flare.warn <= 0) { S.flare.active = 6; } }
  else if (S.flare.active > 0) {
    S.flare.active -= dt;
    const sheltered = PLANETS.some((p) => dist(sh.x, sh.y, p.x, p.y) < p.r + 110);
    if (!sheltered) { S.hull = Math.max(0, S.hull - 1.4 * dt); if (S.hull <= 0) return endGame(false, 'A solar flare tore through the unshielded hull.'); }
    if (S.flare.active <= 0) { S.flare.next = 38 + Math.random() * 18; }
  } else if (S.flare.next <= 0) { S.flare.warn = 5; toast('☀ SOLAR FLARE INCOMING — shelter near a planet!'); alarm(); log('Solar flare warning — shelter near a planet.', ''); }
  // comet drifts across the sector
  comet.x += comet.vx * dt; comet.y += comet.vy * dt;
  if (comet.x > WORLD.w + 200) { comet.x = -200; comet.y = 100 + Math.random() * 400; }
  // prompts
  const p = nearestPlanet(sh.x, sh.y, 26);
  const nearStation = dist(sh.x, sh.y, STATION.x, STATION.y) < STATION.r + 46;
  const pr = $('#prompt');
  if (p && S.mode === 'orbit') { pr.style.display = 'block'; pr.textContent = `Press E to land on ${p.name} — ${S.planet[p.id].shard ? 'shard already recovered' : 'recover its Beacon Shard'}`; }
  else if (nearStation && S.mode === 'orbit') { pr.style.display = 'block'; pr.textContent = S.shards >= 5 ? 'Press E to dock and reignite the Veil Gate' : 'Press E to dock — refuel & repair at the Waystation'; }
  else pr.style.display = 'none';
  // camera follows ship
  S.cam.x = clamp(sh.x - W / 2, 0, WORLD.w - W);
  S.cam.y = clamp(sh.y - H / 2, 0, WORLD.h - H);
}
function landOn(p) {
  S.mode = 'surface'; S.surfacePlanet = p;
  S.rover = { x: 200, y: terrainY(200, p), vy: 0, onGround: true, dir: 1 };
  $('#prompt').style.display = 'none';
  thud();
  const st = S.planet[p.id];
  if (!st.landed) { st.landed = true; log(`Landed on ${p.name} — ${p.find}.`, 'find'); toast(`🛬 Landed on ${p.name} — ${p.find}`); }
  else toast(`🛬 Back on ${p.name}`);
}
function dock() {
  const needFuel = Math.ceil(100 - S.fuel), needHull = Math.ceil(100 - S.hull);
  let cost = needFuel * 1 + needHull * 2;
  if (cost > S.credits) { // partial: fuel first, then hull
    const affordFuel = Math.min(needFuel, S.credits);
    S.fuel += affordFuel; cost = affordFuel;
    const left = S.credits - affordFuel;
    const affordHull = Math.min(needHull, Math.floor(left / 2));
    S.hull += affordHull; cost += affordHull * 2;
    S.credits -= cost;
    toast(`⛽ Docked — partial service, ${cost} cr. Earn more credits from samples.`);
    log(`Docked at the Waystation — partial refuel/repair (${cost} cr).`, '');
  } else {
    S.fuel = 100; S.hull = 100; S.credits -= cost;
    toast(`⛽ Docked — fuel & hull restored, ${cost} cr.`);
    log(`Docked at the Waystation — refuel & repair (${cost} cr).`, '');
  }
  beep(520, 0.15, 'sine', 0.08); setTimeout(() => beep(780, 0.2, 'sine', 0.08), 120);
  if (S.shards >= 5) return endGame(true, '');
}
function endGame(win, reason) {
  S.mode = win ? 'win' : 'over'; S.endReason = reason;
  if (humOsc) { try { humOsc.stop(); } catch (e) {} humOsc = null; }
  const score = Math.max(0, Math.round(S.shards * 1000 + S.samples * 100 + S.fuel * 5 + S.hull * 5 - S.elapsed * 2));
  const grade = score >= 6000 ? 'SURVEYOR FIRST CLASS' : score >= 4500 ? 'MASTER CARTOGRAPHER' : score >= 3000 ? 'SEASONED SCOUT' : 'ROOKIE OF THE VEIL';
  $('#endTitle').textContent = win ? '✦ THE GATE IS LIT ✦' : '✦ THE SURVEY ENDS ✦';
  $('#endText').textContent = win
    ? 'Five Beacon Shards hum in the Waystation cradle. The Veil Gate reignites, and the lights of the Meridian convoy answer from the dark — they are coming home.'
    : reason + ' The AURORA WAKE will not fly again today.';
  $('#endStats').innerHTML = `Score <b>${score.toLocaleString()}</b> · ${grade}<br>Shards <b>${S.shards}/5</b> · Samples <b>${S.samples}/15</b> · Time <b>${fmtTime(S.elapsed)}</b> · Hull <b>${Math.round(S.hull)}</b> · Fuel <b>${Math.round(S.fuel)}</b>`;
  $('#endScreen').classList.remove('hidden');
  if (win) { chime(); setTimeout(chime, 300); log('The Veil Gate is lit — the Meridian convoy is coming home.', 'find'); }
  else alarm();
}

// ---------- surface ----------
function updateSurface(dt) {
  const p = S.surfacePlanet, st = S.planet[p.id], rv = S.rover;
  const mv = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  if (mv) { rv.x = clamp(rv.x + mv * 190 * dt, 30, W - 30); rv.dir = mv; }
  if ((keys['w'] || keys['arrowup'] || keys[' ']) && rv.onGround) { rv.vy = -420; rv.onGround = false; beep(300, 0.1, 'square', 0.04); }
  rv.vy += 900 * dt;
  rv.y += rv.vy * dt;
  const gy = terrainY(rv.x, p);
  if (rv.y >= gy) { if (!rv.onGround && rv.vy > 260) thud(); rv.y = gy; rv.vy = 0; rv.onGround = true; }
  // collect samples
  for (let i = 0; i < st.sampleX.length; i++) {
    const sx = st.sampleX[i];
    if (sx > 0 && Math.abs(rv.x - sx) < 26 && Math.abs(rv.y - terrainY(sx, p)) < 60) {
      st.sampleX[i] = -1; st.samplesGot++; S.samples++; S.credits += 25;
      chime();
      const names = ['crystalline spore', 'vein of star-iron', 'fossil starlight'];
      log(`Sample secured on ${p.name}: ${names[i]} (+25 cr).`, '');
      toast(`◆ Sample secured! +25 credits (${st.samplesGot}/3 on ${p.name})`);
      if (st.samplesGot >= 3 && !st.shard) {
        st.shard = true; S.shards++;
        log(`⬢ BEACON SHARD recovered on ${p.name} (${S.shards}/5).`, 'find');
        toast(`⬢ BEACON SHARD recovered on ${p.name}! (${S.shards}/5)`);
        chime(); setTimeout(chime, 250);
      }
    }
  }
  // crater pits
  for (let i = 0; i < st.pits.length; i++) {
    const px = st.pits[i];
    if (!st.pitHit[i] && Math.abs(rv.x - px) < 22 && rv.onGround) {
      st.pitHit[i] = true; S.hull = Math.max(0, S.hull - 5);
      toast('⚠ Crater pit! Hull −5.'); alarm();
      log(`Rover clipped a crater pit on ${p.name} — hull −5.`, '');
      if (S.hull <= 0) return endGame(false, 'The rover — and the ship\'s landing cradle with it — was lost in a crater field.');
    }
  }
  const pr = $('#prompt');
  pr.style.display = 'block';
  pr.textContent = st.samplesGot >= 3 ? 'Press E to return to orbit — shard recovered' : 'Press E to return to orbit';
}
function returnToOrbit() {
  const p = S.surfacePlanet;
  S.mode = 'orbit'; S.surfacePlanet = null;
  S.ship.x = p.x; S.ship.y = p.y - p.r - 60; S.ship.vx = 0; S.ship.vy = -40;
  $('#prompt').style.display = 'none';
  log(`Lifted off from ${p.name}.`, '');
  thud();
}

// ---------- render ----------
function drawShip(x, y, angle) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
  const grad = ctx.createLinearGradient(0, -16, 0, 14);
  grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(0.5, '#c9d8ff'); grad.addColorStop(1, '#5a76b8');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(10, 10); ctx.lineTo(4, 6); ctx.lineTo(-4, 6); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(0, -2, 3.4, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,80,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-7, 11); ctx.lineTo(-11, 17); ctx.moveTo(7, 11); ctx.lineTo(11, 17); ctx.stroke();
  ctx.restore();
  // engine glow
  const g = ctx.createRadialGradient(x, y, 2, x, y, 26);
  g.addColorStop(0, 'rgba(255,200,100,0.35)'); g.addColorStop(1, 'rgba(255,200,100,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, 6.283); ctx.fill();
}
function renderOrbit(t) {
  const camX = S.cam.x, camY = S.cam.y;
  ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, W, H);
  // nebulae (parallax 0.4)
  for (const n of NEBULA) {
    const nx = n.x - camX * 0.4, ny = n.y - camY * 0.4;
    const g = ctx.createRadialGradient(nx, ny, 10, nx, ny, n.r);
    g.addColorStop(0, n.c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
  }
  // stars (parallax by layer)
  for (const s of stars) {
    const sx = s.x - camX * s.layer, sy = s.y - camY * s.layer;
    if (sx < -5 || sx > W + 5 || sy < -5 || sy > H + 5) continue;
    const tw = 0.55 + 0.45 * Math.sin(t * 0.001 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${(0.5 * tw).toFixed(2)})`;
    ctx.fillRect(sx, sy, s.s, s.s);
  }
  // comet
  ctx.strokeStyle = 'rgba(180,220,255,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(comet.x - camX, comet.y - camY); ctx.lineTo(comet.x - camX - 90, comet.y - camY - 34); ctx.stroke();
  ctx.fillStyle = '#dff0ff'; ctx.beginPath(); ctx.arc(comet.x - camX, comet.y - camY, 3, 0, 6.283); ctx.fill();
  // nav line
  if (S.nav) {
    const p = PLANETS.find((q) => q.id === S.nav);
    if (p) {
      ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,233,168,0.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(S.ship.x - camX, S.ship.y - camY); ctx.lineTo(p.x - camX, p.y - camY); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#ffe9a8'; ctx.font = '13px sans-serif';
      ctx.fillText(`${p.name} — ${Math.round(dist(S.ship.x, S.ship.y, p.x, p.y))} km`, (S.ship.x + p.x) / 2 - camX + 10, (S.ship.y + p.y) / 2 - camY - 8);
    }
  }
  // asteroid belt
  for (const rk of rocks) {
    const rx = 1100 + Math.cos(rk.a) * rk.rr - camX, ry = 800 + Math.sin(rk.a) * rk.rr * 0.82 - camY;
    if (rx < -30 || rx > W + 30 || ry < -30 || ry > H + 30) continue;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(rk.rot + rk.a);
    ctx.fillStyle = '#6a5a48'; ctx.beginPath();
    ctx.moveTo(-rk.r, -rk.r * 0.5); ctx.lineTo(-rk.r * 0.4, -rk.r); ctx.lineTo(rk.r * 0.7, -rk.r * 0.6);
    ctx.lineTo(rk.r, rk.r * 0.3); ctx.lineTo(rk.r * 0.3, rk.r); ctx.lineTo(-rk.r * 0.6, rk.r * 0.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(-rk.r * 0.3, -rk.r * 0.3, rk.r * 0.25, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  // planets
  for (const p of PLANETS) {
    const px = p.x - camX, py = p.y - camY;
    const at = ctx.createRadialGradient(px, py, p.r * 0.8, px, py, p.r * 1.35);
    at.addColorStop(0, 'rgba(0,0,0,0)'); at.addColorStop(0.75, p.atmo.replace(')', ',0.25)').replace('rgb', 'rgba').replace('#', '#')); at.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = p.atmo; ctx.globalAlpha = 0.16;
    ctx.beginPath(); ctx.arc(px, py, p.r * 1.3, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(px - p.r * 0.35, py - p.r * 0.4, p.r * 0.1, px, py, p.r);
    g.addColorStop(0, p.c1); g.addColorStop(1, p.c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, p.r, 0, 6.283); ctx.fill();
    // surface bands
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, p.r * 0.62, 0.3, 2.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, p.r * 0.35, 3.4, 5.6); ctx.stroke();
    if (S.planet[p.id].shard) { ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('⬢', px - 7, py - p.r - 10); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.name, px, py + p.r + 20); ctx.textAlign = 'left';
    if (S.planet[p.id].landed && !S.planet[p.id].shard) { ctx.fillStyle = '#9db4e8'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${S.planet[p.id].samplesGot}/3 samples`, px, py + p.r + 38); ctx.textAlign = 'left'; }
  }
  // Waystation
  const sx = STATION.x - camX, sy = STATION.y - camY;
  ctx.strokeStyle = '#9be8ff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, STATION.r, 0, 6.283); ctx.stroke();
  ctx.fillStyle = '#223a66'; ctx.beginPath(); ctx.arc(sx, sy, STATION.r - 5, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sx, sy, 4 + 2 * Math.sin(t * 0.004), 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('WAYSTATION', sx, sy + STATION.r + 18); ctx.textAlign = 'left';
  // solar flare wash
  if (S.flare.active > 0 || S.flare.warn > 0) {
    ctx.fillStyle = `rgba(255,120,40,${S.flare.active > 0 ? 0.10 : 0.05})`;
    ctx.fillRect(0, 0, W, H);
  }
  // the lit Veil Gate: a beam of light across the sector when the survey is won
  if (S.mode === 'win') {
    const gg = ctx.createLinearGradient(0, 0, W, H);
    gg.addColorStop(0, 'rgba(255,233,168,0)');
    gg.addColorStop(0.5, 'rgba(255,233,168,0.20)');
    gg.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,233,168,0.85)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, H - 26); ctx.lineTo(W - 26, 0); ctx.stroke();
  }
  drawShip(S.ship.x - camX, S.ship.y - camY, S.ship.angle);
  renderMinimap();
}
function renderMinimap() {
  const kx = mini.width / WORLD.w, ky = mini.height / WORLD.h;
  mctx.fillStyle = '#060a18'; mctx.fillRect(0, 0, mini.width, mini.height);
  for (const n of NEBULA) { mctx.fillStyle = n.c; mctx.beginPath(); mctx.arc(n.x * kx, n.y * ky, n.r * kx * 0.5, 0, 6.283); mctx.fill(); }
  for (const p of PLANETS) {
    mctx.fillStyle = p.c1; mctx.beginPath(); mctx.arc(p.x * kx, p.y * ky, Math.max(3, p.r * kx), 0, 6.283); mctx.fill();
    if (S.planet[p.id].shard) { mctx.fillStyle = '#ffe9a8'; mctx.fillRect(p.x * kx - 2, p.y * ky - 8, 4, 4); }
  }
  mctx.strokeStyle = '#9be8ff'; mctx.beginPath(); mctx.arc(STATION.x * kx, STATION.y * ky, 4, 0, 6.283); mctx.stroke();
  if (S.mode === 'surface' && S.surfacePlanet) {
    mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.arc(S.surfacePlanet.x * kx, S.surfacePlanet.y * ky, 3, 0, 6.283); mctx.fill();
  } else {
    mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.arc(S.ship.x * kx, S.ship.y * ky, 3, 0, 6.283); mctx.fill();
    mctx.strokeStyle = 'rgba(255,255,255,0.5)'; mctx.strokeRect(S.cam.x * kx, S.cam.y * ky, W * kx, H * ky);
  }
}

// ---------- surface render ----------
function renderSurface(t) {
  const p = S.surfacePlanet, st = S.planet[p.id];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05070f'); g.addColorStop(0.55, p.sky); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars + a big ringed planet in the sky
  for (let i = 0; i < 90; i++) {
    const sx = (i * 137.5) % W, sy = (i * 89.3) % 300;
    ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.4 * Math.abs(Math.sin(t * 0.001 + i))})`;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.fillStyle = '#d8c9a8'; ctx.beginPath(); ctx.arc(1050, 120, 52, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(216,201,168,0.6)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(1050, 120, 92, 20, -0.35, 0, 6.283); ctx.stroke();
  ctx.fillStyle = '#9db4e8'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`${p.name.toUpperCase()} — ${p.find}`, 24, 122);
  // terrain
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, terrainY(x, p));
  ctx.lineTo(W, H); ctx.closePath();
  const tg = ctx.createLinearGradient(0, 420, 0, H);
  tg.addColorStop(0, p.terrain); tg.addColorStop(1, '#0a0603');
  ctx.fillStyle = tg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, terrainY(0, p));
  for (let x = 8; x <= W; x += 8) ctx.lineTo(x, terrainY(x, p));
  ctx.stroke();
  // crater pits
  for (const px of st.pits) {
    ctx.fillStyle = '#05030a';
    ctx.beginPath(); ctx.ellipse(px, terrainY(px, p) + 8, 26, 12, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,60,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px - 26, terrainY(px - 26, p)); ctx.lineTo(px, terrainY(px, p) + 12); ctx.lineTo(px + 26, terrainY(px + 26, p)); ctx.stroke();
  }
  // samples
  for (let i = 0; i < st.sampleX.length; i++) {
    const sx = st.sampleX[i]; if (sx <= 0) continue;
    const sy = terrainY(sx, p) - 14 + Math.sin(t * 0.004 + i * 2) * 4;
    const gg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 22);
    gg.addColorStop(0, 'rgba(255,233,168,0.8)'); gg.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath();
    ctx.moveTo(sx, sy - 10); ctx.lineTo(sx + 7, sy); ctx.lineTo(sx, sy + 10); ctx.lineTo(sx - 7, sy); ctx.closePath(); ctx.fill();
  }
  // rover
  const rv = S.rover, ry = rv.y;
  ctx.save(); ctx.translate(rv.x, ry);
  ctx.fillStyle = '#1c2733'; ctx.fillRect(-26, -14, 52, 12);
  ctx.fillStyle = '#c9d8ff'; ctx.fillRect(-22, -26, 30, 12);
  ctx.fillStyle = '#223a66'; ctx.fillRect(-20, -24, 10, 8);
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-14, 0, 8, 0, 6.283); ctx.arc(14, 0, 8, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#3a4a5a'; ctx.beginPath(); ctx.arc(-14, 0, 4, 0, 6.283); ctx.arc(14, 0, 4, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(10, -26); ctx.lineTo(18, -38); ctx.stroke();
  ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(18, -38, 3, 0, 6.283); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`Samples ${st.samplesGot}/3  ·  Shard ${st.shard ? 'recovered ⬢' : 'not yet found'}`, 24, 148);
  renderMinimap();
}

// ---------- HUD ----------
function updateHUD() {
  const setBar = (id, num, v) => { const b = $(id); b.style.width = Math.max(0, Math.min(100, v)) + '%'; b.classList.toggle('low', v < 25); $(num).textContent = Math.round(v); };
  setBar('#fuelBar', '#fuelNum', S.fuel);
  setBar('#hullBar', '#hullNum', S.hull);
  $('#credits').textContent = S.credits;
  $('#samples').textContent = S.samples;
  $('#shards').textContent = S.shards;
  $('#objective').innerHTML = objective();
  if (S.toastT > 0) { S.toastT -= 1 / 60; if (S.toastT <= 0) $('#toast').style.opacity = '0'; }
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (k === 'e' && S.mode === 'orbit') {
    const p = nearestPlanet(S.ship.x, S.ship.y, 26);
    if (p) landOn(p);
    else if (dist(S.ship.x, S.ship.y, STATION.x, STATION.y) < STATION.r + 46) dock();
  } else if (k === 'e' && S.mode === 'surface') returnToOrbit();
  if (k === 'm') { soundOn = !soundOn; $('#soundBtn').textContent = soundOn ? '🔊' : '🔇'; }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('click', (e) => {
  if (S.mode !== 'orbit') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width) + S.cam.x;
  const my = (e.clientY - rect.top) * (H / rect.height) + S.cam.y;
  let best = null, bd = 90;
  for (const p of PLANETS) { const d = dist(mx, my, p.x, p.y); if (d < bd + p.r) { bd = d; best = p; } }
  if (best) { S.nav = best.id; log(`Nav marker set — course to ${best.name}.`, ''); beep(700, 0.08, 'sine', 0.05); }
});
$('#soundBtn').addEventListener('click', () => { soundOn = !soundOn; $('#soundBtn').textContent = soundOn ? '🔊' : '🔇'; });
$('#helpBtn').addEventListener('click', () => $('#help').classList.remove('hidden'));
$('#helpClose').addEventListener('click', () => { $('#help').classList.add('hidden'); startGame(); });
$('#restartBtn').addEventListener('click', () => location.reload());
$('#againBtn').addEventListener('click', () => location.reload());
function startGame() {
  if (S.started) return; S.started = true; audio();
  log('AURORA WAKE departed the Waystation — survey of the Veil Reach begins.', '');
  log('Five worlds. Five Beacon Shards. Bring the convoy home.', 'find');
}

// ---------- screenshots ----------
function applyShot(shot) {
  startGame();
  if (shot === 'surface') {
    const p = PLANETS[0];
    S.mode = 'surface'; S.surfacePlanet = p;
    const st = S.planet[p.id];
    st.landed = true; st.samplesGot = 1; st.sampleX[0] = -1; S.samples = 1; S.credits = 145;
    S.rover = { x: 640, y: terrainY(640, p) - 70, vy: 0, onGround: false, dir: 1 };
    log(`Landed on ${p.name} — ${p.find}.`, 'find');
    log('Sample secured on Keth: crystalline spore (+25 cr).', '');
  } else if (shot === 'station') {
    S.ship.x = STATION.x + 90; S.ship.y = STATION.y - 40; S.ship.vx = 0; S.ship.vy = 0;
    S.shards = 3; S.samples = 9; S.credits = 260; S.fuel = 34; S.hull = 71;
    S.planet.keth.shard = true; S.planet.vire.shard = true; S.planet.sable.shard = true;
    S.planet.keth.samplesGot = 3; S.planet.vire.samplesGot = 3; S.planet.sable.samplesGot = 3;
    S.samples = 9;
    log('⬢ BEACON SHARD recovered on Sable (3/5).', 'find');
    log('Docked at the Waystation — refuel & repair (86 cr).', '');
    S.nav = 'iona';
  } else if (shot === 'win') {
    S.mode = 'win'; S.shards = 5; S.samples = 15; S.fuel = 58; S.hull = 82; S.elapsed = 742;
    PLANETS.forEach((p) => { S.planet[p.id].shard = true; S.planet[p.id].samplesGot = 3; });
    log('⬢ BEACON SHARD recovered on Thren (5/5).', 'find');
    endGame(true, '');
  } else { // cover
    S.ship.x = 900; S.ship.y = 600; S.ship.vx = 60; S.ship.vy = -20; S.ship.angle = -0.6;
    S.nav = 'keth'; S.fuel = 86; S.hull = 94; S.credits = 145; S.samples = 1; S.shards = 0;
    S.planet.keth.landed = true; S.planet.keth.samplesGot = 1;
    log('Landed on Keth — Glass Desert of Keth.', 'find');
    log('Sample secured on Keth: crystalline spore (+25 cr).', '');
    log('Nav marker set — course to Vire.', '');
  }
  updateHUD();
  window.__shotReady = true;
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.started && S.mode !== 'win' && S.mode !== 'over') S.elapsed += dt;
  if (S.mode === 'orbit') updateOrbit(dt);
  else if (S.mode === 'surface') updateSurface(dt);
  if (S.mode === 'surface') renderSurface(now);
  else if (S.mode === 'win' || S.mode === 'over') renderOrbit(now);
  else renderOrbit(now);
  updateHUD();
  requestAnimationFrame(frame);
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) applyShot(shotParam);
else { $('#help').classList.remove('hidden'); window.__shotReady = true; }
// Exposed for automated play-testing only.
window.__game = S;
requestAnimationFrame(frame);
