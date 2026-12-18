// engine.js — the rules of Emberfall Duel, with no DOM in sight.
// State in, state mutated, and every interesting thing reported back as an event
// ({type, side, lane, amount, text}) so the renderer can animate and log it.
//
// The duel: three lanes (Ember ▲, Tide ●, Thorn ◆), one creature per lane per side.
// A creature played into its own suit's lane is Attuned (+1/+1). Playing two cards of
// one suit in a turn Kindles: draw a card (once per turn). At end of turn your
// creatures strike: the opposing creature in their lane, else the enemy hero —
// unless an enemy Guard stands anywhere, which must be struck first. Swift strikes
// first and takes no return hit if it kills. Energy refills and grows by 1 each turn.

import { CARD_POOL, LANE_SUITS, PLAYER_DECK, WARDEN_DECK } from './cards.js';

export const other = (side) => (side === 'player' ? 'warden' : 'player');
let uidCounter = 1;

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function shuffled(ids, rng) {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const freshHero = (hp) => ({
  hp, maxHp: hp, hand: [], deck: [], lanes: [null, null, null],
  energy: 0, maxEnergy: 0, fatigue: 0,
});

export function newGame(difficulty = 'duel', seed = (Math.random() * 2 ** 31) >>> 0) {
  const rng = makeRng(seed);
  const wardenHp = difficulty === 'story' ? 16 : difficulty === 'inferno' ? 23 : 19;
  const state = {
    difficulty, seed, rng, turn: 1, phase: 'player', over: null,
    player: freshHero(20), warden: freshHero(wardenHp),
    suitsPlayedThisTurn: {}, kindledThisTurn: false,
    stats: { cardsPlayed: 0, damageDealt: 0, creaturesSlain: 0 },
    log: [],
  };
  state.player.deck = shuffled(PLAYER_DECK, rng);
  state.warden.deck = shuffled(WARDEN_DECK, rng);
  for (let i = 0; i < 4; i++) { drawCard(state, 'player'); drawCard(state, 'warden'); }
  drawCard(state, 'warden'); drawCard(state, 'player'); // both open with five cards
  beginTurn(state, 'player');
  pushLog(state, 'The duel begins. Attune your suits, kindle your combos.');
  return state;
}

export function pushLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 30) state.log.length = 30;
}

export function drawCard(state, side, events = []) {
  const hero = state[side];
  if (hero.deck.length === 0) {
    hero.fatigue += 1;
    hero.hp -= hero.fatigue;
    events.push({ type: 'fatigue', side, amount: hero.fatigue, text: `${label(side)}'s deck is empty — fatigue ${hero.fatigue}!` });
    checkOver(state, events);
    return null;
  }
  const id = hero.deck.pop();
  if (hero.hand.length >= 7) {
    events.push({ type: 'burn', side, text: `${label(side)}'s hand is full — ${CARD_POOL[id].name} burns away.` });
    return null;
  }
  const card = { uid: uidCounter++, id };
  hero.hand.push(card);
  events.push({ type: 'draw', side, card });
  return card;
}

export const label = (side) => (side === 'player' ? 'You' : 'The Warden');
export const cardDef = (card) => CARD_POOL[card.id];

export function beginTurn(state, side) {
  const hero = state[side];
  hero.maxEnergy = Math.min(8, 1 + state.turn);
  for (const c of hero.lanes) if (c) c.justPlayed = false; // summoning sickness lifts
  hero.energy = hero.maxEnergy;
  state.suitsPlayedThisTurn = {};
  state.kindledThisTurn = false;
  state.phase = side;
}

export function canAfford(state, side, card) {
  return cardDef(card).cost <= state[side].energy;
}

// Where may this card go? Creatures need a free lane; targeted spells need a target;
// the rest resolve immediately. Returns {lanes:[..]} or {targets:[..]} or {instant:true}.
export function legalPlays(state, side, card) {
  const def = cardDef(card);
  if (!canAfford(state, side, card)) return { lanes: [], targets: [], instant: false, reason: 'Not enough energy' };
  if (def.kind === 'creature') {
    const lanes = [0, 1, 2].filter((l) => !state[side].lanes[l]);
    return { lanes, targets: [], instant: false, reason: lanes.length ? '' : 'All your lanes are full' };
  }
  if (def.effect === 'blast') {
    const targets = [];
    for (const s of ['player', 'warden']) {
      targets.push({ side: s, lane: -1 }); // the hero
      state[s].lanes.forEach((c, lane) => { if (c) targets.push({ side: s, lane }); });
    }
    return { lanes: [], targets, instant: false, reason: '' };
  }
  if (def.effect === 'overgrow') {
    const targets = [];
    state[side].lanes.forEach((c, lane) => { if (c) targets.push({ side, lane }); });
    return { lanes: [], targets, instant: false, reason: targets.length ? '' : 'No friendly creature to grow' };
  }
  return { lanes: [], targets: [], instant: true, reason: '' };
}

function creatureFrom(card, lane) {
  const def = cardDef(card);
  const attuned = LANE_SUITS[lane] === def.suit;
  return {
    uid: card.uid, id: card.id, lane, attuned,
    power: def.power + (attuned ? 1 : 0),
    health: def.health + (attuned ? 1 : 0),
    maxHealth: def.health + (attuned ? 1 : 0),
    keywords: def.keywords.slice(), justPlayed: true,
  };
}

// Play hand[handIndex] for `side`. dest is a lane number for creatures,
// {side, lane} for targeted spells (lane -1 = hero), or null for instant spells.
export function playCard(state, side, handIndex, dest) {
  const hero = state[side];
  const foe = state[other(side)];
  const card = hero.hand[handIndex];
  if (!card) return [{ type: 'error', text: 'No such card.' }];
  const def = cardDef(card);
  const legal = legalPlays(state, side, card);
  const events = [];
  if (def.kind === 'creature' && !legal.lanes.includes(dest)) return [{ type: 'error', text: legal.reason || 'That lane is taken.' }];
  if (def.kind === 'spell' && legal.targets.length && !legal.targets.some((t) => t.side === dest?.side && t.lane === dest?.lane)) {
    return [{ type: 'error', text: legal.reason || 'Choose a target.' }];
  }
  if (def.kind === 'spell' && !legal.instant && !legal.targets.length) return [{ type: 'error', text: legal.reason }];

  hero.hand.splice(handIndex, 1);
  hero.energy -= def.cost;
  if (side === 'player') state.stats.cardsPlayed += 1;

  // Kindle: second card of one suit in a turn draws a card, once per turn.
  state.suitsPlayedThisTurn[def.suit] = (state.suitsPlayedThisTurn[def.suit] || 0) + 1;

  if (def.kind === 'creature') {
    const creature = creatureFrom(card, dest);
    hero.lanes[dest] = creature;
    events.push({ type: 'play-creature', side, lane: dest, creature,
      text: `${label(side)} play${side === 'player' ? '' : 's'} ${def.name} in the ${LANE_SUITS[dest]} lane${creature.attuned ? ' — ATTUNED +1/+1!' : '.'}` });
    if (def.keywords.includes('insight')) { drawCard(state, side, events); events.push({ type: 'insight', side, text: `${def.name}'s Insight draws a card.` }); }
    if (def.keywords.includes('spark')) { damageHero(state, other(side), 1, events, side); events.push({ type: 'spark', side, text: `${def.name} sparks ${other(side) === 'player' ? 'you' : 'the Warden'} for 1.` }); }
  } else {
    events.push({ type: 'play-spell', side, card, text: `${label(side)} cast${side === 'player' ? '' : 's'} ${def.name}.` });
    resolveSpell(state, side, def, dest, events);
  }

  if (state.suitsPlayedThisTurn[def.suit] >= 2 && !state.kindledThisTurn && !state.over) {
    state.kindledThisTurn = true;
    events.push({ type: 'kindle', side, suit: def.suit, text: `KINDLED! Two ${def.suit} cards in one turn — ${label(side).toLowerCase()} draw${side === 'player' ? '' : 's'} a card.` });
    drawCard(state, side, events);
  }
  for (const e of events) if (e.text) pushLog(state, e.text);
  checkOver(state, events);
  return events;
}

function resolveSpell(state, side, def, dest, events) {
  const hero = state[side];
  const foeSide = other(side);
  switch (def.effect) {
    case 'blast':
      if (dest.lane === -1) damageHero(state, dest.side, def.amount, events, side);
      else damageCreature(state, dest.side, dest.lane, def.amount, events, side);
      break;
    case 'mend':
      hero.hp = Math.min(hero.maxHp, hero.hp + def.amount);
      events.push({ type: 'heal', side, amount: def.amount, text: `${label(side)} heal${side === 'player' ? '' : 's'} for ${def.amount}.` });
      drawCard(state, side, events);
      break;
    case 'surge':
      hero.energy += def.amount;
      events.push({ type: 'surge', side, amount: def.amount, text: `+${def.amount} energy this turn.` });
      break;
    case 'riptide':
      for (let lane = 0; lane < 3; lane++) {
        if (state[foeSide].lanes[lane]) damageCreature(state, foeSide, lane, def.amount, events, side);
      }
      break;
    case 'overgrow': {
      const c = state[dest.side].lanes[dest.lane];
      if (c) { c.power += def.amount; c.health += def.amount; c.maxHealth += def.amount;
        events.push({ type: 'buff', side: dest.side, lane: dest.lane, text: `${CARD_POOL[c.id].name} grows +2/+2.` }); }
      break;
    }
  }
}

export function damageHero(state, side, amount, events, fromSide) {
  state[side].hp -= amount;
  if (fromSide === 'player' && side === 'warden') state.stats.damageDealt += amount;
  events.push({ type: 'hero-hit', side, amount, text: `${side === 'player' ? 'You take' : 'The Warden takes'} ${amount} damage.` });
  checkOver(state, events);
}

export function damageCreature(state, side, lane, amount, events, fromSide) {
  const c = state[side].lanes[lane];
  if (!c) return false;
  c.health -= amount;
  events.push({ type: 'creature-hit', side, lane, amount });
  if (c.health <= 0) {
    state[side].lanes[lane] = null;
    if (fromSide === 'player' && side === 'warden') state.stats.creaturesSlain += 1;
    events.push({ type: 'creature-dies', side, lane, creature: c, text: `${CARD_POOL[c.id].name} falls.` });
    return true;
  }
  return false;
}

// End-of-turn combat for `side`: each creature strikes in lane order.
// Returns one event group per attacker so the renderer can animate them in sequence.
export function resolveCombat(state, side) {
  const foeSide = other(side);
  const groups = [];
  for (let lane = 0; lane < 3; lane++) {
    if (state.over) break;
    const attacker = state[side].lanes[lane];
    if (!attacker) continue;
    if (attacker.justPlayed && !attacker.keywords.includes('swift')) continue; // summoning sickness
    const events = [];
    let targetLane = state[foeSide].lanes[lane] ? lane : -1;
    // Guard: a hero-bound strike is intercepted by any enemy Guard.
    if (targetLane === -1) {
      const guardLane = state[foeSide].lanes.findIndex((c) => c && c.keywords.includes('guard'));
      if (guardLane !== -1) {
        targetLane = guardLane;
        events.push({ type: 'guard-intercept', side: foeSide, lane: guardLane,
          text: `${CARD_POOL[state[foeSide].lanes[guardLane].id].name} steps in — Guard!` });
      }
    }
    events.push({ type: 'attack', side, lane, targetLane });
    if (targetLane === -1) {
      damageHero(state, foeSide, attacker.power, events, side);
      if (attacker.keywords.includes('lifedrain')) healFromDrain(state, side, attacker.power, events);
    } else {
      const defender = state[foeSide].lanes[targetLane];
      const swift = attacker.keywords.includes('swift');
      const killed = damageCreature(state, foeSide, targetLane, attacker.power, events, side);
      if (attacker.keywords.includes('lifedrain')) healFromDrain(state, side, attacker.power, events);
      if (!killed || !swift) {
        // Return hit — skipped only when a Swift attacker kills outright.
        if (state[side].lanes[lane]) damageCreature(state, side, lane, defender.power, events, foeSide);
      } else {
        events.push({ type: 'swift-clean', side, lane, text: `${CARD_POOL[attacker.id].name} strikes first and slips away.` });
      }
    }
    for (const e of events) if (e.text) pushLog(state, e.text);
    groups.push(events);
  }
  return groups;
}

function healFromDrain(state, side, amount, events) {
  const hero = state[side];
  const healed = Math.min(amount, hero.maxHp - hero.hp);
  if (healed > 0) { hero.hp += healed; events.push({ type: 'heal', side, amount: healed, text: `Lifedrain restores ${healed}.` }); }
}

export function checkOver(state, events = []) {
  if (state.over) return state.over;
  if (state.warden.hp <= 0 && state.player.hp > 0) state.over = 'player';
  else if (state.player.hp <= 0) state.over = 'warden';
  if (state.over) {
    state.phase = 'over';
    events.push({ type: 'game-over', winner: state.over });
    pushLog(state, state.over === 'player' ? 'The Ash Warden crumbles. The hearth is yours!' : 'The cold takes the hearth… this time.');
  }
  return state.over;
}

// Total power `side` would throw at the hero next combat if nothing changes —
// the readable "intent" the other player can plan against.
export function incomingThreat(state, side) {
  const foeSide = other(side);
  const hasGuard = state[foeSide].lanes.some((c) => c && c.keywords.includes('guard'));
  let heroDamage = 0;
  state[side].lanes.forEach((c, lane) => {
    if (c && !state[foeSide].lanes[lane] && !hasGuard) heroDamage += c.power;
  });
  return heroDamage;
}
