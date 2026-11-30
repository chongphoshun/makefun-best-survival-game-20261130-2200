// EMBERFALL — keyboard + mouse input. Tracks held keys; click = gather/attack.
export function createInput(canvas) {
  const input = { up: false, down: false, left: false, right: false, build: false, click: null };
  const keymap = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyF: 'build' };
  window.addEventListener('keydown', (e) => {
    const k = keymap[e.code];
    if (k) { input[k] = true; e.preventDefault(); }
    if (e.code === 'KeyE') input.eat = true;
    if (e.code.startsWith('Digit')) input.digit = e.code.slice(5);
    if (e.code === 'KeyR') input.restart = true;
  });
  window.addEventListener('keyup', (e) => {
    const k = keymap[e.code];
    if (k) input[k] = false;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.click = { x: e.clientX - r.left, y: e.clientY - r.top, button: e.button };
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.build = false;
  });
  return input;
}
