// Booth state machine: setup -> attract -> countdown -> play -> result -> attract ...
import { CONFIG } from './config.js';
import { createRound, step, summary, autopilot } from './sim.js';
import { Renderer } from './render.js';
import { CameraInput, KeyTouchInput, HybridInput } from './input.js';
import { Sfx } from './audio.js';
import { loadBoard, addResult, clearBoard, callSign } from './leaderboard.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new Renderer(canvas);
const sfx = new Sfx();
const isPhone = matchMedia('(pointer: coarse)').matches;
const ui = { setup: $('setup'), attract: $('attract'), countdown: $('countdown'), result: $('result'), warn: $('warn') };

let input = null;          // CameraInput or KeyTouchInput
let mode = 'keys';
let state = 'setup';
let stateTime = 0;
let round = createRound(1234);
let demoAcc = 0;
let lastResult = null;
let lostFor = 0;
let lastBeep = 0;

function show(name) { for (const [k, el] of Object.entries(ui)) if (k !== 'warn') el.hidden = k !== name; }

function setState(next) {
  state = next; stateTime = 0;
  if (next === 'attract') { round = createRound(Math.floor(Math.random() * 1e6)); renderAttract(); show('attract'); }
  if (next === 'countdown') { $('countHint').textContent = mode === 'camera' ? 'Stay where you are. Flap to climb, lean to steer.' : 'Tap fast to climb, drag left or right to steer.'; show('countdown'); input.calibrate(); lastBeep = 0; }
  if (next === 'play') { round = createRound(Math.floor(Math.random() * 1e6)); input.resetRound(); lostFor = 0; show(null); renderer.camAlt = 0; }
  if (next === 'result') { sfx.end(); renderResult(); show('result'); }
}

function startHint() {
  if (mode === 'camera') {
    return isPhone
      ? '<b>Raise both wings</b> above your head, or <b>touch and hold</b> the screen, to fly'
      : 'Stand on the mark and <b>raise both wings</b> above your head to fly';
  }
  return isPhone
    ? '<b>Touch and hold</b> anywhere for a second to fly'
    : 'Hold <b>Space</b> or <b>touch and hold</b> the screen for a second to fly';
}

function renderBoard(el, highlightAt) {
  const rows = loadBoard();
  el.innerHTML = rows.length
    ? rows.map((r, i) => `<li class="${r.at === highlightAt ? 'me' : ''}"><span>${i + 1}. ${r.name}</span><span>${r.score.toLocaleString()}${r.layer >= CONFIG.layers ? ' ☁9' : ''}</span></li>`).join('')
    : '<li><span>No flights yet today. Be the first!</span></li>';
}

function renderAttract() {
  $('attractHint').innerHTML = startHint();
  $('howto').innerHTML = mode === 'camera'
    ? '<li><b>Flap</b> your arms to climb</li><li><b>Step or lean</b> left and right to steer</li><li>Fly <b>through gold rings</b> for combos</li><li>Dodge the <b>storm clouds</b></li>'
      + (isPhone ? '<li>Prop the phone up about 2 m away so <b>both arms are in the corner picture</b></li>' : '')
    : (isPhone
      ? '<li><b>Tap fast</b> to flap and climb</li><li><b>Drag</b> left or right to steer</li>'
      : '<li><b>Space / tap</b> to flap and climb</li><li><b>Arrows / drag</b> to steer</li>')
      + '<li>Fly <b>through gold rings</b> for combos</li><li>Dodge the <b>storm clouds</b></li>';
  renderBoard($('attractBoard'));
}

function renderResult() {
  const s = summary(round);
  const name = callSign();
  const rank = addResult({ name, score: s.score, layer: s.layer });
  const top = loadBoard();
  lastResult = { ...s, name, rank, at: top[rank - 1]?.at };
  $('resTitle').textContent = s.reachedCloudNine ? 'You reached Cloud Nine!' : (s.layer > 0 ? `You reached cloud layer ${s.layer} of ${CONFIG.layers}` : 'Nice take-off! Flap faster to reach the first cloud');
  $('resName').textContent = name;
  $('resScore').textContent = s.score.toLocaleString();
  $('resStats').innerHTML = `
    <div><b>${s.altitude.toLocaleString()} m</b><span>altitude</span></div>
    <div><b>${s.ringsHit}</b><span>rings</span></div>
    <div><b>x${s.bestCombo}</b><span>best combo</span></div>
    <div><b>${s.flaps}</b><span>flaps</span></div>`;
  $('resRank').textContent = rank ? `#${rank} on today's board` : 'Not in today\'s top 10 yet. Try again!';
  renderBoard($('resultBoard'), lastResult.at);
  $('againHint').innerHTML = startHint().replace('to fly', 'to fly again');
  $('cardBtn').hidden = mode === 'camera';
}

// Score card image people can save on a phone (no personal data, just the call sign and score).
function scoreCard() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 1080); grad.addColorStop(0, '#0b1a5c'); grad.addColorStop(1, '#3aa0ff');
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1080);
  g.fillStyle = '#fff'; g.textAlign = 'center';
  g.font = '900 72px system-ui, sans-serif'; g.fillText('CLOUD NINE FLIGHT', 540, 170);
  g.font = '600 48px system-ui, sans-serif'; g.fillText(lastResult.name, 540, 330);
  g.font = '900 200px system-ui, sans-serif'; g.fillText(lastResult.score.toLocaleString(), 540, 560);
  g.font = '700 54px system-ui, sans-serif';
  g.fillText(lastResult.reachedCloudNine ? 'Reached Cloud Nine ☁' : `Cloud layer ${lastResult.layer} of 9`, 540, 690);
  g.fillText(`${lastResult.altitude.toLocaleString()} m · ${lastResult.ringsHit} rings · x${lastResult.bestCombo} combo`, 540, 780);
  g.font = '500 36px system-ui, sans-serif'; g.fillText('Sky’s the limit. Flap to fly.', 540, 960);
  const a = document.createElement('a'); a.download = 'cloud-nine-flight-score.png'; a.href = c.toDataURL('image/png'); a.click();
}

const CAMERA_PROBLEMS = {
  'no-camera-api': 'This browser can\'t use the camera here. Open the game in Chrome to play with your body.',
  'camera-denied': 'Camera permission was turned down. Allow the camera for this site in Chrome to play with your body.',
  'camera-timeout': 'The camera didn\'t start. Open the game in Chrome to play with your body.',
  'camera-failed': 'The camera couldn\'t start. Open the game in Chrome to play with your body.',
  'tracking-timeout': 'Body tracking took too long to load on this device.',
};
let touchInput = null;
let starting = false;

async function begin(chosen) {
  if (starting) return;
  starting = true;
  sfx.unlock();
  touchInput = touchInput || new KeyTouchInput(window);
  mode = chosen;
  const status = $('setupStatus');
  status.textContent = chosen === 'camera' ? 'Starting the camera…' : '';
  if (chosen === 'camera') {
    $('btnCamera').disabled = true; $('btnKeys').disabled = true;
    try {
      const cam = new CameraInput($('video'));
      await cam.start((msg) => { status.textContent = msg; });
      input = new HybridInput(cam, touchInput);
    } catch (err) {
      console.error(err);
      const why = CAMERA_PROBLEMS[err && err.code] || CAMERA_PROBLEMS['camera-failed'];
      // Stay on the start screen so the player can read why, then play with touch instead.
      status.textContent = `${why} You can play with touch right now.`;
      $('btnCamera').disabled = false; $('btnKeys').disabled = false;
      $('btnKeys').classList.add('primary'); $('btnCamera').classList.remove('primary');
      starting = false;
      return;
    }
  } else {
    input = touchInput;
  }
  document.body.classList.toggle('camera-mode', mode === 'camera');
  setState('attract');
}

// On a phone, touch play comes first: body tracking needs the phone propped up a few steps away.
if (isPhone) {
  $('btnKeys').textContent = 'Play with touch';
  $('btnKeys').classList.add('primary'); $('btnCamera').classList.remove('primary');
  $('btnCamera').textContent = 'Camera mode · prop the phone up and flap your arms';
  $('btnKeys').parentElement.prepend($('btnKeys'));
}

$('btnCamera').addEventListener('click', () => begin('camera'));
$('btnKeys').addEventListener('click', () => begin('keys'));
$('cardBtn').addEventListener('click', (e) => { e.stopPropagation(); scoreCard(); });

// Staff shortcuts
window.addEventListener('keydown', (e) => {
  if (state === 'setup') return;
  if (e.code === 'KeyR') setState('attract');
  if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  if (e.code === 'KeyM') sfx.muted = !sfx.muted;
  if (e.code === 'KeyL' && e.shiftKey && confirm('Clear today\'s leaderboard?')) { clearBoard(); if (state === 'attract') renderAttract(); }
});

const params = new URLSearchParams(location.search);
if (params.get('input') === 'keys') begin('keys');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  stateTime += dt;
  const ctl = input ? input.poll(now) : { present: false, lean: 0, flaps: [], wingsUpMs: 0, landmarks: null };

  if (state === 'setup' || state === 'attract' || state === 'countdown') {
    // demo flight in the background
    const a = autopilot(round, 2.3); demoAcc += a.flapsPerSecond * dt; const flaps = [];
    while (demoAcc >= 1) { demoAcc -= 1; flaps.push({ power: 1 }); }
    step(round, dt, { lean: a.lean, flaps });
    if (round.over) round = createRound(Math.floor(Math.random() * 1e6));
    round.events.length = 0;
    renderer.draw(round, dt, { lean: a.lean });
    if (state === 'attract') {
      const held = Math.min(1, ctl.wingsUpMs / 1000);
      $('startMeter').style.width = `${held * 100}%`;
      if (held >= 1) setState('countdown');
    }
    if (state === 'countdown') {
      const n = 3 - Math.floor(stateTime);
      $('countNum').textContent = n > 0 ? n : 'FLY!';
      const tick = Math.floor(stateTime) + 1;
      if (tick !== lastBeep && tick <= 4) { lastBeep = tick; sfx.beep(tick === 4); }
      if (stateTime >= 3.4) setState('play');
    }
  } else if (state === 'play') {
    step(round, dt, { lean: ctl.lean, flaps: ctl.flaps });
    renderer.consume(round, sfx);
    renderer.draw(round, dt, { hud: true, lean: ctl.lean });
    // if the player walks away, end the round so the next person can play
    lostFor = ctl.present ? 0 : lostFor + dt;
    ui.warn.hidden = !(mode === 'camera' && lostFor > 0.6);
    if (lostFor > CONFIG.lostPlayerSeconds) round.over = true;
    if (round.over) { ui.warn.hidden = true; setState('result'); }
  } else if (state === 'result') {
    renderer.draw(round, dt, {});
    const canRestart = stateTime > 3;
    const held = canRestart ? Math.min(1, ctl.wingsUpMs / 1200) : 0;
    $('againMeter').style.width = `${held * 100}%`;
    if (held >= 1) setState('countdown');
    else if (stateTime > CONFIG.idleResetSeconds) setState('attract');
  }
  if (mode === 'camera' && input && state !== 'setup') renderer.skeleton(ctl.landmarks, ctl.bodyPresent, $('video'));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
