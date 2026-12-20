// The Emberline water bomber, drawn in code: red-and-white high-wing twin-pontoon
// firefighter seen from chase view, banking with the stick, prop disc spinning,
// spray streaming from the scoops and a water curtain on the drop.

export function drawAircraft(ctx, cx, cy, scale, plane, time, opts = {}) {
  const bank = plane.bank * 0.62;
  const bob = Math.sin(time * 2.1) * 3 * scale;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(bank);
  ctx.scale(scale, scale);

  // Scoop spray: two white fans off the pontoons.
  if (plane.scooping) {
    ctx.fillStyle = 'rgba(235,248,255,0.5)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 36, 52);
      ctx.lineTo(side * (104 + Math.sin(time * 31) * 12), 92);
      ctx.lineTo(side * 46, 84);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 9; i++) {
        const px = side * (52 + i * 7 + Math.sin(time * 23 + i * 2.4) * 5);
        const py = 62 + i * 4 + Math.cos(time * 19 + i) * 4;
        ctx.fillRect(px, py, 3, 3);
      }
      ctx.fillStyle = 'rgba(235,248,255,0.5)';
    }
  }
  // Drop curtain: a widening sheet of water under the belly.
  if (opts.dropping > 0) {
    const a = Math.min(1, opts.dropping);
    const grad = ctx.createLinearGradient(0, 40, 0, 300);
    grad.addColorStop(0, `rgba(150,215,255,${0.6 * a})`);
    grad.addColorStop(1, `rgba(190,235,255,${0.1 * a})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-24, 42);
    ctx.lineTo(24, 42);
    ctx.lineTo(64, 290);
    ctx.lineTo(-64, 290);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.8 * a})`;
    for (let i = 0; i < 26; i++) {
      const px = Math.sin(i * 37.7 + time * 9) * (30 + (i % 7) * 9);
      const py = 60 + ((i * 53 + time * 420) % 230);
      ctx.fillRect(px, py, 3.5, 9);
    }
  }

  // Tailplane + fin (behind the wing from chase view).
  ctx.fillStyle = '#c92a20';
  ctx.beginPath();
  ctx.moveTo(-72, 34);
  ctx.lineTo(72, 34);
  ctx.lineTo(58, 50);
  ctx.lineTo(-58, 50);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8e4da';
  ctx.beginPath();
  ctx.moveTo(-7, 46);
  ctx.lineTo(0, -34);
  ctx.lineTo(9, 46);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c92a20';
  ctx.beginPath();
  ctx.moveTo(-5, -6);
  ctx.lineTo(0, -34);
  ctx.lineTo(6, -6);
  ctx.closePath();
  ctx.fill();

  // Main wing: long straight firefighter wing with red tips.
  const wingGrad = ctx.createLinearGradient(-215, 0, 215, 0);
  wingGrad.addColorStop(0, '#b32318');
  wingGrad.addColorStop(0.16, '#f4f1e8');
  wingGrad.addColorStop(0.5, '#ffffff');
  wingGrad.addColorStop(0.84, '#f4f1e8');
  wingGrad.addColorStop(1, '#b32318');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-218, -16);
  ctx.lineTo(-40, -30);
  ctx.lineTo(40, -30);
  ctx.lineTo(218, -16);
  ctx.lineTo(212, 2);
  ctx.lineTo(40, -8);
  ctx.lineTo(-40, -8);
  ctx.lineTo(-212, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,30,20,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Engine nacelles on the wing.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#d63a2a';
    roundRect(ctx, side * 96 - 15, -34, 30, 30, 9);
    ctx.fill();
    ctx.fillStyle = '#8f1d12';
    roundRect(ctx, side * 96 - 15, -12, 30, 8, 4);
    ctx.fill();
    // Prop disc + blades.
    ctx.fillStyle = 'rgba(30,30,34,0.16)';
    ctx.beginPath();
    ctx.ellipse(side * 96, -40, 34, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(25,25,30,0.75)';
    ctx.lineWidth = 4;
    for (let b = 0; b < 3; b++) {
      const a = time * 42 + (b * Math.PI * 2) / 3 + side;
      ctx.beginPath();
      ctx.moveTo(side * 96, -40);
      ctx.lineTo(side * 96 + Math.cos(a) * 33, -40 + Math.sin(a) * 39);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(side * 96, -40, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage: white hull, red cheatline, cockpit glass, belly tank doors.
  const hullGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  hullGrad.addColorStop(0, '#cfc9ba');
  hullGrad.addColorStop(0.5, '#ffffff');
  hullGrad.addColorStop(1, '#c4bda9');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(0, -78); // nose
  ctx.bezierCurveTo(30, -70, 36, -30, 34, 8);
  ctx.bezierCurveTo(32, 40, 18, 58, 0, 62);
  ctx.bezierCurveTo(-18, 58, -32, 40, -34, 8);
  ctx.bezierCurveTo(-36, -30, -30, -70, 0, -78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,30,20,0.3)';
  ctx.stroke();
  ctx.fillStyle = '#d63a2a';
  ctx.beginPath();
  ctx.moveTo(-34, 6);
  ctx.lineTo(34, 6);
  ctx.lineTo(31, 24);
  ctx.lineTo(-31, 24);
  ctx.closePath();
  ctx.fill();
  // Cockpit glass with sun glint.
  const glass = ctx.createLinearGradient(-20, -72, 20, -40);
  glass.addColorStop(0, '#bfe6f5');
  glass.addColorStop(0.55, '#2c5d78');
  glass.addColorStop(1, '#17394e');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-19, -44);
  ctx.bezierCurveTo(-16, -66, 16, -66, 19, -44);
  ctx.bezierCurveTo(8, -36, -8, -36, -19, -44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-7, -56, 7, 3.4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Tank doors under the belly.
  ctx.fillStyle = '#7d1a10';
  roundRect(ctx, -17, 30, 34, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERLINE', 0, 2);

  // Pontoons on struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#5a5148';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(side * 20, 30);
    ctx.lineTo(side * 44, 58);
    ctx.moveTo(side * 8, 44);
    ctx.lineTo(side * 44, 58);
    ctx.stroke();
    const pont = ctx.createLinearGradient(side * 44 - 12, 0, side * 44 + 12, 0);
    pont.addColorStop(0, '#a51f14');
    pont.addColorStop(0.5, '#e2483a');
    pont.addColorStop(1, '#8f1d12');
    ctx.fillStyle = pont;
    ctx.beginPath();
    ctx.moveTo(side * 44, 34);
    ctx.bezierCurveTo(side * 44 + 13, 44, side * 44 + 12, 76, side * 44, 90);
    ctx.bezierCurveTo(side * 44 - 12, 76, side * 44 - 13, 44, side * 44, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(side * 44 - 11, 56, 22, 6);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
