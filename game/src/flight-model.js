// Emberline flight model: pure, deterministic, no DOM. Used by the game loop and smoke.mjs.
// Units: metres, seconds, radians. Heading 0 = north (+z), clockwise (east = +x).

export const STALL_SPEED = 26; // m/s (~50 kt): below this with nose up, the wing stalls
export const MAX_SPEED = 78; // m/s (~152 kt)
export const MIN_SPEED = 18;

export function createPlane(x, z, alt, heading) {
  return {
    x, z, alt, heading,
    speed: 46, // m/s cruise
    pitch: 0, // -1..1 nose down..up (visual + climb)
    bank: 0, // -1..1 left..right
    throttle: 0.62,
    vy: 0, // vertical speed m/s
    tank: 0, // 0..100 water
    hull: 100,
    stalled: false,
    scooping: false,
  };
}

export function headingVector(heading) {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingDegrees(heading) {
  const d = Math.round((heading * 180) / Math.PI) % 360;
  return (d + 360) % 360;
}

// One physics step. input: {pitch:-1..1, bank:-1..1, throttleDelta, drop}
// env: {windX, windZ, thermal (m/s lift), groundAlt, overWater}
export function stepFlight(plane, input, dt, env) {
  const events = [];
  plane.throttle = clamp(plane.throttle + (input.throttleDelta || 0) * dt, 0, 1);

  // Bank rolls toward the stick, heading follows bank (coordinated turn).
  const bankTarget = clamp(input.bank || 0, -1, 1);
  plane.bank += (bankTarget - plane.bank) * Math.min(1, dt * 3.2);
  const turnRate = plane.bank * 0.55 * clamp(plane.speed / 46, 0.55, 1.25);
  plane.heading = wrapAngle(plane.heading + turnRate * dt);

  // Pitch stick, smoothed.
  const pitchTarget = clamp(input.pitch || 0, -1, 1);
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 2.6);

  // Speed: engine thrust vs drag vs gravity along the flight path; a full tank drags.
  const thrust = plane.throttle * 15;
  const drag = 0.0038 * plane.speed * plane.speed + plane.tank * 0.012;
  const gravity = -plane.pitch * 9.5;
  plane.speed = clamp(plane.speed + (thrust - drag + gravity) * dt, MIN_SPEED, MAX_SPEED);

  // Stall: slow + nose up. Nose drops, sink rises, controls go mushy until speed returns.
  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < STALL_SPEED && plane.pitch > 0.12;
  if (plane.stalled && !wasStalled) events.push('stall');
  if (!plane.stalled && wasStalled) events.push('stall-recovered');

  // Vertical speed from pitch and speed, plus thermal lift over fires.
  let vy = plane.pitch * plane.speed * 0.34;
  if (plane.stalled) vy -= 11;
  vy += env.thermal || 0;
  plane.vy += (vy - plane.vy) * Math.min(1, dt * 2.2);
  plane.alt += plane.vy * dt;

  // Ground effect ceiling/floor handled by caller via groundAlt damage; here just clamp sky.
  plane.alt = clamp(plane.alt, 2, 1400);

  // Move over the ground, wind pushes the airframe.
  const dir = headingVector(plane.heading);
  plane.x += (dir.x * plane.speed + (env.windX || 0)) * dt;
  plane.z += (dir.z * plane.speed + (env.windZ || 0)) * dt;

  // Scooping: low, slow-ish, level over water fills the tank and throws spray.
  const agl = plane.alt - (env.groundAlt || 0);
  const canScoop = env.overWater && agl < 26 && agl > 1 && plane.speed < 58 && Math.abs(plane.bank) < 0.45;
  plane.scooping = canScoop && plane.tank < 100;
  if (canScoop) {
    const before = plane.tank;
    plane.tank = clamp(plane.tank + dt * 34, 0, 100);
    plane.speed = Math.max(MIN_SPEED + 6, plane.speed - dt * 3.2); // scoop drag
    if (before < 100 && plane.tank >= 100) events.push('tank-full');
    else if (before === 0) events.push('scoop-start');
  }
  return events;
}

// Drop the whole tank. Returns the water payload or null when empty.
export function dropWater(plane) {
  if (plane.tank <= 1) return null;
  const payload = { amount: plane.tank, x: plane.x, z: plane.z, alt: plane.alt, heading: plane.heading, speed: plane.speed };
  plane.tank = 0;
  return payload;
}

// Where dropped water lands: it keeps forward speed, falls under gravity, drifts with wind.
export function waterLandingPoint(payload, groundAlt, windX, windZ) {
  const fall = Math.max(0, payload.alt - groundAlt);
  const t = Math.sqrt((2 * fall) / 9.8);
  const dir = headingVector(payload.heading);
  return {
    x: payload.x + dir.x * payload.speed * 0.82 * t + (windX || 0) * t * 0.7,
    z: payload.z + dir.z * payload.speed * 0.82 * t + (windZ || 0) * t * 0.7,
    fallTime: t,
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
