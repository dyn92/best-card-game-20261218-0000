// render.js — turns duel state into the table you see. Full re-render on every
// change (the board is tiny), with transient animation classes layered on top:
// lunges, hit flashes, slam-ins. Damage numbers and ember particles float above.

import { CARD_POOL, KEYWORD_LABEL, LANE_SUITS, SUITS } from './cards.js';
import { cardDef, incomingThreat } from './engine.js';
import { wardenIntent } from './ai.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Stage coordinates (1280×800) where things live, for floaters and particles.
export const laneX = (lane) => 228 + 137 + lane * 277;
export const slotY = (side) => (side === 'warden' ? 252 : 478);
export const heroPos = (side) => (side === 'warden' ? { x: 150, y: 52 } : { x: 150, y: 748 });

export function cardElement(def, opts = {}) {
  const el = document.createElement('div');
  el.className = `card suit-${def.suit}${opts.attuned ? ' attuned' : ''}${opts.extraClass ? ' ' + opts.extraClass : ''}`;
  const suit = SUITS[def.suit];
  const power = opts.power ?? def.power;
  const health = opts.health ?? def.health;
  const hurt = def.kind === 'creature' && health < (opts.maxHealth ?? def.health);
  el.innerHTML = `
    <div class="cost"><b>${def.cost}</b></div>
    <div class="suit-mark" title="${suit.name}">${suit.shape}</div>
    ${opts.attuned ? '<div class="attuned-tag">ATTUNED +1/+1</div>' : ''}
    <div class="name">${esc(def.name)}</div>
    <div class="art" aria-hidden="true">${def.art}</div>
    <div class="text">${esc(def.text)}
      ${(def.keywords || []).length ? `<div class="kw-row">${def.keywords.map((k) => `<span class="kw">${KEYWORD_LABEL[k]}</span>`).join('')}</div>` : ''}
    </div>
    ${def.kind === 'creature' ? `<div class="stats">
      <div class="stat power" title="Power">⚔ ${power}</div>
      <div class="stat health${hurt ? ' hurt' : ''}" title="Health">♥ ${health}</div>
    </div>` : `<div class="stats"><div class="stat power" title="Spell">${suit.shape} SPELL</div></div>`}
    ${opts.keyHint ? `<div class="key-hint">${opts.keyHint}</div>` : ''}`;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${def.name}, cost ${def.cost}, ${suit.name} ${def.kind}. ${def.text}`);
  return el;
}

function renderLanes(state, ui) {
  const lanesEl = $('lanes');
  lanesEl.innerHTML = '';
  for (let lane = 0; lane < 3; lane++) {
    const suitId = LANE_SUITS[lane];
    const laneEl = document.createElement('div');
    laneEl.className = `lane lane-${suitId}`;
    laneEl.dataset.lane = lane;
    if (ui.playableLanes?.includes(lane)) laneEl.classList.add('playable');
    laneEl.innerHTML = `<div class="lane-head">${SUITS[suitId].shape} ${SUITS[suitId].name.toUpperCase()} ${SUITS[suitId].shape}</div>`;
    for (const side of ['warden', 'player']) {
      const slot = document.createElement('div');
      const creature = state[side].lanes[lane];
      if (!creature) {
        slot.className = 'slot empty';
        slot.textContent = SUITS[suitId].shape;
      } else {
        slot.className = 'slot';
        const def = CARD_POOL[creature.id];
        const anim = ui.anim?.get(`${side}-${lane}`) || '';
        const el = cardElement(def, {
          attuned: creature.attuned, power: creature.power,
          health: creature.health, maxHealth: creature.maxHealth,
          extraClass: anim + (ui.targetable?.some((t) => t.side === side && t.lane === lane) ? ' targetable' : ''),
        });
        el.dataset.side = side;
        el.dataset.lane = lane;
        el.addEventListener('mouseenter', () => ui.onHoverCard?.(def, creature));
        el.addEventListener('click', (ev) => { ev.stopPropagation(); ui.onBoardCard?.(side, lane); });
        slot.appendChild(el);
      }
      laneEl.appendChild(slot);
      if (side === 'warden') {
        const vs = document.createElement('div');
        vs.className = 'lane-vs';
        vs.textContent = '— VS —';
        laneEl.appendChild(vs);
      }
    }
    laneEl.addEventListener('click', () => ui.onLane?.(lane));
    lanesEl.appendChild(laneEl);
  }
}

function renderHands(state, ui) {
  const wardenHand = $('warden-hand');
  wardenHand.innerHTML = '';
  state.warden.hand.forEach((_, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    const mid = (state.warden.hand.length - 1) / 2;
    back.style.setProperty('--tilt', `${(i - mid) * 4}deg`);
    back.style.setProperty('--lift', `${Math.abs(i - mid) * 5}px`);
    back.textContent = '▲';
    wardenHand.appendChild(back);
  });

  const hand = $('player-hand');
  hand.innerHTML = '';
  const mid = (state.player.hand.length - 1) / 2;
  state.player.hand.forEach((card, i) => {
    const def = cardDef(card);
    const affordable = def.cost <= state.player.energy && state.phase === 'player' && !state.over;
    const el = cardElement(def, {
      keyHint: String(i + 1),
      extraClass: `${ui.selected === i ? 'selected' : ''} ${affordable ? '' : 'unaffordable'}`,
    });
    el.style.setProperty('--tilt', `${(i - mid) * 3.2}deg`);
    el.style.setProperty('--lift', `${Math.abs(i - mid) * 7}px`);
    el.style.zIndex = ui.selected === i ? 10 : i + 1;
    el.addEventListener('mouseenter', () => ui.onHoverCard?.(def, null));
    el.addEventListener('click', (ev) => { ev.stopPropagation(); ui.onHandCard?.(i); });
    hand.appendChild(el);
  });
}

function renderBadges(state, ui) {
  $('warden-hp').textContent = Math.max(0, state.warden.hp);
  $('player-hp').textContent = Math.max(0, state.player.hp);
  $('warden-hp').classList.toggle('low', state.warden.hp <= 6);
  $('player-hp').classList.toggle('low', state.player.hp <= 6);
  $('warden-sub').textContent = `energy ${state.warden.energy}/${state.warden.maxEnergy} · ${state.warden.hand.length} in hand`;
  $('energy-label').textContent = `energy ${state.player.energy}/${state.player.maxEnergy}`;
  const pips = $('energy-pips');
  pips.innerHTML = '';
  for (let i = 0; i < state.player.maxEnergy; i++) {
    const pip = document.createElement('div');
    pip.className = 'pip' + (i < state.player.energy ? ' full' : '');
    pips.appendChild(pip);
  }
  $('warden-deck').querySelector('span').textContent = state.warden.deck.length;
  $('player-deck').querySelector('span').textContent = state.player.deck.length;
  $('warden-badge').classList.toggle('targetable', !!ui.targetable?.some((t) => t.side === 'warden' && t.lane === -1));
  $('player-badge').classList.toggle('targetable', !!ui.targetable?.some((t) => t.side === 'player' && t.lane === -1));
}

function renderRails(state, ui) {
  $('turn-num').textContent = state.turn;
  $('phase-label').textContent = state.over
    ? (state.over === 'player' ? 'Victory!' : 'Defeat')
    : state.phase === 'player' ? 'Your move' : 'Warden is playing…';
  $('intent-text').textContent = wardenIntent(state, incomingThreat(state, 'warden'));
  const log = $('log-list');
  log.innerHTML = state.log.slice(0, 9).map((line) => `<li>${esc(line)}</li>`).join('');
  const endBtn = $('end-turn');
  endBtn.disabled = state.phase !== 'player' || !!state.over || ui.busy;
  endBtn.textContent = state.phase === 'player' ? 'END TURN ⏎' : 'WARDEN…';
  if (ui.hint) $('hint-bar').innerHTML = ui.hint;
}

export function showDetail(def, creature) {
  const suit = SUITS[def.suit];
  const stats = def.kind === 'creature'
    ? `⚔ ${creature ? creature.power : def.power} power · ♥ ${creature ? creature.health : def.health} health${creature?.attuned ? ' · ATTUNED' : ''}`
    : `${suit.shape} spell · resolves at once`;
  $('detail-body').innerHTML = `
    <div class="d-name"><span class="suit-${def.suit}">${suit.shape}</span> ${esc(def.name)}</div>
    <div class="d-stats">Cost ${def.cost} · ${suit.name}</div>
    <div>${stats}</div>
    <div style="margin-top:6px">${esc(def.text)}</div>
    ${def.kind === 'creature' ? `<div style="margin-top:6px;color:#c9b8e6">Play it in the ${suit.name} lane to Attune (+1/+1).</div>` : ''}`;
}

export function renderAll(state, ui) {
  renderLanes(state, ui);
  renderHands(state, ui);
  renderBadges(state, ui);
  renderRails(state, ui);
  $('status').textContent = `Turn ${state.turn}. You ${Math.max(0, state.player.hp)} health, Warden ${Math.max(0, state.warden.hp)}. ${state.log[0] || ''}`;
}

// ---- transient juice ----
let bannerTimer = null;
export function showBanner(text, ms = 1100) {
  const banner = $('banner');
  banner.textContent = text;
  banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('show'), ms);
}
export function floater(x, y, text, kind = '') {
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1100);
}
export function burst(x, y, colour = '#ffb35c', count = 16) {
  const box = $('particles');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = 4 + Math.random() * 7;
    p.style.width = p.style.height = `${size}px`;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colour;
    p.style.boxShadow = `0 0 10px ${colour}`;
    const angle = Math.random() * Math.PI * 2;
    const dist = 40 + Math.random() * 110;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 34}px`);
    p.style.setProperty('--dur', `${0.55 + Math.random() * 0.6}s`);
    box.appendChild(p);
    setTimeout(() => p.remove(), 1250);
  }
}
export function shakeStage() {
  const stage = $('stage');
  stage.classList.remove('shake');
  void stage.offsetWidth; // restart the animation
  stage.classList.add('shake');
}
