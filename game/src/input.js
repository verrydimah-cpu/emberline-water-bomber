// Keyboard + mouse controls for Emberline.
// Arrows/WASD pitch & bank, Shift/Ctrl (or E/Q) throttle, SPACE drop, M mute, P pause,
// R restart, Enter start. Moving the mouse steers; click drops water.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const state = {
    pitch: 0,
    bank: 0,
    throttleDelta: 0,
    mouseSteer: false,
    mouseX: 0.5,
    mouseY: 0.5,
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ') hooks.onDrop();
    if (k === 'm') hooks.onMute();
    if (k === 'p') hooks.onPause();
    if (k === 'r') hooks.onRestart();
    if (k === 'enter') hooks.onStart();
    if (k === '1' || k === '2' || k === '3') hooks.onMission(Number(k));
    hooks.onFirstGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) / r.width;
    state.mouseY = (e.clientY - r.top) / r.height;
    state.mouseSteer = true;
  });
  canvas.addEventListener('mousedown', () => {
    hooks.onFirstGesture();
    hooks.onDrop();
  });
  canvas.addEventListener('touchstart', (e) => {
    hooks.onFirstGesture();
    const t = e.touches[0];
    const r = canvas.getBoundingClientRect();
    state.mouseX = (t.clientX - r.left) / r.width;
    state.mouseY = (t.clientY - r.top) / r.height;
    state.mouseSteer = true;
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    const r = canvas.getBoundingClientRect();
    state.mouseX = (t.clientX - r.left) / r.width;
    state.mouseY = (t.clientY - r.top) / r.height;
  }, { passive: true });

  // Sample the sticks each frame. Keyboard wins; mouse steers when keys are neutral.
  function sample() {
    let pitch = 0;
    let bank = 0;
    if (keys.has('arrowup') || keys.has('w')) pitch += 1;
    if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
    if (keys.has('arrowright') || keys.has('d')) bank += 1;
    if (keys.has('arrowleft') || keys.has('a')) bank -= 1;
    if (pitch === 0 && bank === 0 && state.mouseSteer) {
      bank = clampUnit((state.mouseX - 0.5) * 2.4);
      pitch = clampUnit((0.5 - state.mouseY) * 2.2);
      if (Math.abs(bank) < 0.06) bank = 0;
      if (Math.abs(pitch) < 0.06) pitch = 0;
    }
    let throttleDelta = 0;
    if (keys.has('shift') || keys.has('e')) throttleDelta += 0.55;
    if (keys.has('control') || keys.has('c') || keys.has('q')) throttleDelta -= 0.55;
    state.pitch = pitch;
    state.bank = bank;
    state.throttleDelta = throttleDelta;
    return state;
  }

  return { sample, state };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
