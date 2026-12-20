// The three Emberline sorties over Pine Valley. Fire fronts start between the lake and
// the village; wind decides how hard they run at the houses.

import { createFire } from './fire-model.js';
import { seededRng, WORLD } from './terrain.js';

export const MISSIONS = [
  {
    id: 1,
    name: 'Pine Creek Calm',
    brief: 'Two young fronts on the creek ridge. Light west wind, plenty of daylight. Scoop from the lake, drop on the flame line, keep the village out of it.',
    windX: 2.2,
    windZ: -0.8,
    gust: 0,
    spread: 0.8,
    timeLimit: 360,
    fireCount: 2,
    fireIntensity: 62,
    start: { x: -1500, z: -500, alt: 300, heading: 0.35 },
  },
  {
    id: 2,
    name: 'Ridge Wind',
    brief: 'A crosswind is pushing three fronts down the ridge toward the runway. Drops drift — lead your target upwind and watch the thermals over the flames.',
    windX: 6.5,
    windZ: -2.4,
    gust: 2.2,
    spread: 1.15,
    timeLimit: 330,
    fireCount: 3,
    fireIntensity: 78,
    start: { x: -1900, z: -900, alt: 340, heading: 0.55 },
  },
  {
    id: 3,
    name: 'Ember Storm',
    brief: 'Four fronts, gusting wind, violent thermals. The village has minutes, not hours. Chain your drops, mind the stall on the scoop run, bring her home.',
    windX: 9.5,
    windZ: -3.6,
    gust: 4.5,
    spread: 1.45,
    timeLimit: 300,
    fireCount: 4,
    fireIntensity: 92,
    start: { x: -2100, z: -1200, alt: 380, heading: 0.7 },
  },
];

// Fire starts: seeded spots on the forest arc between lake and village.
export function missionFires(mission, seed) {
  const rng = seededRng(seed * 101 + mission.id * 17);
  const spots = [
    { x: -250, z: 150 },
    { x: 420, z: -320 },
    { x: 60, z: -760 },
    { x: 880, z: -520 },
    { x: -620, z: -420 },
  ];
  const fires = [];
  for (let i = 0; i < mission.fireCount; i++) {
    const s = spots[i % spots.length];
    fires.push(createFire(s.x + (rng() - 0.5) * 260, s.z + (rng() - 0.5) * 260, mission.fireIntensity + rng() * 22));
  }
  return fires;
}

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

export { WORLD };
