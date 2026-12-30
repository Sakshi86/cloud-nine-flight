// Draft Duel app: start → draft → battle → coach card → back to start for the next player.
import { HEROES, BY_ID, ROLES, HERO_IDS } from './heroes.js';
import { Draft, ORDER } from './draft.js';
import { aiMove, cardHint, LEVELS } from './ai.js';
import { winChance, simulate } from './evaluate.js';
import { Battle, DT } from './battle.js';
import { ArenaView } from './render.js';
import { turningPoint, mvp, bestSwap, points } from './coach.js';
import { loadBoard, addResult, callSign } from './leaderboard.js';

const $ = id => document.getElementById(id);
const screens = ['start', 'draft', 'battle', 'result'];
const TURN_SECONDS = 20, RESULT_IDLE = 30, AI_DELAY = 1100;
let level = 'pro', draft = null, selected = null, turnTimer = null, deadline = 0, aiBusy = false;
let view = null, battle = null, raf = 0, speed = 1, predicted = 0.5, idleTimer = null, matchId = 0;

function show(name) { for (const s of screens) $(s).hidden = s !== name; window.scrollTo(0, 0); }
const icon = role => `<svg aria-hidden="true"><use href="#r-${role}"/></svg>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- start ----------
function renderBoard(highlightAt) {
  const rows = loadBoard();
  $('board').innerHTML = rows.length
    ? rows.map(r => `<li class="${r.at === highlightAt ? 'me' : ''}"><span>${r.name} · ${LEVELS[r.level]?.label || ''}${r.won ? ' · won' : ''}</span><b>${r.score}</b></li>`).join('')
    : '<li><span>No games yet today. Be the first.</span></li>';
}
function goStart() {
  clearTimers(); matchId++;
  show('start'); renderBoard();
}
document.querySelectorAll('.level').forEach(b => b.addEventListener('click', () => { level = b.dataset.level; startDraft(); }));

// ---------- draft ----------
function startDraft() {
  matchId++;
  draft = new Draft(); selected = null;
  $('aiName').textContent = `AI · ${LEVELS[level].label}`;
  $('bubble').textContent = 'I ban first, then I pick first. You get the last pick.';
  buildGrid(); show('draft'); nextTurn();
}
function buildGrid() {
  $('grid').innerHTML = HEROES.map(h => `
    <button class="card" data-id="${h.id}" aria-label="${h.name}, ${ROLES[h.role].label}. ${h.text}">
      <span class="icon" style="background:${ROLES[h.role].color}22;color:${ROLES[h.role].color}">${icon(h.role)}</span>
      <span class="nm">${h.name}</span><span class="rl">${ROLES[h.role].label}</span><span class="hint" hidden></span>
    </button>`).join('');
  $('grid').querySelectorAll('.card').forEach(c => c.addEventListener('click', () => select(c.dataset.id)));
}
function select(id) {
  if (!draft || draft.done || draft.current.side !== 'P' || draft.taken(id)) return;
  selected = id;
  const h = BY_ID[id];
  $('grid').querySelectorAll('.card').forEach(c => c.classList.toggle('sel', c.dataset.id === id));
  $('preview').innerHTML = `<b>${h.name}</b> · ${ROLES[h.role].label}. ${h.text}`;
  $('lock').disabled = false;
  $('lock').textContent = draft.current.type === 'ban' ? `Ban ${h.name}` : `Pick ${h.name}`;
}
$('lock').addEventListener('click', () => { if (selected) playerMove(selected, false); });

function renderDraft() {
  const slot = (id, side) => {
    if (!id) return `<div class="slot"></div>`;
    const h = BY_ID[id];
    return `<div class="slot filled" style="border-color:${side === 'P' ? 'var(--you)' : 'var(--ai)'};color:${ROLES[h.role].color}" title="${h.name}">${icon(h.role)}<span style="color:#fff">${h.name}</span></div>`;
  };
  $('slotsP').innerHTML = [0, 1, 2].map(i => slot(draft.P[i], 'P')).join('');
  $('slotsA').innerHTML = [0, 1, 2].map(i => slot(draft.A[i], 'A')).join('');
  $('bans').textContent = draft.bans.length ? `Banned: ${draft.bans.map(b => BY_ID[b].name).join(', ')}` : '';
  const p = winChance(draft.P, draft.A);
  $('oddsP').style.width = `${Math.round(p * 100)}%`;
  $('oddsText').textContent = draft.P.length + draft.A.length === 0 ? 'Win chance: even' : `Win chance · You ${Math.round(p * 100)}% · AI ${100 - Math.round(p * 100)}%`;
  const yourTurn = !draft.done && draft.current.side === 'P';
  // Green tags go only on the three picks the model rates best right now, so they mean something.
  const top = new Set();
  if (yourTurn && draft.current.type === 'pick') {
    draft.available().map(id => [id, winChance([...draft.P, id], draft.A)])
      .sort((x, y) => y[1] - x[1]).slice(0, 3).forEach(([id]) => top.add(id));
  }
  $('grid').querySelectorAll('.card').forEach(c => {
    const id = c.dataset.id, gone = draft.taken(id);
    c.classList.toggle('gone', gone);
    c.dataset.why = draft.bans.includes(id) ? 'Banned' : draft.P.includes(id) ? 'Yours' : draft.A.includes(id) ? 'AI' : '';
    c.disabled = gone || !yourTurn;
    const hintEl = c.querySelector('.hint');
    let hint = !gone && yourTurn && draft.current.type === 'pick' ? cardHint(id, draft) : null;
    if (hint && hint.tone === 'good' && !top.has(id)) hint = null;
    if (!hint && top.has(id)) hint = { tone: 'good', text: 'Strong pick' };
    hintEl.hidden = !hint;
    if (hint) { hintEl.textContent = hint.text; hintEl.className = `hint ${hint.tone}`; }
  });
  if (!draft.done) {
    const { side, type } = draft.current;
    $('turnText').textContent = side === 'P' ? (type === 'ban' ? 'Your ban' : 'Your pick') : (type === 'ban' ? 'AI bans' : 'AI picks');
  }
}
function nextTurn() {
  clearInterval(turnTimer); selected = null; $('lock').disabled = true; $('lock').textContent = 'Lock in';
  $('grid').querySelectorAll('.card').forEach(c => c.classList.remove('sel'));
  if (draft.done) { renderDraft(); return startBattle(); }
  renderDraft();
  if (draft.current.side === 'A') return aiTurn();
  $('preview').textContent = draft.current.type === 'ban' ? 'Ban one fighter so neither side can use it.' : 'Tap a fighter. Green tags mark the 3 strongest picks right now.';
  deadline = Date.now() + TURN_SECONDS * 1000;
  const tick = () => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    $('timer').textContent = left; $('timer').classList.toggle('low', left <= 5);
    if (left <= 0) { clearInterval(turnTimer); playerMove(selected || autoChoice(), true); }
  };
  tick(); turnTimer = setInterval(tick, 250);
}
// what the player gets if the clock runs out: the fighter the model rates best for them right now
function autoChoice() {
  const t = draft.current.type, av = draft.available();
  return av.reduce((b, id) => {
    const v = t === 'ban' ? -winChance(draft.P, [...draft.A, id]) : winChance([...draft.P, id], draft.A);
    const vb = t === 'ban' ? -winChance(draft.P, [...draft.A, b]) : winChance([...draft.P, b], draft.A);
    return v > vb ? id : b;
  });
}
function playerMove(id, timedOut) {
  if (!draft || draft.done || draft.current.side !== 'P') return;
  const type = draft.current.type;
  draft.apply(id);
  if (timedOut) $('bubble').textContent = `Time ran out, so I ${type === 'ban' ? 'banned' : 'picked'} ${BY_ID[id].name} for you.`;
  nextTurn();
}
async function aiTurn() {
  const my = matchId; aiBusy = true;
  $('timer').textContent = '…'; $('timer').classList.remove('low');
  $('bubble').classList.add('thinking'); $('bubble').textContent = 'Thinking…';
  $('preview').textContent = 'The AI is choosing.';
  await sleep(60); // let the screen paint before the search runs
  const t0 = performance.now();
  const move = aiMove(draft, level);
  await sleep(Math.max(0, AI_DELAY - (performance.now() - t0)));
  if (my !== matchId) return;
  aiBusy = false;
  draft.apply(move.id, move.why);
  $('bubble').classList.remove('thinking'); $('bubble').textContent = move.why;
  nextTurn();
}

// ---------- battle ----------
async function startBattle() {
  const my = matchId;
  show('battle');
  $('predict').textContent = 'The AI is predicting the fight…';
  $('ticker').textContent = '';
  await sleep(40);
  predicted = simulate(draft.P, draft.A, 60);
  if (my !== matchId) return;
  $('predict').textContent = `AI prediction: you win ${Math.round(predicted * 100)}% of the time`;
  battle = new Battle(draft.P, draft.A, (Date.now() % 100000) + 1);
  if (!view) { view = new ArenaView($('arena')); addEventListener('resize', () => view.resize()); }
  view.resize(); view.attach(battle);
  speed = 1; $('speed').textContent = 'Speed 1x';
  let acc = 0, last = performance.now();
  const frame = now => {
    if (my !== matchId) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    acc += dt * speed;
    while (acc >= DT && !battle.over) {
      view.beforeStep(); const ev = battle.step(); view.afterStep(ev); tickerFrom(ev); acc -= DT;
    }
    view.draw(battle.over ? 1 : acc / DT, dt);
    if (battle.over) { setTimeout(() => my === matchId && showResult(), 900); return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
function tickerFrom(events) {
  for (const e of events) {
    if (e.type !== 'kill') continue;
    const k = battle.units[e.src], v = battle.units[e.dst];
    $('ticker').textContent = `${e.t.toFixed(1)}s · ${k.team === 0 ? 'Your' : 'AI'} ${k.name} knocked out ${v.team === 0 ? 'your' : 'the AI\'s'} ${v.name}`;
  }
}
$('speed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('speed').textContent = `Speed ${speed}x`; });
$('skip').addEventListener('click', () => { if (!battle) return; while (!battle.over) { view.beforeStep(); view.afterStep(battle.step()); } });

// ---------- result ----------
async function showResult() {
  const my = matchId;
  cancelAnimationFrame(raf);
  const won = battle.winner === 0;
  const hpLeft = battle.hpShare(0);
  const pts = points({ won, predicted, mult: LEVELS[level].mult, hpLeft });
  $('verdict').textContent = won ? 'You win' : 'AI wins';
  $('verdict').className = `verdict ${won ? 'win' : 'loss'}`;
  $('points').textContent = `${pts} points${won && predicted < 0.5 ? ' · upset bonus' : ''}`;
  const name = callSign();
  const rank = addResult({ name, score: pts, level, won });
  const board = loadBoard();
  $('rank').textContent = rank ? `${name} is #${rank} today` : `${name} · not in today's top 10`;
  const tp = turningPoint(battle), best = mvp(battle);
  $('cTurn').textContent = tp.text;
  $('cMvp').textContent = `${best.team === 0 ? 'Your' : 'My'} ${best.name}: ${best.text}.`;
  $('cPred').textContent = won
    ? (predicted < 0.5 ? `I gave you ${Math.round(predicted * 100)}% before the fight, and you beat it.` : `Your draft was favoured at ${Math.round(predicted * 100)}%, and it delivered.`)
    : (predicted >= 0.5 ? `Your draft was favoured at ${Math.round(predicted * 100)}%, but this fight went my way.` : `My draft was favoured: you had ${Math.round(predicted * 100)}% before the fight.`);
  $('cSwap').textContent = 'Testing swaps…';
  show('result');
  armIdle();
  await sleep(50);
  if (my !== matchId) return;
  const s = bestSwap(draft.P, draft.A, draft.bans, HERO_IDS);
  if (my !== matchId) return;
  $('cSwap').textContent = s.swap ? s.text : `No single swap beats your team by much. It wins ${Math.round(s.base * 100)}% of replays as it is.`;
  void board;
}
function armIdle() {
  let left = RESULT_IDLE;
  clearInterval(idleTimer);
  $('idle').textContent = `Back to the start in ${left}s`;
  idleTimer = setInterval(() => { left--; $('idle').textContent = `Back to the start in ${left}s`; if (left <= 0) goStart(); }, 1000);
}
$('again').addEventListener('click', goStart);
$('rematch').addEventListener('click', () => { clearTimers(); startDraft(); });
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { if (!$('result').hidden) armIdle(); }));

function clearTimers() { clearInterval(turnTimer); clearInterval(idleTimer); cancelAnimationFrame(raf); }

// A stalled booth (someone walks away mid-draft) goes back to the start after 90s with no input.
let lastInput = Date.now();
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { lastInput = Date.now(); }));
setInterval(() => { if (!$('draft').hidden && !aiBusy && Date.now() - lastInput > 90000) goStart(); }, 5000);

void ORDER;
goStart();
