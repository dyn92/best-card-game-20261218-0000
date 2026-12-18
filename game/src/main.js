// main.js — Emberfall Duel's conductor: screens, input (mouse + keyboard),
// turn flow with animated combat, and the Warden's turn played out card by card
// so every one of its choices can be watched, read and countered.

import { CARD_POOL } from './cards.js';
import {
  beginTurn, cardDef, drawCard, incomingThreat, legalPlays, newGame, playCard,
  pushLog, resolveCombat,
} from './engine.js';
import { planWardenPlay } from './ai.js';
import {
  burst, cardElement, floater, heroPos, laneX, renderAll, shakeStage, showBanner,
  showDetail, slotY,
} from './render.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { shotState } from './shots.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let state = null;
let difficulty = 'duel';
let selected = -1;          // hand index of the chosen card, or -1
let busy = false;           // an animation / the Warden's turn is running
const anim = new Map();     // "side-lane" -> transient CSS class

// Scale the fixed 1280×800 stage to whatever window it finds itself in.
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  $('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);

function currentLegal() {
  if (selected < 0 || !state || state.phase !== 'player' || state.over) return null;
  const card = state.player.hand[selected];
  return card ? legalPlays(state, 'player', card) : null;
}

function hintText() {
  if (!state || state.over) return 'Press R or Duel Again for another round.';
  if (state.phase !== 'player') return 'The Warden is playing its turn…';
  const legal = currentLegal();
  if (selected >= 0 && legal) {
    const def = cardDef(state.player.hand[selected]);
    if (legal.reason) return `⚠ ${legal.reason}. Pick another card.`;
    if (legal.lanes.length) return `Playing <b>${def.name}</b> — click a glowing lane (Q W E).<br>Its own suit's lane Attunes it +1/+1.`;
    if (legal.targets.length) return `Casting <b>${def.name}</b> — click a glowing target.`;
  }
  const threat = incomingThreat(state, 'warden');
  return threat > 0
    ? `⚠ The Warden will hit your hero for <b>${threat}</b> next combat.<br>Block a lane or raise a Guard.`
    : 'Click a card, then a lane.<br>Keys 1–7 select · Q W E lanes · Enter ends turn';
}

function render() {
  const legal = currentLegal();
  renderAll(state, {
    selected, busy, anim,
    playableLanes: legal?.lanes || [],
    targetable: legal?.targets || [],
    hint: hintText(),
    onHoverCard: (def, creature) => showDetail(def, creature),
    onHandCard: selectCard,
    onLane: playSelectedToLane,
    onBoardCard: (side, lane) => playSelectedToTarget({ side, lane }),
  });
}

// Turn engine events into sound, floaters, particles and banner moments.
async function presentEvents(events, { pause = 0 } = {}) {
  for (const e of events) {
    switch (e.type) {
      case 'play-creature':
        sfx.play();
        anim.set(`${e.side}-${e.lane}`, 'just-played');
        burst(laneX(e.lane), slotY(e.side), e.creature.attuned ? '#ffd75e' : '#c9b8e6', e.creature.attuned ? 22 : 10);
        if (e.creature.attuned) { sfx.attune(); floater(laneX(e.lane), slotY(e.side) - 108, 'ATTUNED +1/+1', 'info'); }
        render();
        await wait(430);
        anim.delete(`${e.side}-${e.lane}`);
        break;
      case 'play-spell': sfx.spell(); render(); await wait(300); break;
      case 'kindle':
        sfx.kindle();
        showBanner('✧ KINDLED! Draw a card ✧', 950);
        render(); await wait(650);
        break;
      case 'draw': if (e.side === 'player') sfx.draw(); break;
      case 'hero-hit': {
        sfx.heroHit(); shakeStage();
        const p = heroPos(e.side);
        floater(p.x + 120, p.y, `−${e.amount}`);
        burst(p.x + 120, p.y, '#ff5a4d', 18);
        render(); await wait(420);
        break;
      }
      case 'creature-hit':
        sfx.hit();
        anim.set(`${e.side}-${e.lane}`, 'hit-flash');
        floater(laneX(e.lane), slotY(e.side) - 70, `−${e.amount}`);
        render(); await wait(300);
        anim.delete(`${e.side}-${e.lane}`);
        break;
      case 'creature-dies':
        sfx.death();
        burst(laneX(e.lane), slotY(e.side), '#a98fd0', 24);
        floater(laneX(e.lane), slotY(e.side), 'FALLS', 'info');
        render(); await wait(380);
        break;
      case 'heal': {
        sfx.heal();
        const p = heroPos(e.side);
        floater(p.x + 120, p.y, `+${e.amount} ♥`, 'heal');
        render(); await wait(320);
        break;
      }
      case 'buff': case 'surge': case 'insight': case 'spark':
        sfx.attune(); render(); await wait(280); break;
      case 'guard-intercept':
        showBanner('🛡 GUARD!', 700); render(); await wait(480); break;
      case 'fatigue': case 'burn':
        showBanner(e.type === 'fatigue' ? '☠ FATIGUE' : '🔥 HAND FULL', 800);
        render(); await wait(500); break;
      case 'error': sfx.error(); break;
      default: break;
    }
  }
  render();
  if (pause) await wait(pause);
  if (state.over) await showEndScreen();
}

async function animateCombat(side) {
  const groups = resolveCombat(state, side);
  for (const events of groups) {
    const attack = events.find((e) => e.type === 'attack');
    if (attack) {
      anim.set(`${side}-${attack.lane}`, side === 'player' ? 'lunge-up' : 'lunge-down');
      render();
      await wait(240);
      anim.delete(`${side}-${attack.lane}`);
    }
    await presentEvents(events.filter((e) => e.type !== 'attack'));
    render();
    await wait(160);
    if (state.over) break;
  }
}

function selectCard(index) {
  if (busy || !state || state.phase !== 'player' || state.over) return;
  const card = state.player.hand[index];
  if (!card) return;
  if (selected === index) { selected = -1; render(); return; }
  selected = index;
  sfx.select();
  showDetail(cardDef(card), null);
  const legal = currentLegal();
  if (legal?.instant) { void commitPlay(null); return; }
  if (legal?.reason) { showBanner(`⚠ ${legal.reason}`, 850); sfx.error(); }
  render();
}

async function commitPlay(dest) {
  if (selected < 0) return;
  const index = selected;
  selected = -1;
  busy = true;
  render();
  const events = playCard(state, 'player', index, dest);
  await presentEvents(events);
  busy = false;
  render();
}

function playSelectedToLane(lane) {
  if (busy || selected < 0) return;
  const legal = currentLegal();
  if (legal?.lanes.includes(lane)) void commitPlay(lane);
  else if (legal?.lanes.length) { sfx.error(); showBanner('⚠ That lane is taken', 800); }
}

function playSelectedToTarget(target) {
  if (busy || selected < 0) return;
  const legal = currentLegal();
  if (legal?.targets.some((t) => t.side === target.side && t.lane === target.lane)) void commitPlay(target);
}

async function endTurn() {
  if (busy || !state || state.phase !== 'player' || state.over) return;
  selected = -1;
  busy = true;
  showBanner('⚔ YOUR CREATURES STRIKE ⚔', 800);
  render();
  await wait(620);
  await animateCombat('player');
  if (state.over) { busy = false; render(); return; }

  // The Warden's turn: draw, then play one readable card at a time.
  state.turn += 0; // turn counter advances when play returns to you
  beginTurn(state, 'warden');
  const drawEvents = [];
  drawCard(state, 'warden', drawEvents);
  pushLog(state, '— The Warden\'s turn —');
  showBanner('♟ THE WARDEN PLAYS ♟', 800);
  sfx.turn();
  render();
  await wait(700);
  await presentEvents(drawEvents);
  for (let guard = 0; guard < 12 && !state.over; guard++) {
    const plan = planWardenPlay(state);
    if (!plan) break;
    const events = playCard(state, 'warden', plan.handIndex, plan.dest);
    if (events.some((e) => e.type === 'error')) break;
    await presentEvents(events, { pause: 240 });
  }
  if (!state.over) {
    showBanner('⚔ THE WARDEN STRIKES ⚔', 800);
    render();
    await wait(620);
    await animateCombat('warden');
  }
  if (state.over) { busy = false; render(); return; }

  state.turn += 1;
  beginTurn(state, 'player');
  const myDraw = [];
  drawCard(state, 'player', myDraw);
  pushLog(state, `— Turn ${state.turn}: your move —`);
  showBanner(`▲ TURN ${state.turn} — YOUR MOVE ▲`, 850);
  sfx.turn();
  busy = false;
  render();
  await presentEvents(myDraw);
  render();
}

async function showEndScreen() {
  if ($('end-screen').dataset.shown === String(state.seed)) return;
  $('end-screen').dataset.shown = String(state.seed);
  const won = state.over === 'player';
  await wait(650);
  if (won) {
    sfx.win();
    for (let i = 0; i < 5; i++) burst(240 + i * 200, 220 + (i % 2) * 130, ['#ffb35c', '#ffd75e', '#7ed67e', '#5db4f2'][i % 4], 26);
  } else sfx.lose();
  const screen = $('end-screen');
  screen.classList.toggle('lost', !won);
  $('end-emblem').textContent = won ? '▲' : '♟';
  $('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('end-flavour').textContent = won
    ? 'The Ash Warden crumbles to cinders. The hearth roars again — because of you.'
    : 'The cold takes the hearth… this time. Shuffle up and duel again, Emberkeeper.';
  $('end-stats').innerHTML = `
    <div class="end-stat"><b>${state.turn}</b><span>TURNS</span></div>
    <div class="end-stat"><b>${Math.max(0, state.player.hp)} ♥</b><span>YOUR HEALTH</span></div>
    <div class="end-stat"><b>${state.stats.damageDealt}</b><span>DAMAGE DEALT</span></div>
    <div class="end-stat"><b>${state.stats.creaturesSlain}</b><span>CREATURES SLAIN</span></div>
    <div class="end-stat"><b>${state.stats.cardsPlayed}</b><span>CARDS PLAYED</span></div>`;
  screen.classList.remove('hidden');
}

function startDuel(diff) {
  difficulty = diff;
  state = newGame(diff);
  selected = -1;
  busy = false;
  anim.clear();
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  delete $('end-screen').dataset.shown;
  showBanner('▲ DUEL! Attune · Kindle · Strike ▲', 1150);
  sfx.kindle();
  render();
}

function showTitle() {
  $('end-screen').classList.add('hidden');
  $('title-screen').classList.remove('hidden');
  // Three hero cards on the title: one per suit, big and readable.
  const row = $('title-cards');
  row.innerHTML = '';
  for (const id of ['phoenixHerald', 'coralGuardian', 'elderTreant']) {
    row.appendChild(cardElement(CARD_POOL[id], { attuned: id === 'phoenixHerald' }));
  }
}

// ---- wiring ----
document.querySelectorAll('.diff-btn[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => startDuel(btn.dataset.diff));
});
$('again-btn').addEventListener('click', () => startDuel(difficulty));
$('title-btn').addEventListener('click', showTitle);
$('end-turn').addEventListener('click', () => void endTurn());
$('restart-btn').addEventListener('click', () => { if (state) startDuel(difficulty); });
$('mute-btn').addEventListener('click', () => {
  setMuted(!isMuted());
  $('mute-btn').textContent = isMuted() ? '✕' : '♪';
});
$('warden-badge').addEventListener('click', () => playSelectedToTarget({ side: 'warden', lane: -1 }));
$('player-badge').addEventListener('click', () => playSelectedToTarget({ side: 'player', lane: -1 }));
$('stage').addEventListener('click', () => { if (selected >= 0 && !busy) { selected = -1; render(); } });

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  if (!$('title-screen').classList.contains('hidden')) {
    if (key === 'enter' || key === ' ') { ev.preventDefault(); startDuel('duel'); }
    return;
  }
  if (key >= '1' && key <= '7') selectCard(Number(key) - 1);
  else if (key === 'q') playSelectedToLane(0);
  else if (key === 'w') playSelectedToLane(1);
  else if (key === 'e') playSelectedToLane(2);
  else if (key === 'enter') { ev.preventDefault(); void endTurn(); }
  else if (key === 'escape') { selected = -1; render(); }
  else if (key === 'r') { if (state) startDuel(difficulty); }
  else if (key === 'm') $('mute-btn').click();
});

// ---- boot: title screen, or a staged screenshot scene ----
fitStage();
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'play' || shot === 'win' || shot === 'lose') {
  state = shotState(shot);
  $('title-screen').classList.add('hidden');
  render();
  if (shot !== 'play') void showEndScreen();
} else {
  state = shotState('play'); // a living table behind the title
  showTitle();
  render();
}
