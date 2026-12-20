// Deterministic screenshot poses (?shot=cover|scoop|briefing|drop&seed=N).
// Each pose freezes a rich, readable moment of the real game for the dossier shots.

export function parseShot(search) {
  const params = new URLSearchParams(search);
  const seed = Number(params.get('seed')) || 7;
  const shot = params.get('shot');
  return { seed, shot: ['cover', 'scoop', 'briefing', 'drop'].includes(shot) ? shot : null };
}

// Plane/fire placements chosen so lake, fire line, village and runway read in frame.
export const SHOT_POSES = {
  cover: {
    mission: 2,
    state: 'flying',
    plane: { x: -140, z: -880, alt: 212, heading: 0.7, speed: 52, bank: 0.3, pitch: -0.08, tank: 64, hull: 92, scooping: false },
    fires: [
      { x: 430, z: -330, intensity: 118 },
      { x: -420, z: -60, intensity: 84 },
      { x: 900, z: -540, intensity: 96 },
    ],
    dropping: 1,
    score: 1840,
    combo: 2,
    timeLeft: 214,
    banner: 'DROP! ON THE FLAME LINE',
    time: 12.4,
  },
  scoop: {
    mission: 1,
    state: 'flying',
    plane: { x: -1780, z: 745, alt: 21, heading: 1.42, speed: 41, bank: -0.1, pitch: 0.02, tank: 57, hull: 100, scooping: true },
    fires: [
      { x: -250, z: 150, intensity: 70 },
      { x: 430, z: -330, intensity: 88 },
    ],
    dropping: 0,
    score: 640,
    combo: 0,
    timeLeft: 288,
    banner: 'SCOOPING — TANK FILLING',
    time: 8.2,
  },
  briefing: {
    mission: 1,
    state: 'briefing',
    plane: { x: -950, z: -650, alt: 350, heading: 0.85, speed: 48, bank: 0.18, pitch: 0, tank: 0, hull: 100, scooping: false },
    fires: [
      { x: -250, z: 150, intensity: 76 },
      { x: 430, z: -330, intensity: 92 },
    ],
    dropping: 0,
    score: 0,
    combo: 0,
    timeLeft: 360,
    banner: '',
    time: 4.6,
  },
  drop: {
    mission: 2,
    state: 'flying',
    plane: { x: 520, z: -2250, alt: 215, heading: 0.24, speed: 50, bank: -0.2, pitch: -0.05, tank: 0, hull: 86, scooping: false },
    fires: [
      { x: 430, z: -330, intensity: 0 },
      { x: 60, z: -760, intensity: 0 },
      { x: 900, z: -540, intensity: 26 },
    ],
    dropping: 0,
    score: 3920,
    combo: 4,
    timeLeft: 96,
    banner: 'ONE FRONT LEFT — VILLAGE SAFE',
    time: 21.7,
  },
};
