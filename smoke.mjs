// Headless smoke tests for Emberline's pure models: flight, scoop, drop, fire,
// scoring, stall, win/lose conditions. Deterministic output, exit 0 on success.
// Run: node smoke.mjs

import { createPlane, stepFlight, dropWater, waterLandingPoint, headingDegrees, STALL_SPEED } from './game/src/flight-model.js';
import { createFire, stepFires, applyDrop, firesRemaining, nearestFire, dropScore, thermalAt } from './game/src/fire-model.js';
import { terrainHeight, surfaceKind, isWater, seededRng, WORLD } from './game/src/terrain.js';
import { MISSIONS, missionFires } from './game/src/missions.js';

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed++;
    console.log('ok   ' + name);
  } else {
    failed++;
    console.log('FAIL ' + name);
  }
}

const DT = 1 / 60;
const calm = { windX: 0, windZ: 0, thermal: 0, groundAlt: 40, overWater: false };

// Terrain: lake is water, village bench is flat-ish, rim is high, seed is stable.
check('lake centre is water', isWater(WORLD.lake.x, WORLD.lake.z));
check('lake surface kind is water', surfaceKind(WORLD.lake.x, WORLD.lake.z, 7) === 'water');
check('runway surface kind', surfaceKind(WORLD.runway.x, WORLD.runway.z, 7) === 'runway');
check('rim higher than valley', terrainHeight(3000, 3000, 7) > terrainHeight(0, -400, 7) + 120);
check('terrain deterministic', terrainHeight(123, -456, 7) === terrainHeight(123, -456, 7));
const rngA = seededRng(7);
const rngB = seededRng(7);
check('seeded rng deterministic', rngA() === rngB() && rngA() === rngB());

// Flight: throttle accelerates, bank turns, pitch climbs.
{
  const plane = createPlane(0, 0, 320, 0);
  const startSpeed = plane.speed;
  for (let i = 0; i < 240; i++) stepFlight(plane, { pitch: 0, bank: 0, throttleDelta: 0.55 }, DT, calm);
  check('throttle accelerates', plane.speed > startSpeed + 6);
  const h0 = plane.heading;
  for (let i = 0; i < 120; i++) stepFlight(plane, { pitch: 0, bank: 1, throttleDelta: 0 }, DT, calm);
  check('bank turns right', plane.heading > h0 + 0.4);
  check('heading degrees sane', headingDegrees(plane.heading) >= 0 && headingDegrees(plane.heading) < 360);
  const alt0 = plane.alt;
  for (let i = 0; i < 180; i++) stepFlight(plane, { pitch: 0.8, bank: 0, throttleDelta: 0.4 }, DT, calm);
  check('pitch up climbs', plane.alt > alt0 + 25);
}

// Stall: slow + nose up stalls and sinks; recovery with speed.
{
  const plane = createPlane(0, 0, 400, 0);
  plane.speed = STALL_SPEED - 4;
  plane.throttle = 0.1;
  let sawStall = false;
  for (let i = 0; i < 90; i++) {
    const events = stepFlight(plane, { pitch: 1, bank: 0, throttleDelta: -0.4 }, DT, calm);
    if (events.includes('stall')) sawStall = true;
  }
  check('stall triggers slow + nose up', sawStall && plane.stalled);
  check('stall sinks', plane.vy < -4);
  plane.speed = 60;
  stepFlight(plane, { pitch: -0.4, bank: 0, throttleDelta: 0.5 }, DT, calm);
  check('stall recovers with speed', !plane.stalled);
}

// Scoop: low over water fills the tank; high or fast does not.
{
  const plane = createPlane(WORLD.lake.x, WORLD.lake.z, 26, Math.PI / 2);
  plane.speed = 42;
  let full = false;
  for (let i = 0; i < 60 * 6; i++) {
    const ground = terrainHeight(plane.x, plane.z, 7);
    const events = stepFlight(plane, { pitch: 0, bank: 0, throttleDelta: 0.2 }, DT, {
      windX: 0, windZ: 0, thermal: 0, groundAlt: ground, overWater: isWater(plane.x, plane.z),
    });
    if (events.includes('tank-full')) full = true;
    plane.alt = ground + 16; // hold scoop height like a pilot would
  }
  check('scoop fills tank', plane.tank >= 99);
  check('tank-full event fires', full);
  const high = createPlane(WORLD.lake.x, WORLD.lake.z, 320, Math.PI / 2);
  stepFlight(high, { pitch: 0, bank: 0, throttleDelta: 0 }, DT, { ...calm, groundAlt: 8, overWater: true });
  check('no scoop at altitude', high.tank === 0 && !high.scooping);
}

// Drop: payload empties tank, landing point leads the plane and drifts downwind.
{
  const plane = createPlane(0, 0, 300, 0);
  plane.tank = 100;
  plane.speed = 50;
  const payload = dropWater(plane);
  check('drop empties tank', payload !== null && plane.tank === 0);
  check('empty drop is null', dropWater(plane) === null);
  const land = waterLandingPoint(payload, 40, 6, 0);
  check('water lands ahead of release', land.z > 120);
  check('water drifts downwind', land.x > 15);
}

// Fire: grows, creeps downwind toward village, threatens it when close.
{
  const fires = [createFire(0, 0, 70)];
  const before = fires[0].intensity;
  for (let i = 0; i < 60 * 20; i++) {
    stepFires(fires, DT, { windX: 6, windZ: -2, spread: 1, village: WORLD.village });
  }
  check('fire grows', fires[0].intensity > before + 5);
  check('fire creeps downwind', fires[0].x > 20 && fires[0].z < -5);
  const nearVillage = [createFire(WORLD.village.x - 200, WORLD.village.z, 90)];
  const events = stepFires(nearVillage, DT, { windX: 0, windZ: 0, spread: 1, village: WORLD.village });
  check('village-burning event near houses', events.some((e) => e.type === 'village-burning'));
}

// Drop coverage: centre hit douses far more than a graze; full tank can kill a young fire.
{
  const centre = [createFire(0, 0, 80)];
  const report = applyDrop(centre, 0, 0, 100);
  check('centre drop hits hard', report.hit && report.coverage > 0.95 && report.doused >= 79);
  check('centre drop extinguishes', centre[0].out && firesRemaining(centre) === 0);
  const graze = [createFire(0, 0, 80)];
  const grazeReport = applyDrop(graze, 150, 0, 100);
  check('graze douses less', grazeReport.doused < report.doused * 0.6);
  const miss = [createFire(0, 0, 80)];
  const missReport = applyDrop(miss, 900, 900, 100);
  check('far drop misses', !missReport.hit && miss[0].intensity === 80);
  check('score rewards coverage + combo', dropScore(report, 3) > dropScore(report, 0) && dropScore(missReport, 3) === 0);
}

// Thermal over fire lifts and shakes; none far away.
{
  const fires = [createFire(0, 0, 110)];
  const over = thermalAt(fires, 30, 0, 260);
  const far = thermalAt(fires, 2400, 2400, 260);
  check('thermal lifts over fire', over.lift > 3 && over.turbulence > 0.4);
  check('no thermal far away', far.lift === 0 && far.turbulence === 0);
}

// Full loop: scripted sortie — scoop, fly to fire, drop, repeat until out (win),
// and a neglect sortie where the village burns (lose). Pure-model integration.
{
  const mission = MISSIONS[0];
  const fires = missionFires(mission, 7);
  const plane = createPlane(mission.start.x, mission.start.z, mission.start.alt, mission.start.heading);
  let score = 0;
  let combo = 0;
  let seconds = 0;
  while (firesRemaining(fires) > 0 && seconds < mission.timeLimit) {
    // Autopilot: if tank empty head for the lake, else head for the nearest fire.
    const target = plane.tank > 60
      ? nearestFire(fires, plane.x, plane.z).fire
      : { x: WORLD.lake.x, z: WORLD.lake.z };
    const desired = Math.atan2(target.x - plane.x, target.z - plane.z);
    let diff = desired - plane.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const ground = terrainHeight(plane.x, plane.z, 7);
    const overLake = isWater(plane.x, plane.z);
    const wantAlt = plane.tank > 60 ? ground + 190 : ground + 16;
    const pitch = Math.max(-0.8, Math.min(0.8, (wantAlt - plane.alt) / 60));
    const bank = overLake && plane.tank <= 60 ? 0 : Math.max(-1, Math.min(1, diff * 1.6));
    stepFlight(plane, { pitch, bank, throttleDelta: plane.speed < 47 ? 0.4 : -0.15 }, DT, {
      windX: mission.windX, windZ: mission.windZ, thermal: thermalAt(fires, plane.x, plane.z, plane.alt).lift,
      groundAlt: ground, overWater: overLake,
    });
    stepFires(fires, DT, { windX: mission.windX, windZ: mission.windZ, spread: mission.spread, village: WORLD.village });
    const near = nearestFire(fires, plane.x, plane.z);
    // Drop when the predicted landing point (lead + wind drift) crosses the fire.
    const predicted = near
      ? waterLandingPoint(
          { x: plane.x, z: plane.z, alt: plane.alt, heading: plane.heading, speed: plane.speed },
          terrainHeight(near.fire.x, near.fire.z, 7), mission.windX, mission.windZ,
        )
      : null;
    const predictedMiss = predicted ? Math.hypot(predicted.x - near.fire.x, predicted.z - near.fire.z) : Infinity;
    if (plane.tank > 60 && near && predictedMiss < 55) {
      const payload = dropWater(plane);
      const land = predicted;
      const report = applyDrop(fires, land.x, land.z, payload.amount);
      if (report.hit) {
        combo++;
        score += dropScore(report, combo);
      } else combo = 0;
    }
    seconds += DT;
  }
  check('scripted sortie wins mission 1', firesRemaining(fires) === 0);
  check('win inside daylight', seconds < mission.timeLimit);
  check('sortie scores', score > 300);
  console.log('info sortie: ' + Math.round(seconds) + 's, score ' + score + ', fires left ' + firesRemaining(fires) + ' [' + fires.map((f) => Math.round(f.intensity)).join(',') + ']');
}
{
  // Neglect: nobody flies, fronts reach the village.
  const fires = [createFire(WORLD.village.x - 700, WORLD.village.z + 150, 100)];
  let villageHealth = 100;
  let seconds = 0;
  while (villageHealth > 0 && seconds < 900) {
    const events = stepFires(fires, DT, { windX: 6, windZ: -2, spread: 1.2, village: WORLD.village });
    if (events.some((e) => e.type === 'village-burning')) villageHealth -= DT * 3.4;
    seconds += DT;
  }
  check('neglected fire burns the village (lose path)', villageHealth <= 0);
}

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
