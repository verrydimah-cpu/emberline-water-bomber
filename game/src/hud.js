// Emberline HUD: lit instrument blocks (ALT / SPD / HDG), compass strip, water tank
// and hull bars, wind readout, minimap of Pine Valley, and the target marker.

import { headingDegrees } from './flight-model.js';
import { WORLD } from './terrain.js';

const PANEL = 'rgba(10,18,26,0.72)';
const EDGE = 'rgba(140,210,240,0.55)';
const INK = '#eaf6ff';
const DIM = '#9fc4d8';
const AMBER = '#ffb347';
const RED = '#ff5a47';
const GREEN = '#7ee787';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function instrument(ctx, x, y, label, value, unit, warn) {
  panel(ctx, x, y, 132, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(label, x + 12, y + 22);
  ctx.fillStyle = warn ? RED : INK;
  ctx.font = 'bold 33px ui-monospace, monospace';
  ctx.fillText(value, x + 12, y + 58);
  const w = ctx.measureText(value).width;
  ctx.fillStyle = DIM;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(unit, x + 17 + w, y + 58);
}

export function drawHud(ctx, view, game) {
  const { w, h } = view;
  const plane = game.plane;
  const altFt = Math.max(0, Math.round((plane.alt - game.groundAlt) * 3.281));
  const spdKt = Math.round(plane.speed * 1.944);
  const hdg = String(headingDegrees(plane.heading)).padStart(3, '0');

  instrument(ctx, 18, h - 196, 'ALT AGL', String(altFt), 'ft', altFt < 160);
  instrument(ctx, 18, h - 110, 'SPEED', String(spdKt), 'kt', plane.stalled);
  instrument(ctx, w - 150, h - 196, 'HEADING', hdg + '°', '', false);
  // Vertical speed mini readout under heading.
  panel(ctx, w - 150, h - 110, 132, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('VERT SPEED', w - 138, h - 88);
  ctx.fillStyle = plane.vy < -9 ? RED : INK;
  ctx.font = 'bold 30px ui-monospace, monospace';
  const vs = Math.round(plane.vy * 197);
  ctx.fillText((vs >= 0 ? '+' : '') + vs, w - 138, h - 54);
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('ft/min', w - 138, h - 42);

  drawCompass(ctx, w, plane.heading);
  drawBars(ctx, w, game);
  drawMinimap(ctx, w, game);
  drawScoreStrip(ctx, w, game);
}

function drawCompass(ctx, w, heading) {
  const cw = 380;
  const x = (w - cw) / 2;
  const y = 14;
  panel(ctx, x, y, cw, 44);
  const deg = headingDegrees(heading);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, cw, 44, 10);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const mark = ((deg + d) % 360 + 360) % 360;
    const mx = x + cw / 2 + d * 3.1;
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[mark];
    ctx.fillStyle = card ? AMBER : DIM;
    ctx.font = card ? 'bold 17px system-ui, sans-serif' : 'bold 12px ui-monospace, monospace';
    ctx.fillText(card || String(mark).padStart(3, '0'), mx, y + 29);
    ctx.fillRect(mx - 1, y + 34, 2, 7);
  }
  ctx.restore();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(x + cw / 2 - 7, y);
  ctx.lineTo(x + cw / 2 + 7, y);
  ctx.lineTo(x + cw / 2, y + 11);
  ctx.closePath();
  ctx.fill();
}

function bar(ctx, x, y, w, label, frac, colour, text) {
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 17, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(12, w * Math.min(1, frac)), 17, 6);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText(text, x + w + 10, y + 14);
}

function drawBars(ctx, w, game) {
  const x = 18;
  const y = 18;
  panel(ctx, x, y, 292, 118);
  const tank = game.plane.tank;
  bar(ctx, x + 16, y + 30, 190, 'WATER TANK', tank / 100, tank > 95 ? GREEN : '#38b6e8', Math.round(tank) + '%');
  const hull = game.plane.hull;
  bar(ctx, x + 16, y + 72, 190, 'HULL', hull / 100, hull < 35 ? RED : hull < 65 ? AMBER : GREEN, Math.round(hull) + '%');
  ctx.fillStyle = game.plane.scooping ? GREEN : DIM;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(game.plane.scooping ? 'SCOOPING…' : tank > 95 ? 'TANK FULL — DROP ON FIRE (SPACE)' : tank > 1 ? 'WATER ABOARD' : 'SCOOP LOW OVER THE LAKE', x + 16, y + 108);
}

function drawScoreStrip(ctx, w, game) {
  const x = w - 352;
  const y = 70;
  panel(ctx, x, y, 334, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('MISSION ' + game.mission.id + ' · ' + game.mission.name.toUpperCase(), x + 16, y + 24);
  ctx.fillStyle = INK;
  ctx.font = 'bold 27px ui-monospace, monospace';
  ctx.fillText('SCORE ' + game.score.toLocaleString('en-US'), x + 16, y + 56);
  const mins = Math.floor(Math.max(0, game.timeLeft) / 60);
  const secs = String(Math.floor(Math.max(0, game.timeLeft) % 60)).padStart(2, '0');
  ctx.fillStyle = game.timeLeft < 45 ? RED : AMBER;
  ctx.font = 'bold 17px ui-monospace, monospace';
  ctx.fillText('⏱ ' + mins + ':' + secs, x + 228, y + 56);
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  const windKt = Math.round(Math.hypot(game.windX, game.windZ) * 1.944);
  const windFrom = String(Math.round(((Math.atan2(-game.windX, -game.windZ) * 180) / Math.PI + 360) % 360)).padStart(3, '0');
  ctx.fillText('FIRES LEFT ' + game.firesLeft + '   WIND ' + windFrom + '°/' + windKt + 'kt   COMBO ×' + (1 + Math.min(game.combo, 8) * 0.15).toFixed(2), x + 16, y + 80);
}

function drawMinimap(ctx, w, game) {
  const size = 196;
  const x = w - size - 18;
  const y = 172;
  panel(ctx, x, y, size, size + 26);
  ctx.fillStyle = DIM;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PINE VALLEY', x + 10, y + 17);
  const mapX = (wx) => x + 8 + ((wx + WORLD.size / 2) / WORLD.size) * (size - 16);
  const mapY = (wz) => y + 24 + ((WORLD.size / 2 - wz) / WORLD.size) * (size - 16);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 22, size - 12, size - 12, 8);
  ctx.clip();
  ctx.fillStyle = '#2c4a34';
  ctx.fillRect(x + 6, y + 22, size - 12, size - 12);
  // Lake + river
  ctx.fillStyle = '#2e8fc7';
  ctx.beginPath();
  ctx.ellipse(mapX(WORLD.lake.x), mapY(WORLD.lake.z), (WORLD.lake.rx / WORLD.size) * (size - 16), (WORLD.lake.rz / WORLD.size) * (size - 16), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2e8fc7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = 900; z >= -2600; z -= 200) {
    const rx = -520 + Math.sin(z * 0.0011) * 420 + z * 0.16;
    if (z === 900) ctx.moveTo(mapX(rx), mapY(z));
    else ctx.lineTo(mapX(rx), mapY(z));
  }
  ctx.stroke();
  // Runway + village
  ctx.strokeStyle = '#d8d4c8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(mapX(WORLD.runway.x - Math.sin(WORLD.runway.heading) * 490), mapY(WORLD.runway.z - Math.cos(WORLD.runway.heading) * 490));
  ctx.lineTo(mapX(WORLD.runway.x + Math.sin(WORLD.runway.heading) * 490), mapY(WORLD.runway.z + Math.cos(WORLD.runway.heading) * 490));
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(mapX(WORLD.village.x), mapY(WORLD.village.z), 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3d16';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VILLAGE', mapX(WORLD.village.x), mapY(WORLD.village.z) + 18);
  // Fires pulse
  for (const fire of game.fires) {
    if (fire.out) {
      ctx.fillStyle = 'rgba(180,220,255,0.8)';
      ctx.beginPath();
      ctx.arc(mapX(fire.x), mapY(fire.z), 4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const pulse = 6 + Math.sin(game.time * 5 + fire.x) * 2;
    ctx.fillStyle = 'rgba(255,90,40,0.45)';
    ctx.beginPath();
    ctx.arc(mapX(fire.x), mapY(fire.z), pulse + 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6a2a';
    ctx.beginPath();
    ctx.arc(mapX(fire.x), mapY(fire.z), pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(mapX(fire.x), mapY(fire.z), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Plane wedge
  const px = mapX(game.plane.x);
  const py = mapY(game.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c92a20';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Diamond marker over the nearest fire with range; clamps to screen edge when behind.
export function drawTargetMarker(ctx, view, sx, sy, distM, onScreen) {
  const x = Math.max(78, Math.min(view.w - 78, sx));
  const y = Math.max(90, Math.min(view.h - 150, sy));
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(17, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(-17, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillStyle = 'rgba(10,18,26,0.75)';
  const label = 'FIRE ' + (distM >= 1000 ? (distM / 1000).toFixed(1) + ' km' : Math.round(distM) + ' m') + (onScreen ? '' : ' ◂▸');
  const tw = ctx.measureText(label).width + 16;
  ctx.beginPath();
  ctx.roundRect(x - tw / 2, y + 22, tw, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#ffd9d2';
  ctx.fillText(label, x, y + 38);
}

export function drawBanner(ctx, view, text, colour) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 44;
  ctx.fillStyle = 'rgba(10,18,26,0.78)';
  ctx.beginPath();
  ctx.roundRect(view.w / 2 - tw / 2, 72, tw, 50, 12);
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fillText(text, view.w / 2, 107);
}
