{
const MIN = 20, MAX = 300, KEY = 'metronome.v1';
const SUBS = { q: [1, '4分'], e: [2, '8分'], t: [3, '3連'], s: [4, '16分'], off: [2, '裏拍'] };
const SNDS = { click: 'クリック', beep: '電子音', wood: 'ウッド' };
const MARKS = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [168, 'Allegro'], [200, 'Presto'], [1e9, 'Prestissimo']];
const LV = ['無音', '弱', '強'];
// color themes: name and the color shown in the theme picker / browser bar
const THEMES = { red: ['レッド', '#e8441e'], stage: ['ステージ', '#0e0d10'], light: ['ライト', '#ffdad2'] };
const DEF = { mode: 'n', bpm: 120, rbpm: 0, sub: 'q', beats: 4, levels: [2, 1, 1, 1], rmin: 80, rmax: 140, hide: false, snd: 'click', vol: 0.8, theme: 'red' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => Number.isFinite(+v) ? +v : d;
const E = {};
['tabN', 'tabR', 'hide', 'hideL', 'minus', 'plus', 'minus10', 'plus10', 'bpm', 'meta', 'tempo', 'beats', 'slider', 'rmin', 'rmax', 'sub', 'bdown', 'bup', 'beatsN', 'snd', 'vol', 'theme', 'tap', 'shuf', 'play', 'playL', 'toast']
  .forEach(k => { E[k] = document.getElementById(k); });

// ---- settings (remembered on this device) ----
const S = { ...DEF, levels: [...DEF.levels] };
try {
  const d = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (d && typeof d === 'object') {
    for (const k of Object.keys(DEF)) if (k in d) S[k] = d[k];
    if (!('mode' in d) && d.rnd === true) S.mode = 'r';
    // older versions shared one BPM between the tabs: if the random tab was open, that value was the random one
    if (!('rbpm' in d) && S.mode === 'r') S.rbpm = S.bpm;
  }
} catch (e) {}
if (S.mode !== 'r') S.mode = 'n';
S.bpm = clamp(Math.round(num(S.bpm, 120)), MIN, MAX);
S.rbpm = num(S.rbpm, 0) >= MIN && num(S.rbpm, 0) <= MAX ? Math.round(S.rbpm) : 0;
if (!Object.hasOwn(SUBS, S.sub)) S.sub = 'q';
if (!Object.hasOwn(SNDS, S.snd)) S.snd = 'click';
S.beats = clamp(Math.round(num(S.beats, 4)), 1, 12);
S.levels = (Array.isArray(S.levels) ? S.levels : DEF.levels).map(l => [0, 1, 2].includes(l) ? l : 1);
while (S.levels.length < 12) S.levels.push(1);
S.rmin = clamp(Math.round(num(S.rmin, 80)), MIN, MAX);
S.rmax = clamp(Math.round(num(S.rmax, 140)), MIN, MAX);
if (S.rmin > S.rmax) [S.rmin, S.rmax] = [S.rmax, S.rmin];
S.hide = S.hide === true;
S.vol = clamp(num(S.vol, 0.8), 0, 1);
if (!Object.hasOwn(THEMES, S.theme)) S.theme = 'red';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

// ---- audio ----
let ctx = null, master = null, dead = false, playing = false, nextT = 0, bi = 0, si = 0, queue = [], timer = 0, worker = null, wl = null, hum = null, humT = 0;
// Called from a tap. A context that the browser suspended or broke while the app was in the background
// can stay silent even after resume(), so it is replaced by a new one.
function ensure() {
  if (ctx && (dead || ctx.state !== 'running')) {
    try { ctx.close().catch(() => {}); } catch (e) {}
    ctx = null; hum = null;
  }
  if (!ctx) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    dead = false;
    master = ctx.createGain();
    master.connect(ctx.destination);
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, 22050);
    s.connect(ctx.destination);
    s.start(0);
  }
  master.gain.value = S.vol * S.vol;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return true;
}
// Bluetooth earphones mute their output, or let the link sleep, while they receive pure silence, and take
// a moment to wake up when sound comes back. A click is over within a few milliseconds, so it ended before
// the earphones woke and came out very quiet or not at all. While playing, and for a while after stopping,
// a very quiet noise (about -83 dBFS; -69 dBFS was reported as unpleasant) is played so that the output never goes fully silent.
// It goes straight to the output, not through the volume slider, so a low volume setting does not weaken it.
const HUM_LV = 1.2e-4, HUM_KEEP = 15000, COLD = 0.3, WARM = 0.06;
// Returns true if the noise was already running (the earphones are awake), false if it just started.
function humOn() {
  clearTimeout(humT);
  if (hum) return true;
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * HUM_LV;
  hum = ctx.createBufferSource();
  hum.buffer = b; hum.loop = true;
  hum.connect(ctx.destination);
  hum.start();
  return false;
}
function humOff() {
  clearTimeout(humT);
  humT = setTimeout(() => {
    if (playing || !hum) return;
    try { hum.stop(); hum.disconnect(); } catch (e) {}
    hum = null;
  }, HUM_KEEP);
}
const FQ = { acc: 1760, beat: 1175, sub: 880 }, GN = { acc: 1, beat: 0.7, sub: 0.4 };
function blip(t, kind) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = FQ[kind];
  let v = GN[kind], d;
  if (S.snd === 'click') { o.type = 'square'; v *= 0.35; d = 0.025; o.frequency.setValueAtTime(f, t); }
  else if (S.snd === 'beep') { o.type = 'sine'; d = 0.07; o.frequency.setValueAtTime(f, t); }
  else { o.type = 'triangle'; d = 0.06; o.frequency.setValueAtTime(f * 0.6, t); o.frequency.exponentialRampToValueAtTime(f * 0.35, t + d); }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + d + 0.02);
}
function sched() {
  if (!playing) return;
  if (nextT < ctx.currentTime - 0.2) nextT = ctx.currentTime + 0.05;
  while (nextT < ctx.currentTime + 0.12) {
    const n = SUBS[S.sub][0];
    if (si >= n) { si = 0; bi++; }
    if (bi >= S.beats) bi = 0;
    const lv = S.levels[bi];
    let k = null;
    if (S.sub === 'off') { if (si === 1 && lv) k = lv === 2 ? 'acc' : 'beat'; }
    else if (si === 0) { if (lv) k = lv === 2 ? 'acc' : 'beat'; }
    else k = 'sub';
    if (k) blip(nextT, k);
    queue.push([nextT, bi, si]);
    nextT += 60 / cur() / n;
    si++;
  }
}
try {
  const src = 'let id=0;onmessage=e=>{clearInterval(id);if(e.data)id=setInterval(()=>postMessage(0),25)}';
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = sched;
  worker.onerror = () => { worker = null; };
} catch (e) { worker = null; }

function start() {
  if (!ensure()) return;
  playing = true; bi = 0; si = 0; queue = [];
  // From a cold start the first beat waits a little, so the earphones are awake when it plays.
  nextT = ctx.currentTime + (humOn() ? WARM : COLD);
  sched();
  timer = setInterval(sched, 25);
  if (worker) worker.postMessage(1);
  wake(true);
  render();
  loop();
}
function stop() {
  playing = false;
  cancelAnimationFrame(raf);
  clearInterval(timer);
  if (worker) worker.postMessage(0);
  queue = [];
  light(-1, -1);
  if (ctx) humOff();
  wake(false);
  render();
}
async function wake(on) {
  try {
    if (on) {
      if (!wl && navigator.wakeLock) {
        wl = await navigator.wakeLock.request('screen');
        wl.addEventListener('release', () => { wl = null; });
      }
    } else if (wl) { await wl.release(); wl = null; }
  } catch (e) { wl = null; }
}
// Back from the background (tab switch, app switch, page restored from cache): try to resume the audio.
// If its clock still does not move, the watchdog in draw() stops playback so the screen never shows a silent "playing" state.
function revive() {
  if (!playing) return;
  wC = -1; tried = false;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  wake(true);
  loop();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revive(); });
window.addEventListener('pageshow', e => { if (e.persisted) revive(); });
document.addEventListener('resume', revive);
let toastT = 0;
function toast(msg) {
  E.toast.textContent = msg;
  E.toast.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => E.toast.classList.remove('show'), 4000);
}
function stall() {
  dead = true;
  stop();
  toast('音が止まったため停止しました。スタートで再開できます');
}

// ---- beat lights ----
let lb = -1, ls = -1;
function light(b, s) {
  const bs = E.beats.children;
  if (lb !== b) { bs[lb]?.classList.remove('on'); bs[b]?.classList.add('on'); }
  bs[lb]?.querySelectorAll('b')[ls]?.classList.remove('on');
  bs[b]?.querySelectorAll('b')[s]?.classList.add('on');
  lb = b; ls = s;
}
let raf = 0, wC = -1, wT = 0, tried = false;
function loop() { cancelAnimationFrame(raf); wC = -1; tried = false; raf = requestAnimationFrame(draw); }
function draw() {
  if (!playing) return;
  const t = performance.now();
  if (ctx.currentTime !== wC) { wC = ctx.currentTime; wT = t; tried = false; }
  else if (t - wT > 3000) { stall(); return; }
  else if (t - wT > 600 && !tried) { tried = true; ctx.resume().catch(() => {}); }
  const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  let cur = null;
  while (queue.length && queue[0][0] <= now) cur = queue.shift();
  if (cur) light(cur[1], cur[2]);
  raf = requestAnimationFrame(draw);
}

// ---- tempo ----
// Each tab keeps its own BPM: S.bpm for the normal tab, S.rbpm for the random tab,
// so a random value never replaces the tempo set in the normal tab.
const bk = () => S.mode === 'r' ? 'rbpm' : 'bpm';
const cur = () => S[bk()];
const mark = b => MARKS.find(m => b < m[0])[1];
const can = dir => dir > 0 ? cur() < MAX : cur() > MIN;
function setBpm(v) { S[bk()] = clamp(Math.round(v), MIN, MAX); save(); render(); }
// dir is +1/-1 (round buttons, arrow keys) or +10/-10 (small buttons, Shift+arrow keys); the result is clamped to 20-300
function step(dir, btn) {
  if (!can(dir)) return false;
  setBpm(cur() + dir);
  if (btn) hit(btn);
  const n = Math.abs(dir) > 1 ? Math.abs(dir) : '';
  flash(`BPMを${n}${dir > 0 ? '上げました' : '下げました'}`);
  return true;
}
// any value in the range except the current one: at the top it can only go down, at the bottom only up
function pick() {
  const b = cur();
  const inR = b >= S.rmin && b <= S.rmax;
  const n = S.rmax - S.rmin + 1 - (inR ? 1 : 0);
  if (n <= 0) return b;
  let v = S.rmin + Math.floor(Math.random() * n);
  if (inR && v >= b) v++;
  return v;
}
// random tab only: bring its BPM into the range (first visit, or after the range changed)
function fitRandom() { if (S.rbpm < S.rmin || S.rbpm > S.rmax) S.rbpm = pick(); }
// Feedback for a press. While the BPM is hidden the number does not change on screen,
// so a short message under it confirms that the press changed the tempo.
let flashT = 0;
function flash(msg) {
  if (!S.hide) return;
  E.meta.textContent = msg;
  clearTimeout(flashT);
  flashT = setTimeout(render, 900);
}
function hit(btn) {
  btn.classList.add('hit');
  setTimeout(() => btn.classList.remove('hit'), 120);
}
function shuffle() {
  setBpm(pick());
  hit(E.shuf);
  flash('BPMを変更しました');
}
// Switching tabs stops the metronome: the two tabs are separate ways to practice.
function setMode(m) {
  if (m === S.mode) return;
  if (playing) stop();
  S.mode = m;
  if (m === 'r') fitRandom();
  save(); render();
}

// ---- render ----
function renderBeats() {
  const n = SUBS[S.sub][0];
  E.beats.innerHTML = S.levels.slice(0, S.beats).map((l, i) =>
    `<button type="button" class="beat" data-i="${i}" data-l="${l}" aria-label="${i + 1}拍目 ${LV[l]}"><i></i><span>${'<b></b>'.repeat(n)}</span></button>`).join('');
  lb = -1; ls = -1;
}
function render() {
  const r = S.mode === 'r';
  document.body.classList.toggle('hid', S.hide);
  document.body.classList.toggle('mr', r);
  E.tabN.setAttribute('aria-selected', !r);
  E.tabR.setAttribute('aria-selected', r);
  E.bpm.textContent = S.hide ? '???' : cur();
  E.meta.textContent = S.hide ? 'BPMを隠しています' : mark(cur());
  E.slider.value = S.bpm;
  E.hideL.textContent = S.hide ? '表示' : '隠す';
  E.hide.setAttribute('aria-pressed', S.hide);
  E.minus.disabled = E.minus10.disabled = !can(-1);
  E.plus.disabled = E.plus10.disabled = !can(1);
  if (document.activeElement !== E.rmin) E.rmin.value = S.rmin;
  if (document.activeElement !== E.rmax) E.rmax.value = S.rmax;
  E.beatsN.textContent = S.beats + '拍';
  E.bdown.disabled = S.beats <= 1;
  E.bup.disabled = S.beats >= 12;
  E.vol.value = S.vol;
  for (const b of E.sub.children) b.setAttribute('aria-pressed', b.dataset.k === S.sub);
  for (const b of E.snd.children) b.setAttribute('aria-pressed', b.dataset.k === S.snd);
  for (const b of E.theme.children) b.setAttribute('aria-pressed', b.dataset.k === S.theme);
  document.documentElement.dataset.palette = S.theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES[S.theme][1]);
  E.beats.classList.toggle('offb', S.sub === 'off');
  E.playL.textContent = playing ? 'ストップ' : 'スタート';
  E.play.classList.toggle('on', playing);
}
// segmented buttons (刻み, 音色, テーマ); the selected one has aria-pressed="true"
const SEG = 'flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-surface px-0.5 py-1.5 text-[15px] font-bold transition-colors aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent';
E.sub.innerHTML = Object.entries(SUBS).map(([k, [n, t]]) => {
  const dots = k === 'off' ? '<i></i><i class="k"></i>' : '<i class="k"></i>' + '<i></i>'.repeat(n - 1);
  return `<button type="button" class="${SEG}" data-k="${k}" aria-pressed="false"><span class="dots">${dots}</span>${t}</button>`;
}).join('');
E.snd.innerHTML = Object.entries(SNDS).map(([k, t]) => `<button type="button" class="${SEG}" data-k="${k}" aria-pressed="false">${t}</button>`).join('');
E.theme.innerHTML = Object.entries(THEMES).map(([k, [t, c]]) =>
  `<button type="button" class="${SEG}" data-k="${k}" aria-pressed="false"><span class="swatch" style="background:${c}"></span>${t}</button>`).join('');

// ---- events ----
// press once to step; hold to repeat after 420 ms, every `every` ms
function holdable(btn, dir, every) {
  let t1 = 0, t2 = 0;
  const end = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    end();
    if (!step(dir, btn)) return;
    t1 = setTimeout(() => { t2 = setInterval(() => { if (!step(dir, btn)) end(); }, every); }, 420);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => btn.addEventListener(n, end));
  window.addEventListener('pointerup', end);
  btn.addEventListener('click', e => { if (e.detail === 0) step(dir, btn); });
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
holdable(E.minus, -1, 70);
holdable(E.plus, 1, 70);
holdable(E.minus10, -10, 250);
holdable(E.plus10, 10, 250);

let taps = [];
function tap() {
  const t = performance.now();
  if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
  taps.push(t);
  if (taps.length > 6) taps.shift();
  hit(E.tap);
  if (taps.length > 1) { setBpm(60000 * (taps.length - 1) / (t - taps[0])); flash('テンポを設定しました'); }
}
E.tap.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); tap(); } });
E.tap.addEventListener('click', e => { if (e.detail === 0) tap(); });
E.shuf.addEventListener('click', shuffle);

E.tabN.addEventListener('click', () => setMode('n'));
E.tabR.addEventListener('click', () => setMode('r'));
E.play.addEventListener('click', () => playing ? stop() : start());
E.hide.addEventListener('click', () => { S.hide = !S.hide; clearTimeout(flashT); save(); render(); });
E.slider.addEventListener('input', () => setBpm(+E.slider.value));
E.sub.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.sub = b.dataset.k; save(); renderBeats(); render();
});
E.theme.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.theme = b.dataset.k; save(); render();
});
E.snd.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.snd = b.dataset.k; save(); render();
  if (!playing && ensure()) blip(ctx.currentTime + 0.03, 'acc');
});
E.beats.addEventListener('click', e => {
  const b = e.target.closest('.beat'); if (!b) return;
  const i = +b.dataset.i;
  S.levels[i] = (S.levels[i] + 2) % 3;
  b.dataset.l = S.levels[i];
  b.setAttribute('aria-label', `${i + 1}拍目 ${LV[S.levels[i]]}`);
  save();
});
E.bdown.addEventListener('click', () => { S.beats = clamp(S.beats - 1, 1, 12); save(); renderBeats(); render(); });
E.bup.addEventListener('click', () => { S.beats = clamp(S.beats + 1, 1, 12); save(); renderBeats(); render(); });
function setRange(minEdited) {
  let a = E.rmin.value === '' ? S.rmin : clamp(Math.round(num(E.rmin.value, S.rmin)), MIN, MAX);
  let b = E.rmax.value === '' ? S.rmax : clamp(Math.round(num(E.rmax.value, S.rmax)), MIN, MAX);
  if (a > b) { if (minEdited) b = a; else a = b; }
  S.rmin = a; S.rmax = b;
  E.rmin.value = a; E.rmax.value = b;
  if (S.mode === 'r') fitRandom();
  save(); render();
}
E.rmin.addEventListener('change', () => setRange(true));
E.rmax.addEventListener('change', () => setRange(false));
E.vol.addEventListener('input', () => { S.vol = +E.vol.value; if (master) master.gain.value = S.vol * S.vol; save(); });
document.addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,button,textarea,select')) return;
  const r = S.mode === 'r';
  if (e.code === 'Space') { e.preventDefault(); playing ? stop() : start(); }
  else if (r && (e.key === 'r' || e.key === 'R' || e.key === 'Enter')) shuffle();
  else if (!r && (e.key === 'ArrowUp' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.shiftKey ? 10 : 1, e.shiftKey ? E.plus10 : E.plus); }
  else if (!r && (e.key === 'ArrowDown' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.shiftKey ? -10 : -1, e.shiftKey ? E.minus10 : E.minus); }
  else if (!r && (e.key === 't' || e.key === 'T')) tap();
});

if (S.mode === 'r') { fitRandom(); save(); }
renderBeats();
render();
}
