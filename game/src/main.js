// Emberline — Water Bomber over Pine Valley.
// Chase-view pseudo-3D flight: scoop water from the lake, drop it on the fire line,
// keep the village standing. Canvas 2D, all art and sound generated in code.

import { createPlane, stepFlight, dropWater, waterLandingPoint, clamp, wrapAngle } from './flight-model.js';
import { stepFires, applyDrop, firesRemaining, nearestFire, dropScore, thermalAt } from './fire-model.js';
import { WORLD, terrainHeight, surfaceKind, isWater, treesNear, villageHouses, seededRng } from './terrain.js';
import { MISSIONS, missionById, missionFires } from './missions.js';
import { drawAircraft } from './aircraft.js';
import { drawHud, drawTargetMarker, drawBanner } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { parseShot, SHOT_POSES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const { seed, shot } = parseShot(location.search);
const audio = createAudio();
const houses = villageHouses(seed);

const game = {
  state: 'briefing', // briefing | flying | paused | won | lost
  mission: MISSIONS[0],
  plane: createPlane(0, 0, 320, 0.4),
  fires: [],
  score: 0,
  combo: 0,
  timeLeft: 360,
  time: 0,
  windX: 2,
  windZ: -1,
  groundAlt: 40,
  firesLeft: 0,
  villageHealth: 100,
  banner: '',
  bannerColour: '#ffd98a',
  bannerUntil: 0,
  dropping: 0,
  shake: 0,
  loseReason: '',
  drops: 0,
  hits: 0,
  muted: false,
  shotMode: Boolean(shot),
};

let particles = [];
let fallingWater = null; // {x,z,alt,vx,vz,amount}
let lastCrackle = 0;
let lastAlarm = 0;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function setBanner(text, colour = '#ffd98a', seconds = 2.6) {
  game.banner = text;
  game.bannerColour = colour;
  game.bannerUntil = game.time + seconds;
}

function startMission(id, toBriefing = true) {
  game.mission = missionById(id);
  const s = game.mission.start;
  game.plane = createPlane(s.x, s.z, s.alt, s.heading);
  game.fires = missionFires(game.mission, seed);
  game.score = 0;
  game.combo = 0;
  game.drops = 0;
  game.hits = 0;
  game.timeLeft = game.mission.timeLimit;
  game.villageHealth = 100;
  game.dropping = 0;
  fallingWater = null;
  particles = [];
  game.state = toBriefing ? 'briefing' : 'flying';
  announce('Mission ' + game.mission.id + ': ' + game.mission.name);
}

function applyShotPose(name) {
  const pose = SHOT_POSES[name];
  startMission(pose.mission, false);
  Object.assign(game.plane, pose.plane);
  game.plane.vy = 0;
  game.fires = pose.fires.map((f) => ({
    x: f.x, z: f.z, intensity: f.intensity, maxIntensity: Math.max(f.intensity, 60),
    radius: 55 + f.intensity * 0.55, out: f.intensity <= 0, steam: f.intensity <= 0 ? 0.9 : 0.4,
  }));
  game.state = pose.state;
  game.score = pose.score;
  game.combo = pose.combo;
  game.timeLeft = pose.timeLeft;
  game.dropping = pose.dropping;
  game.time = pose.time;
  game.windX = game.mission.windX;
  game.windZ = game.mission.windZ;
  if (pose.banner) setBanner(pose.banner, '#ffd98a', 9999);
  // Pre-seed particles so the frozen frame is alive: embers, steam, spray, drop water.
  const rng = seededRng(seed * 7 + name.length);
  for (const fire of game.fires) {
    for (let i = 0; i < 46; i++) {
      particles.push({
        kind: fire.out ? 'steam' : 'ember',
        x: fire.x + (rng() - 0.5) * fire.radius * 1.7,
        z: fire.z + (rng() - 0.5) * fire.radius * 1.7,
        y: terrainHeight(fire.x, fire.z, seed) + rng() * (fire.out ? 130 : 190),
        vx: game.windX * 0.7, vz: game.windZ * 0.7, vy: 9 + rng() * 14,
        life: 2 + rng() * 3, size: 2 + rng() * 5,
      });
    }
  }
  if (pose.dropping > 0) {
    for (let i = 0; i < 130; i++) {
      const t = rng();
      particles.push({
        kind: 'water',
        x: game.plane.x + Math.sin(game.plane.heading) * t * 240 + (rng() - 0.5) * (30 + t * 130),
        z: game.plane.z + Math.cos(game.plane.heading) * t * 240 + (rng() - 0.5) * (30 + t * 130),
        y: game.plane.alt - t * (game.plane.alt - 60),
        vx: 0, vz: 0, vy: -26, life: 1.4, size: 2.4 + rng() * 3.6,
      });
    }
  }
  if (game.plane.scooping) {
    for (let i = 0; i < 90; i++) {
      particles.push({
        kind: 'spray',
        x: game.plane.x + (rng() - 0.5) * 90 - Math.sin(game.plane.heading) * rng() * 150,
        z: game.plane.z + (rng() - 0.5) * 90 - Math.cos(game.plane.heading) * rng() * 150,
        y: 8 + rng() * 30, vx: 0, vz: 0, vy: 4, life: 1, size: 2 + rng() * 4,
      });
    }
  }
}

// ---------- simulation ----------

function tryDrop() {
  if (game.state === 'briefing') return startFlying();
  if (game.state !== 'flying') return;
  const payload = dropWater(game.plane);
  if (!payload) {
    setBanner('TANK EMPTY — SCOOP THE LAKE', '#ffb347', 1.6);
    return;
  }
  game.drops++;
  game.dropping = 1;
  audio.drop();
  const ground = terrainHeight(payload.x, payload.z, seed);
  const land = waterLandingPoint(payload, ground, game.windX, game.windZ);
  fallingWater = { x: payload.x, z: payload.z, y: payload.alt, tx: land.x, tz: land.z, t: 0, total: Math.max(0.5, land.fallTime), amount: payload.amount };
}

function resolveDrop() {
  const report = applyDrop(game.fires, fallingWater.tx, fallingWater.tz, fallingWater.amount);
  spawnBurst(fallingWater.tx, fallingWater.tz, 'steam', 60);
  if (report.hit) {
    game.hits++;
    game.combo++;
    const gained = dropScore(report, game.combo);
    game.score += gained;
    audio.splashHit(report.coverage > 0.55);
    setBanner(
      report.coverage > 0.72 ? 'DIRECT HIT! +' + gained : report.coverage > 0.4 ? 'GOOD DROP +' + gained : 'PARTIAL COVER +' + gained,
      report.coverage > 0.4 ? '#7ee787' : '#ffd98a',
    );
  } else {
    game.combo = 0;
    setBanner('MISSED THE LINE — LEAD THE FIRE', '#ffb347');
  }
  fallingWater = null;
  if (firesRemaining(game.fires) === 0) winMission();
}

function winMission() {
  game.state = 'won';
  const bonus = Math.round(game.timeLeft * 4 + game.plane.hull * 6 + game.villageHealth * 5);
  game.score += bonus;
  audio.success();
  setBanner('ALL FIRES OUT!', '#7ee787', 9999);
  announce('Mission complete. Score ' + game.score);
}

function loseMission(reason) {
  if (game.state === 'lost' || game.state === 'won') return;
  game.state = 'lost';
  game.loseReason = reason;
  audio.fail();
  announce('Mission failed: ' + reason);
}

function startFlying() {
  if (game.state === 'briefing') {
    game.state = 'flying';
    setBanner('SCOOP THE LAKE · DROP ON THE FIRE LINE', '#bfe6f5', 3.4);
  } else if (game.state === 'won') {
    startMission(Math.min(3, game.mission.id + 1), false);
  } else if (game.state === 'lost') {
    startMission(game.mission.id, false);
  }
}

function spawnBurst(x, z, kind, n) {
  const rng = Math.random;
  const gy = terrainHeight(x, z, seed);
  for (let i = 0; i < n; i++) {
    particles.push({
      kind,
      x: x + (rng() - 0.5) * 150,
      z: z + (rng() - 0.5) * 150,
      y: gy + rng() * 46,
      vx: (rng() - 0.5) * 8, vz: (rng() - 0.5) * 8, vy: 7 + rng() * 12,
      life: 1.6 + rng() * 2.2, size: 3 + rng() * 6,
    });
  }
}

function stepGame(dt) {
  game.time += dt;
  const plane = game.plane;
  // Gusting wind.
  const gust = game.mission.gust * Math.sin(game.time * 0.7) * Math.sin(game.time * 0.23 + 1.7);
  game.windX = game.mission.windX + gust;
  game.windZ = game.mission.windZ + gust * 0.4;

  if (game.state === 'briefing') {
    // Gentle autopilot circle behind the briefing panel.
    const events = stepFlight(plane, { pitch: 0.02, bank: 0.22, throttleDelta: 0 }, dt, {
      windX: game.windX * 0.4, windZ: game.windZ * 0.4, thermal: 0,
      groundAlt: terrainHeight(plane.x, plane.z, seed), overWater: false,
    });
    void events;
    stepParticles(dt);
    return;
  }
  if (game.state !== 'flying') {
    stepParticles(dt);
    return;
  }

  game.timeLeft -= dt;
  if (game.timeLeft <= 0) return loseMission('Out of daylight — the fronts burned on into the night.');

  const stick = input.sample();
  const ground = terrainHeight(plane.x, plane.z, seed);
  game.groundAlt = ground;
  const thermal = thermalAt(game.fires, plane.x, plane.z, plane.alt);
  const events = stepFlight(plane, stick, dt, {
    windX: game.windX, windZ: game.windZ,
    thermal: thermal.lift,
    groundAlt: ground,
    overWater: isWater(plane.x, plane.z),
  });
  game.shake = thermal.turbulence * 0.7 + (plane.stalled ? 0.5 : 0);
  for (const e of events) {
    if (e === 'stall') { setBanner('STALL — NOSE DOWN, ADD POWER', '#ff5a47', 1.8); audio.stall(); }
    if (e === 'scoop-start') audio.scoop();
    if (e === 'tank-full') { setBanner('TANK FULL — CLIMB TO THE FIRE LINE', '#7ee787'); audio.tankFull(); }
  }
  if (plane.scooping && Math.random() < dt * 22) {
    particles.push({
      kind: 'spray',
      x: plane.x + (Math.random() - 0.5) * 60, z: plane.z + (Math.random() - 0.5) * 60,
      y: ground + 6 + Math.random() * 16, vx: -Math.sin(plane.heading) * 14, vz: -Math.cos(plane.heading) * 14,
      vy: 6, life: 0.8, size: 2.5 + Math.random() * 3.5,
    });
  }

  // Terrain / tree strikes and heat damage.
  const agl = plane.alt - ground;
  const kind = surfaceKind(plane.x, plane.z, seed);
  if (agl < 7 && !isWater(plane.x, plane.z)) {
    plane.hull -= dt * 46;
    plane.alt = ground + 7;
    plane.vy = Math.max(plane.vy, 3);
    if (Math.random() < dt * 6) { audio.thud(); setBanner('TERRAIN STRIKE!', '#ff5a47', 1.2); }
  } else if (agl < 24 && (kind === 'forest') && plane.speed > 34) {
    plane.hull -= dt * 13;
    if (Math.random() < dt * 3) setBanner('CLIPPING THE PINES!', '#ffb347', 1.1);
  }
  if (thermal.turbulence > 0.55 && plane.alt < 330) plane.hull -= dt * 4.5;
  if (plane.hull <= 0) {
    plane.hull = 0;
    return loseMission('The airframe gave up over Pine Valley.');
  }
  // Keep the sortie in the valley.
  plane.x = clamp(plane.x, -3100, 3100);
  plane.z = clamp(plane.z, -3100, 3100);

  // Fires creep; the village suffers when a front gets close.
  const fireEvents = stepFires(game.fires, dt, {
    windX: game.windX, windZ: game.windZ, spread: game.mission.spread, village: WORLD.village,
  });
  let villageHit = false;
  for (const e of fireEvents) if (e.type === 'village-burning') villageHit = true;
  if (villageHit) {
    game.villageHealth -= dt * 3.4;
    if (game.time - lastAlarm > 4) {
      lastAlarm = game.time;
      setBanner('THE VILLAGE IS BURNING!', '#ff5a47', 2.2);
      audio.alarm();
    }
    if (game.villageHealth <= 0) return loseMission('The fire reached the village.');
  }
  game.firesLeft = firesRemaining(game.fires);
  if (game.firesLeft === 0) return winMission();

  // Falling water curtain.
  if (game.dropping > 0) game.dropping = Math.max(0, game.dropping - dt * 0.55);
  if (fallingWater) {
    fallingWater.t += dt;
    const k = Math.min(1, fallingWater.t / fallingWater.total);
    fallingWater.x += (fallingWater.tx - fallingWater.x) * dt * 1.6;
    fallingWater.z += (fallingWater.tz - fallingWater.z) * dt * 1.6;
    fallingWater.y = plane.alt * (1 - k) + terrainHeight(fallingWater.tx, fallingWater.tz, seed) * k;
    if (Math.random() < dt * 90) {
      particles.push({
        kind: 'water',
        x: fallingWater.x + (Math.random() - 0.5) * (40 + k * 130),
        z: fallingWater.z + (Math.random() - 0.5) * (40 + k * 130),
        y: fallingWater.y + (Math.random() - 0.5) * 30,
        vx: 0, vz: 0, vy: -30, life: 0.7, size: 2.4 + Math.random() * 3.4,
      });
    }
    if (k >= 1) resolveDrop();
  }

  // Ambient embers + crackle near fires.
  for (const fire of game.fires) {
    if (fire.out) continue;
    if (Math.random() < dt * 14) {
      particles.push({
        kind: 'ember',
        x: fire.x + (Math.random() - 0.5) * fire.radius * 1.6,
        z: fire.z + (Math.random() - 0.5) * fire.radius * 1.6,
        y: terrainHeight(fire.x, fire.z, seed) + 8,
        vx: game.windX * 0.8, vz: game.windZ * 0.8, vy: 12 + Math.random() * 16,
        life: 2.4 + Math.random() * 2.4, size: 2 + Math.random() * 4,
      });
    }
  }
  const near = nearestFire(game.fires, plane.x, plane.z);
  if (near && near.dist < 700 && game.time - lastCrackle > 0.24) {
    lastCrackle = game.time;
    audio.crackle();
  }
  audio.engine(plane.throttle, plane.speed, true);
  stepParticles(dt);
}

function stepParticles(dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;
    if (p.kind === 'ember') p.vy += dt * 2;
    if (p.kind === 'water') p.vy -= dt * 22;
  }
  particles = particles.filter((p) => p.life > 0);
  if (particles.length > 1400) particles.splice(0, particles.length - 1400);
}

// ---------- rendering ----------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function makeProjector(view) {
  const plane = game.plane;
  const camAlt = plane.alt + 16;
  const focal = view.w * 0.78;
  const horizon = view.h * 0.4 - plane.pitch * view.h * 0.1;
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  return {
    focal,
    horizon,
    project(x, y, z) {
      const dx = x - plane.x;
      const dz = z - plane.z;
      const fwd = dx * sinH + dz * cosH;
      const right = dx * cosH - dz * sinH;
      if (fwd < 6) return null;
      return {
        x: view.w / 2 + (right / fwd) * focal,
        y: horizon + ((camAlt - y) / fwd) * focal,
        fwd,
        scale: focal / fwd,
      };
    },
  };
}

const SURFACE_COLOURS = {
  water: ['#227fb4', '#2a8fc4'],
  sand: ['#d6bd86', '#cfb47c'],
  meadow: ['#76a34c', '#6f9a47'],
  forest: ['#2c5a31', '#2a5430'],
  rock: ['#7d766c', '#766f65'],
  snow: ['#f2f7fb', '#e6eff6'],
  village: ['#97a05f', '#919a5a'],
  runway: ['#4c4f52', '#474a4e'],
};

function hazeColour(hex, dist) {
  const t = clamp((dist - 1500) / 3800, 0, 0.52);
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const hr = 188;
  const hg = 186;
  const hb = 178; // pale smoky haze, keeps snow white and forest green
  return `rgb(${Math.round(r + (hr - r) * t)},${Math.round(g + (hg - g) * t)},${Math.round(b + (hb - b) * t)})`;
}

function drawSky(view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h * 0.62);
  grad.addColorStop(0, '#3d7ab8');
  grad.addColorStop(0.42, '#8fc3e2');
  grad.addColorStop(0.72, '#f2d9a0');
  grad.addColorStop(1, '#e8b978');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  // Sun, upper right, through smoke.
  const sx = view.w * 0.8;
  const sy = view.h * 0.13;
  const sun = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
  sun.addColorStop(0, 'rgba(255,246,214,0.98)');
  sun.addColorStop(0.18, 'rgba(255,224,150,0.75)');
  sun.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(sx - 160, sy - 160, 320, 320);
  ctx.fillStyle = '#fff6d6';
  ctx.beginPath();
  ctx.arc(sx, sy, 25, 0, Math.PI * 2);
  ctx.fill();
  // Smoke band on the horizon + drifting cloud puffs.
  ctx.fillStyle = 'rgba(140,120,96,0.16)';
  ctx.fillRect(0, view.h * 0.35, view.w, view.h * 0.07);
  ctx.fillStyle = 'rgba(255,252,246,0.82)';
  const rng = seededRng(seed + 99);
  for (let i = 0; i < 9; i++) {
    const cx = ((rng() + game.time * 0.0022 * (i % 3 + 1)) % 1.15) * view.w;
    const cy = view.h * (0.05 + rng() * 0.2);
    const s = 34 + rng() * 60;
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      ctx.ellipse(cx + (j - 1.5) * s * 0.55, cy + Math.sin(j * 2.1) * 5, s * (0.62 - j * 0.07), s * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrain(view, proj) {
  const plane = game.plane;
  const step = 132;
  const radius = 4300;
  const cells = [];
  const gx0 = Math.floor((plane.x - radius) / step);
  const gx1 = Math.ceil((plane.x + radius) / step);
  const gz0 = Math.floor((plane.z - radius) / step);
  const gz1 = Math.ceil((plane.z + radius) / step);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const cx = gx * step + step / 2;
      const cz = gz * step + step / 2;
      if (Math.hypot(cx - plane.x, cz - plane.z) > radius) continue;
      const corners = [
        [gx * step, gz * step],
        [(gx + 1) * step, gz * step],
        [(gx + 1) * step, (gz + 1) * step],
        [gx * step, (gz + 1) * step],
      ];
      const pts = [];
      let ok = true;
      let fwdSum = 0;
      for (const [wx, wz] of corners) {
        const p = proj.project(wx, terrainHeight(wx, wz, seed), wz);
        if (!p) { ok = false; break; }
        pts.push(p);
        fwdSum += p.fwd;
      }
      if (!ok) continue;
      // Cull far off-screen cells.
      if (pts.every((p) => p.x < -160 || p.x > view.w + 160 || p.y < -80 || p.y > view.h + 200)) continue;
      cells.push({ pts, fwd: fwdSum / 4, cx, cz, checker: (gx + gz) % 2 === 0 });
    }
  }
  cells.sort((a, b) => b.fwd - a.fwd);
  for (const cell of cells) {
    const kind = surfaceKind(cell.cx, cell.cz, seed);
    const base = SURFACE_COLOURS[kind][cell.checker ? 0 : 1];
    ctx.fillStyle = hazeColour(base, cell.fwd);
    ctx.beginPath();
    ctx.moveTo(cell.pts[0].x, cell.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(cell.pts[i].x, cell.pts[i].y);
    ctx.closePath();
    ctx.fill();
    if (kind === 'water' && cell.fwd < 2600) {
      // Sun glitter on the lake.
      ctx.fillStyle = 'rgba(255,240,190,0.35)';
      const mx = (cell.pts[0].x + cell.pts[2].x) / 2;
      const my = (cell.pts[0].y + cell.pts[2].y) / 2;
      const wdt = Math.max(2, 9000 / cell.fwd);
      ctx.fillRect(mx - wdt / 2, my, wdt, Math.max(1, wdt * 0.14));
    }
    if (kind === 'forest' && cell.fwd < 2300) {
      // Canopy speckle so near forest reads as trees, not flat paint.
      ctx.fillStyle = 'rgba(18,44,22,0.5)';
      const mx = (cell.pts[0].x + cell.pts[2].x) / 2;
      const my = (cell.pts[0].y + cell.pts[2].y) / 2;
      const s = Math.max(2, 5200 / cell.fwd);
      ctx.beginPath();
      ctx.moveTo(mx, my - s);
      ctx.lineTo(mx + s * 0.62, my + s * 0.5);
      ctx.lineTo(mx - s * 0.62, my + s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawRunwayAndVillage(view, proj) {
  const r = WORLD.runway;
  const dirX = Math.sin(r.heading);
  const dirZ = Math.cos(r.heading);
  const sideX = Math.cos(r.heading);
  const sideZ = -Math.sin(r.heading);
  const corner = (along, across) => {
    const x = r.x + dirX * along + sideX * across;
    const z = r.z + dirZ * along + sideZ * across;
    return proj.project(x, terrainHeight(x, z, seed) + 1.2, z);
  };
  const quad = [corner(-r.length / 2, -r.width / 2), corner(r.length / 2, -r.width / 2), corner(r.length / 2, r.width / 2), corner(-r.length / 2, r.width / 2)];
  if (quad.every(Boolean)) {
    ctx.fillStyle = '#45484c';
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(quad[i].x, quad[i].y);
    ctx.closePath();
    ctx.fill();
    // Threshold bars + centreline dashes.
    ctx.fillStyle = '#f4f1e8';
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const a = corner(-r.length / 2 + 26, i * 11);
      const b = corner(-r.length / 2 + 86, i * 11 + 5);
      if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(1.5, Math.abs(b.y - a.y)));
    }
    for (let along = -r.length / 2 + 130; along < r.length / 2 - 60; along += 92) {
      const a = corner(along, -3.4);
      const b = corner(along + 46, 3.4);
      if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(1.5, Math.abs(b.y - a.y)));
    }
    // PAPI-style lights at the threshold.
    for (const side of [-1, 1]) {
      const p = corner(-r.length / 2, side * (r.width / 2 + 14));
      if (p) {
        ctx.fillStyle = side < 0 ? '#ff5a47' : '#7ee787';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, p.scale * 2.2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Houses: walls + pitched roofs, far to near.
  const sorted = houses
    .map((house) => ({ house, p: proj.project(house.x, terrainHeight(house.x, house.z, seed), house.z) }))
    .filter((e) => e.p && e.p.fwd < 3800)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  const wallTones = ['#e8dcc4', '#dcc7a8', '#f0e6d2', '#d8bfa0'];
  const roofTones = ['#9c4a32', '#7d3b2a', '#b45a38', '#6e4a3a'];
  for (const { house, p } of sorted) {
    const wdt = house.w * p.scale;
    const hgt = house.h * p.scale;
    if (wdt < 2) continue;
    ctx.fillStyle = hazeColour(wallTones[Math.floor(house.tone * 4) % 4], p.fwd);
    ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
    ctx.fillStyle = hazeColour(roofTones[Math.floor(house.tone * 7) % 4], p.fwd);
    ctx.beginPath();
    ctx.moveTo(p.x - wdt * 0.62, p.y - hgt);
    ctx.lineTo(p.x, p.y - hgt * 1.62);
    ctx.lineTo(p.x + wdt * 0.62, p.y - hgt);
    ctx.closePath();
    ctx.fill();
    if (wdt > 14) {
      ctx.fillStyle = 'rgba(255,214,130,0.9)';
      ctx.fillRect(p.x - wdt * 0.28, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.3);
      ctx.fillRect(p.x + wdt * 0.12, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.3);
    }
  }
  // Water tower landmark.
  const tower = proj.project(WORLD.village.x + 150, terrainHeight(WORLD.village.x, WORLD.village.z, seed), WORLD.village.z + 90);
  if (tower && tower.fwd < 3800) {
    const s = tower.scale;
    ctx.strokeStyle = '#6b5a48';
    ctx.lineWidth = Math.max(1.5, s * 2.4);
    ctx.beginPath();
    ctx.moveTo(tower.x - 13 * s, tower.y);
    ctx.lineTo(tower.x - 6 * s, tower.y - 52 * s);
    ctx.moveTo(tower.x + 13 * s, tower.y);
    ctx.lineTo(tower.x + 6 * s, tower.y - 52 * s);
    ctx.stroke();
    ctx.fillStyle = '#c92a20';
    ctx.beginPath();
    ctx.ellipse(tower.x, tower.y - 62 * s, 17 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(tower.x - 17 * s, tower.y - 66 * s, 34 * s, 5 * s);
  }
}

function drawTrees(proj) {
  const plane = game.plane;
  const trees = treesNear(plane.x, plane.z, 1650, seed, 300)
    .map((tree) => ({ tree, p: proj.project(tree.x, terrainHeight(tree.x, tree.z, seed), tree.z) }))
    .filter((e) => e.p && e.p.fwd > 150)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { tree, p } of trees) {
    const hgt = Math.min(128, tree.h * 1.45 * p.scale);
    if (hgt < 3) continue;
    const wdt = hgt * 0.42;
    const tones = ['#1f4a26', '#26582e', '#2e6636'];
    ctx.fillStyle = hazeColour(tones[Math.floor(tree.tone * 3) % 3], p.fwd);
    for (let tier = 0; tier < 3; tier++) {
      const ty = p.y - hgt * (0.28 + tier * 0.26);
      const tw = wdt * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(p.x, ty - hgt * 0.34);
      ctx.lineTo(p.x + tw / 2, ty);
      ctx.lineTo(p.x - tw / 2, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(p.x - Math.max(1, wdt * 0.05), p.y - hgt * 0.3, Math.max(2, wdt * 0.1), hgt * 0.3);
  }
}

function drawFires(view, proj) {
  const sorted = [...game.fires]
    .map((fire) => ({ fire, p: proj.project(fire.x, terrainHeight(fire.x, fire.z, seed), fire.z) }))
    .filter((e) => e.p)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { fire, p } of sorted) {
    const groundY = p.y;
    const wdt = fire.radius * 2 * p.scale;
    if (wdt < 3) continue;
    // Scorched earth.
    ctx.fillStyle = fire.out ? 'rgba(52,46,40,0.85)' : 'rgba(38,26,20,0.9)';
    ctx.beginPath();
    ctx.ellipse(p.x, groundY, wdt * 0.58, Math.max(2, wdt * 0.13), 0, 0, Math.PI * 2);
    ctx.fill();
    // Smoke column leaning downwind.
    const smokeH = (fire.out ? 130 : 240) * p.scale;
    for (let i = 0; i < 7; i++) {
      const k = i / 7;
      const sx = p.x + game.windX * k * 22 * p.scale + Math.sin(game.time * 0.9 + i * 1.7 + fire.x) * 7 * p.scale;
      const sy = groundY - smokeH * (0.24 + k * 0.76);
      const r = wdt * (0.15 + k * 0.25);
      ctx.fillStyle = fire.out
        ? `rgba(226,238,246,${0.3 - k * 0.18})`
        : `rgba(${86 + k * 44},${74 + k * 38},${66 + k * 34},${0.42 - k * 0.26})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (fire.out) continue;
    // Glow + flame tongues.
    const glow = ctx.createRadialGradient(p.x, groundY, 2, p.x, groundY, wdt * 0.85);
    glow.addColorStop(0, 'rgba(255,170,60,0.55)');
    glow.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(p.x, groundY, wdt * 0.85, wdt * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const tongues = 9;
    for (let i = 0; i < tongues; i++) {
      const fx = p.x + (i / (tongues - 1) - 0.5) * wdt * 0.92;
      const flicker = 0.72 + 0.28 * Math.sin(game.time * 11 + i * 2.39 + fire.x * 0.01);
      const fh = (46 + fire.intensity * 0.62) * p.scale * flicker * (1 - Math.abs(i / (tongues - 1) - 0.5) * 0.7);
      const fw = wdt * 0.11;
      const layers = [
        ['#e64a12', 1],
        ['#f5821f', 0.72],
        ['#ffc93c', 0.46],
        ['#fff3b0', 0.24],
      ];
      for (const [colour, k] of layers) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(fx - fw * k, groundY);
        ctx.quadraticCurveTo(fx - fw * k * 0.4, groundY - fh * k * 0.62, fx + Math.sin(game.time * 7 + i) * fw * 0.35, groundY - fh * k);
        ctx.quadraticCurveTo(fx + fw * k * 0.4, groundY - fh * k * 0.62, fx + fw * k, groundY);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawParticles(proj) {
  const sorted = particles
    .map((p) => ({ p, s: proj.project(p.x, p.y, p.z) }))
    .filter((e) => e.s)
    .sort((a, b) => b.s.fwd - a.s.fwd);
  for (const { p, s } of sorted) {
    const r = Math.max(1, p.size * s.scale * 0.55);
    if (p.kind === 'ember') ctx.fillStyle = 'rgba(255,150,50,0.9)';
    else if (p.kind === 'steam') ctx.fillStyle = 'rgba(235,245,250,0.5)';
    else if (p.kind === 'spray') ctx.fillStyle = 'rgba(240,250,255,0.85)';
    else ctx.fillStyle = 'rgba(160,220,255,0.85)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlaneShadow(proj) {
  const plane = game.plane;
  const gy = terrainHeight(plane.x, plane.z, seed);
  const p = proj.project(plane.x, gy, plane.z);
  if (!p) return;
  const agl = plane.alt - gy;
  const alpha = clamp(0.42 - agl / 900, 0.05, 0.42);
  const wdt = clamp(34000 / Math.max(60, agl + 90), 30, 300);
  ctx.fillStyle = `rgba(20,26,20,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, Math.min(p.y, canvas.height), wdt, wdt * 0.16, plane.bank * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function panelBox(x, y, w, h) {
  ctx.fillStyle = 'rgba(8,16,24,0.86)';
  ctx.strokeStyle = 'rgba(255,179,71,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
}

function drawBriefing(view) {
  const w = Math.min(840, view.w - 48);
  const h = 478;
  const x = (view.w - w) / 2;
  const y = (view.h - h) / 2 - 26;
  panelBox(x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('PINE VALLEY FIRE SEASON', view.w / 2, y + 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('EMBERLINE', view.w / 2, y + 98);
  ctx.fillStyle = '#bfe6f5';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('Water Bomber over Pine Valley', view.w / 2, y + 132);
  ctx.fillStyle = '#d7e8f2';
  ctx.font = '18px system-ui, sans-serif';
  const lines = [
    'Scoop water low over the lake, climb to the flame line,',
    'and drop it dead-centre before the fire reaches the village.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 166 + i * 25));

  // Mission cards.
  const cardW = (w - 64) / 3;
  MISSIONS.forEach((mission, i) => {
    const cx = x + 24 + i * (cardW + 8);
    const cy = y + 228;
    const selected = mission.id === game.mission.id;
    ctx.fillStyle = selected ? 'rgba(201,42,32,0.88)' : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = selected ? '#ffd98a' : 'rgba(140,210,240,0.4)';
    ctx.lineWidth = selected ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, 128, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(mission.id + ' · ' + mission.name, cx + cardW / 2, cy + 32);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#ffe9d6' : '#b9d2e0';
    const windKt = Math.round(Math.hypot(mission.windX, mission.windZ) * 1.944);
    ctx.fillText(mission.fireCount + ' fire fronts · wind ' + windKt + ' kt', cx + cardW / 2, cy + 60);
    ctx.fillText(Math.floor(mission.timeLimit / 60) + ':00 daylight', cx + cardW / 2, cy + 84);
    ctx.fillText('press ' + mission.id + ' to select', cx + cardW / 2, cy + 110);
  });

  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 17px system-ui, sans-serif';
  wrapCentred(game.mission.brief, view.w / 2, y + 384, w - 90, 22);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('↑↓ pitch · ←→ bank · Shift/Ctrl throttle · SPACE drop water · mouse steers, click drops', view.w / 2, y + 432);
  ctx.fillStyle = '#7ee787';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('Press ENTER to fly', view.w / 2, y + 464);
}

function wrapCentred(text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
}

function drawEndScreen(view) {
  const won = game.state === 'won';
  const w = Math.min(680, view.w - 48);
  const h = 400;
  const x = (view.w - w) / 2;
  const y = (view.h - h) / 2;
  panelBox(x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7ee787' : '#ff5a47';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(won ? 'VALLEY SAVED' : 'MISSION LOST', view.w / 2, y + 72);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(won ? 'Every front is out and the village still stands.' : game.loseReason, view.w / 2, y + 112);
  ctx.font = 'bold 30px ui-monospace, monospace';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('SCORE ' + game.score.toLocaleString('en-US'), view.w / 2, y + 168);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#b9d2e0';
  const accuracy = game.drops ? Math.round((game.hits / game.drops) * 100) : 0;
  ctx.fillText('Drops ' + game.drops + ' · on target ' + game.hits + ' (' + accuracy + '%) · hull ' + Math.round(game.plane.hull) + '%', view.w / 2, y + 208);
  ctx.fillText('Village ' + Math.max(0, Math.round(game.villageHealth)) + '% · daylight left ' + Math.max(0, Math.round(game.timeLeft)) + 's', view.w / 2, y + 238);
  ctx.fillStyle = '#7ee787';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText(won && game.mission.id < 3 ? 'ENTER — next mission · R — fly it again' : 'ENTER / R — fly again', view.w / 2, y + 308);
  ctx.fillStyle = '#9fc4d8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('1 / 2 / 3 choose a mission', view.w / 2, y + 344);
}

function render() {
  const view = { w: canvas.width, h: canvas.height };
  const proj = makeProjector(view);
  ctx.save();
  if (game.shake > 0.02 && !game.shotMode) {
    ctx.translate((Math.random() - 0.5) * game.shake * 9, (Math.random() - 0.5) * game.shake * 7);
  }
  drawSky(view);
  drawTerrain(view, proj);
  drawRunwayAndVillage(view, proj);
  drawTrees(proj);
  drawFires(view, proj);
  drawParticles(proj);
  drawPlaneShadow(proj);

  // Smoke veil when low over a fire.
  const near = nearestFire(game.fires, game.plane.x, game.plane.z);
  if (near && near.dist < 520 && game.plane.alt < 420) {
    ctx.fillStyle = `rgba(90,74,60,${clamp((520 - near.dist) / 520, 0, 1) * 0.3})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  // The bomber, big in the lower frame.
  const planeScale = (view.w / 1280) * 1.12;
  drawAircraft(ctx, view.w / 2, view.h * 0.76, planeScale, game.plane, game.time, { dropping: game.dropping });
  ctx.restore();

  game.firesLeft = firesRemaining(game.fires);
  game.groundAlt = terrainHeight(game.plane.x, game.plane.z, seed);
  drawHud(ctx, view, game);

  // Target marker on the nearest fire (edge-clamped with range when off-frame).
  if (near && game.state !== 'briefing') {
    const p = proj.project(near.fire.x, terrainHeight(near.fire.x, near.fire.z, seed) + 30, near.fire.z);
    const bearing = wrapAngle(Math.atan2(near.fire.x - game.plane.x, near.fire.z - game.plane.z) - game.plane.heading);
    if (p) drawTargetMarker(ctx, view, p.x, p.y, near.dist, Math.abs(bearing) < 0.9);
    else drawTargetMarker(ctx, view, bearing > 0 ? view.w - 60 : 60, view.h * 0.42, near.dist, false);
  }

  if (game.banner && game.time < game.bannerUntil) drawBanner(ctx, view, game.banner, game.bannerColour);
  if (game.state === 'briefing') drawBriefing(view);
  if (game.state === 'won' || game.state === 'lost') drawEndScreen(view);
  if (game.state === 'paused') drawBanner(ctx, view, 'PAUSED — P to resume', '#bfe6f5');
  if (game.muted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fc4d8';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('MUTED (M)', view.w - 20, view.h - 18);
  }
}

// ---------- wiring ----------

const input = createInput(canvas, {
  onDrop: () => tryDrop(),
  onMute: () => { game.muted = audio.toggleMute(); },
  onPause: () => {
    if (game.state === 'flying') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'flying';
  },
  onRestart: () => startMission(game.mission.id, false),
  onStart: () => startFlying(),
  onMission: (id) => startMission(id, game.state === 'briefing' || game.state === 'won' || game.state === 'lost'),
  onFirstGesture: () => audio.start(),
});

if (shot) applyShotPose(shot);
else startMission(1, true);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.shotMode && game.state !== 'paused') stepGame(dt);
  else if (game.shotMode) {
    game.time += dt * 0.35; // prop + flames breathe; the pose itself stays frozen
    stepParticles(dt * 0.35);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
