// Pine Valley terrain: a seeded heightfield with a scoop lake, a river, a village and
// its runway, pine forest on the slopes and snow on the rim. Pure functions, no DOM.

export const WORLD = {
  size: 6400, // metres square, centred on origin
  lake: { x: -1500, z: 750, rx: 980, rz: 560 },
  village: { x: 1450, z: -1150 },
  runway: { x: 820, z: -1750, heading: 0.12, length: 980, width: 90 },
};

// Small seeded RNG (mulberry32) so ?seed= fully determines terrain detail and fires.
export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function lakeFactor(x, z) {
  const dx = (x - WORLD.lake.x) / WORLD.lake.rx;
  const dz = (z - WORLD.lake.z) / WORLD.lake.rz;
  return dx * dx + dz * dz; // < 1 is water
}

export function isWater(x, z) {
  if (lakeFactor(x, z) < 0.92) return true;
  // The river: a lazy S from the lake's east shore down past the village.
  const riverX = -520 + Math.sin(z * 0.0011) * 420 + z * 0.16;
  return Math.abs(x - riverX) < 46 && z < 900 && z > -2600;
}

export function runwayFactor(x, z) {
  const r = WORLD.runway;
  const dx = x - r.x;
  const dz = z - r.z;
  const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
  const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
  return { along, across, onStrip: Math.abs(along) < r.length / 2 && Math.abs(across) < r.width / 2 };
}

// Ground elevation in metres. Valley floor ~40 m, rim peaks ~620 m with snow.
export function terrainHeight(x, z, seed) {
  const distC = Math.hypot(x, z + 200) / (WORLD.size * 0.5);
  const rim = Math.pow(Math.max(0, distC - 0.42), 2) * 1500;
  const hills =
    smoothNoise(x / 1500, z / 1500, seed) * 150 +
    smoothNoise(x / 520, z / 520, seed + 7) * 46 +
    smoothNoise(x / 170, z / 170, seed + 13) * 11;
  let h = 34 + hills * (0.35 + distC * 0.9) + rim;
  // Carve the lake basin and flatten the village bench + runway.
  const lf = lakeFactor(x, z);
  if (lf < 1.7) h = Math.min(h, 6 + Math.max(0, lf - 0.8) * 90);
  const vd = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  if (vd < 620) h = h * (vd / 620) + 52 * (1 - vd / 620);
  const rf = runwayFactor(x, z);
  if (Math.abs(rf.along) < 700 && Math.abs(rf.across) < 260) h = Math.min(h, 48 + Math.abs(rf.across) * 0.04);
  return h;
}

// Surface kind for colouring: water, sand, meadow, forest, rock, snow, village, runway.
export function surfaceKind(x, z, seed) {
  if (isWater(x, z)) return 'water';
  if (runwayFactor(x, z).onStrip) return 'runway';
  const vd = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  if (vd < 330) return 'village';
  const h = terrainHeight(x, z, seed);
  if (h > 430) return 'snow';
  if (h > 300) return 'rock';
  const lf = lakeFactor(x, z);
  if (lf < 1.18) return 'sand';
  const n = smoothNoise(x / 700, z / 700, seed + 29);
  if (h < 95 && n < 0.42) return 'meadow';
  return 'forest';
}

// Deterministic pine placement on a jittered grid; returns trees near (cx,cz) in radius.
export function treesNear(cx, cz, radius, seed, limit) {
  const trees = [];
  const step = 95;
  const x0 = Math.floor((cx - radius) / step);
  const x1 = Math.ceil((cx + radius) / step);
  const z0 = Math.floor((cz - radius) / step);
  const z1 = Math.ceil((cz + radius) / step);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const jx = (hash2(gx, gz, seed + 41) - 0.5) * 70;
      const jz = (hash2(gx, gz, seed + 43) - 0.5) * 70;
      const x = gx * step + jx;
      const z = gz * step + jz;
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      const kind = surfaceKind(x, z, seed);
      if (kind !== 'forest' && kind !== 'meadow') continue;
      if (hash2(gx, gz, seed + 47) < 0.34) continue; // clearings
      trees.push({ x, z, h: 17 + hash2(gx, gz, seed + 53) * 15, tone: hash2(gx, gz, seed + 59) });
      if (trees.length >= limit) return trees;
    }
  }
  return trees;
}

// Village houses: fixed seeded layout so the minimap and 3D view agree.
export function villageHouses(seed) {
  const rng = seededRng(seed * 31 + 7);
  const houses = [];
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const r = 40 + rng() * 270;
    houses.push({
      x: WORLD.village.x + Math.cos(a) * r,
      z: WORLD.village.z + Math.sin(a) * r * 0.8,
      w: 26 + rng() * 22,
      h: 12 + rng() * 10,
      tone: rng(),
      rot: rng() * Math.PI,
    });
  }
  return houses;
}
