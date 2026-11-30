// EMBERFALL — tiny WebAudio synth. No audio files, no network. Silent until
// the player first interacts (browser autoplay policy), never throws.
export function createAudio() {
  let ctx = null;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    const ac = ensure(); if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  }
  return {
    unlock() { ensure(); },
    chop() { tone(180, 0.09, 'square', 0.12, 90); },
    mine() { tone(420, 0.08, 'square', 0.1, 240); },
    pick() { tone(660, 0.12, 'sine', 0.12, 880); },
    build() { tone(220, 0.15, 'triangle', 0.14, 330); },
    bite() { tone(140, 0.2, 'sawtooth', 0.16, 60); },
    howl() { tone(520, 0.7, 'sine', 0.07, 780); },
    eat() { tone(500, 0.1, 'sine', 0.1, 700); },
  };
}
