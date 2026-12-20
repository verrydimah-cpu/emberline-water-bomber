// Emberline fire model: pure and deterministic. Fires grow, creep downwind toward the
// village, and are knocked down by well-placed water drops. No DOM, smoke-testable.

import { clamp } from './flight-model.js';

export function createFire(x, z, intensity) {
  return { x, z, intensity, maxIntensity: intensity, radius: 55 + intensity * 0.55, out: false, steam: 0 };
}

// Advance every fire. opts: {windX, windZ, spread (multiplier), village:{x,z}}
// Returns events: {type:'village-threat'|'village-burning', fire} when a front arrives.
export function stepFires(fires, dt, opts) {
  const events = [];
  for (const fire of fires) {
    if (fire.out) {
      fire.steam = Math.max(0, fire.steam - dt * 0.25);
      continue;
    }
    // Growth slows as the front matures; wind feeds the flames.
    const windBoost = 1 + Math.hypot(opts.windX, opts.windZ) * 0.05;
    fire.intensity = clamp(fire.intensity + dt * 0.44 * opts.spread * windBoost, 0, 160);
    fire.radius = 55 + fire.intensity * 0.55;
    // The front creeps downwind, and a little toward the village (fuel + slope).
    const creep = dt * (1.1 + fire.intensity * 0.012) * opts.spread;
    fire.x += opts.windX * creep * 0.55;
    fire.z += opts.windZ * creep * 0.55;
    const dx = opts.village.x - fire.x;
    const dz = opts.village.z - fire.z;
    const dist = Math.hypot(dx, dz) || 1;
    fire.x += (dx / dist) * creep * 0.35;
    fire.z += (dz / dist) * creep * 0.35;
    if (dist < 260) events.push({ type: 'village-burning', fire });
    else if (dist < 620) events.push({ type: 'village-threat', fire });
  }
  return events;
}

// A water drop landing at (x,z) with `amount` percent of a tank. Accuracy is judged by
// how much of the fire's disc the water curtain covers. Returns a hit report.
export function applyDrop(fires, x, z, amount) {
  let best = null;
  let totalDoused = 0;
  for (const fire of fires) {
    if (fire.out) continue;
    const dist = Math.hypot(fire.x - x, fire.z - z);
    const reach = fire.radius + 95; // water curtain footprint
    if (dist > reach) continue;
    const coverage = clamp(1 - dist / reach, 0, 1); // 1 = dead centre
    const power = amount * (0.15 + coverage * 1.35);
    const before = fire.intensity;
    fire.intensity = Math.max(0, fire.intensity - power);
    fire.radius = 55 + fire.intensity * 0.55;
    fire.steam = 1;
    totalDoused += before - fire.intensity;
    if (fire.intensity <= 0.5) {
      fire.intensity = 0;
      fire.out = true;
    }
    if (!best || coverage > best.coverage) best = { fire, coverage, dist };
  }
  return {
    hit: best !== null,
    coverage: best ? best.coverage : 0,
    doused: totalDoused,
    extinguished: fires.filter((f) => f.out).length,
    nearestDist: best ? best.dist : Infinity,
  };
}

export function firesRemaining(fires) {
  return fires.filter((f) => !f.out).length;
}

export function nearestFire(fires, x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const fire of fires) {
    if (fire.out) continue;
    const d = Math.hypot(fire.x - x, fire.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = fire;
    }
  }
  return best ? { fire: best, dist: bestDist } : null;
}

// Score for one drop: coverage and doused intensity, combo multiplier for chained hits.
export function dropScore(report, combo) {
  if (!report.hit) return 0;
  const base = Math.round(report.doused * 6 + report.coverage * 240);
  return Math.round(base * (1 + Math.min(combo, 8) * 0.15));
}

// Thermal lift (m/s) the plane feels over/near a fire, plus turbulence strength 0..1.
export function thermalAt(fires, x, z, alt) {
  let lift = 0;
  let turbulence = 0;
  for (const fire of fires) {
    if (fire.out) continue;
    const d = Math.hypot(fire.x - x, fire.z - z);
    const reach = fire.radius + 190;
    if (d < reach && alt < 620) {
      const k = (1 - d / reach) * clamp(fire.intensity / 100, 0.3, 1.4);
      lift += k * 7.5;
      turbulence = Math.max(turbulence, k);
    }
  }
  return { lift, turbulence: clamp(turbulence, 0, 1) };
}
