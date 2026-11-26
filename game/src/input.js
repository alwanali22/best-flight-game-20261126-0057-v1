// Keyboard and mouse input, one job: turn raw device events into a clean
// per-frame control state the flight model can read.

export function createInput() {
  const keys = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, down: false };

  function codeOf(e) {
    return e.code || e.key || '';
  }

  window.addEventListener('keydown', (e) => {
    const c = codeOf(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(c);
    keys.add(c);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(codeOf(e));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  window.addEventListener('mousedown', () => { mouse.down = true; });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  return {
    // Pitch: +1 pulls the nose up, -1 pushes it down.
    pitch() {
      let p = 0;
      if (held('ArrowUp', 'KeyW')) p += 1;
      if (held('ArrowDown', 'KeyS')) p -= 1;
      return p;
    },
    // Roll: +1 banks right, -1 banks left.
    roll() {
      let r = 0;
      if (held('ArrowRight', 'KeyD')) r += 1;
      if (held('ArrowLeft', 'KeyA')) r -= 1;
      return r;
    },
    // Throttle: +1 more power, -1 less power.
    throttle() {
      let t = 0;
      if (held('ShiftLeft', 'ShiftRight', 'KeyE')) t += 1;
      if (held('ControlLeft', 'ControlRight', 'KeyQ')) t -= 1;
      return t;
    },
    // One-shot keys: true only on the frame the key went down.
    wasPressed(...codes) {
      return codes.some((c) => pressed.has(c));
    },
    endFrame() {
      pressed.clear();
    },
    mouse,
  };
}
