// EMBERFALL — screenshot capture. Serves the game, opens each ?shot= scene
// in headless Chrome over CDP, waits for the page to stage its deterministic
// frame (document.title becomes SHOT-READY), then captures 1280x480 JPEG.
//   node shot.mjs            (all four scenes)
//   node shot.mjs night-wolves  (one scene)
// Writes screenshots/1-dusk-cover.jpg … 4-dawn-victory.jpg (first by name is cover).
import { spawn } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = process.env.CHROME ?? '/home/hatch/workspace/x-session/chrome-extracted/opt/google/chrome/chrome';
const SHOTS = [
  { name: 'dusk', file: '1-dusk-cover.jpg' },
  { name: 'night-wolves', file: '2-night-wolves.jpg' },
  { name: 'build-craft', file: '3-build-craft.jpg' },
  { name: 'dawn-victory', file: '4-dawn-victory.jpg' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function capture(port, url, outFile) {
  const target = await json(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  // Headless --window-size counts the window, not the viewport. Force the
  // layout viewport to exactly the shot size before navigating.
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 100 && !ready; i += 1) {
    const r = await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
    ready = r?.result?.value === 'SHOT-READY';
    if (!ready) await sleep(100);
  }
  if (!ready) throw new Error(`scene never became ready: ${url}`);
  await sleep(150); // let the final frame paint
  const shot = await send('Page.captureScreenshot', {
    format: 'jpeg', quality: 85,
    clip: { x: 0, y: 0, width: 1280, height: 480, scale: 1 },
  });
  writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
  ws.close();
  await json(`http://127.0.0.1:${port}/json/close/${target.id}`, { method: 'GET' }).catch(() => {});
}

async function main() {
  const wanted = process.argv[2];
  const shots = wanted ? SHOTS.filter((s) => s.name === wanted) : SHOTS;
  if (shots.length === 0) {
    console.error(`unknown scene: ${wanted} (dusk|night-wolves|build-craft|dawn-victory)`);
    process.exitCode = 1;
    return;
  }
  const server = spawn(process.execPath, [join(here, 'serve.ts')], { stdio: 'ignore' });
  const port = 9333;
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, '--window-size=1280,480',
    '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i += 1) {
      try { await json(`http://127.0.0.1:${port}/json/version`); break; }
      catch { await sleep(250); if (i === 59) throw new Error('Chrome CDP never came up'); }
    }
    await sleep(1200); // server warm-up
    for (const s of shots) {
      const outFile = join(here, 'screenshots', s.file);
      await capture(port, `http://localhost:8080/game/index.html?shot=${s.name}&seed=1`, outFile);
      const { size } = statSync(outFile);
      console.log(`${s.file}: ${size} bytes ${size <= 262144 ? 'OK' : 'OVER 256KiB!'}`);
    }
  } finally {
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
