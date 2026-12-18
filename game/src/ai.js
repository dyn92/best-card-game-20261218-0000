// ai.js — the Ash Warden's brain. It plans one card at a time so the player can
// watch each play land, and its priorities are readable: lethal first, then remove
// a threat it can kill, heal when bleeding, otherwise deploy its best creature
// into the lane where it Attunes or blocks the most incoming power.
// Inferno sharpens it: it also holds Ignite for value and Kindles on purpose.

import { CARD_POOL, LANE_SUITS } from './cards.js';
import { canAfford, cardDef, legalPlays } from './engine.js';

const creatureValue = (def, attuned) =>
  def.power * 1.15 + def.health + (attuned ? 1.6 : 0) +
  (def.keywords.includes('guard') ? 1.4 : 0) +
  (def.keywords.includes('swift') ? 0.9 : 0) +
  (def.keywords.includes('lifedrain') ? 1.2 : 0) +
  (def.keywords.includes('insight') ? 1.5 : 0) +
  (def.keywords.includes('spark') ? 0.8 : 0);

// Returns {handIndex, dest} for the Warden's next play, or null when it is done.
export function planWardenPlay(state) {
  const w = state.warden;
  const p = state.player;
  const sharp = state.difficulty === 'inferno';
  const playable = w.hand
    .map((card, handIndex) => ({ card, handIndex, def: cardDef(card), legal: legalPlays(state, 'warden', card) }))
    .filter((x) => canAfford(state, 'warden', x.card) &&
      (x.legal.instant || x.legal.lanes.length || x.legal.targets.length));
  if (!playable.length) return null;

  const byEffect = (effect) => playable.find((x) => x.def.effect === effect);

  // 1. Lethal: Ignite to the face, or a Spark creature, when it ends the duel.
  const ignite = byEffect('blast');
  if (ignite && p.hp <= ignite.def.amount) return { handIndex: ignite.handIndex, dest: { side: 'player', lane: -1 } };

  // 2. Heal when the hearth is low.
  const rain = byEffect('mend');
  if (rain && w.hp <= (sharp ? 11 : 8)) return { handIndex: rain.handIndex, dest: null };

  // 3. Riptide when it clears at least two creatures or one big threat.
  const riptide = byEffect('riptide');
  if (riptide) {
    const victims = p.lanes.filter((c) => c && c.health <= riptide.def.amount);
    const totalPower = victims.reduce((s, c) => s + c.power, 0);
    if (victims.length >= 2 || totalPower >= 5) return { handIndex: riptide.handIndex, dest: null };
  }

  // 4. Ignite a creature it kills outright, biggest first (Inferno waits for 3+ power).
  if (ignite) {
    let bestLane = -1, bestPower = sharp ? 3 : 2;
    p.lanes.forEach((c, lane) => {
      if (c && c.health <= ignite.def.amount && c.power >= bestPower) { bestPower = c.power; bestLane = lane; }
    });
    if (bestLane !== -1) return { handIndex: ignite.handIndex, dest: { side: 'player', lane: bestLane } };
  }

  // 5. Kindling first if it unlocks a bigger creature this turn.
  const kindling = byEffect('surge');
  const creatures = playable.filter((x) => x.def.kind === 'creature' && x.legal.lanes.length);
  if (kindling) {
    const locked = w.hand.some((c) => cardDef(c).kind === 'creature' &&
      cardDef(c).cost > w.energy && cardDef(c).cost <= w.energy + kindling.def.amount &&
      w.lanes.some((l) => !l));
    if (locked || !creatures.length) return { handIndex: kindling.handIndex, dest: null };
  }

  // 6. Deploy the best creature: value per energy, Attuned lane preferred,
  //    and a lane facing an empty player lane (free hero damage) is a bonus.
  let best = null;
  for (const x of creatures) {
    for (const lane of x.legal.lanes) {
      const attuned = LANE_SUITS[lane] === x.def.suit;
      let score = creatureValue(x.def, attuned) - x.def.cost * 0.55;
      if (!p.lanes[lane]) score += x.def.power * 0.35;          // open lane: hits the hero
      if (p.lanes[lane] && x.def.power >= p.lanes[lane].health) score += 1.2; // trades up
      if (sharp && state.suitsPlayedThisTurn[x.def.suit] === 1 && !state.kindledThisTurn) score += 1.8; // Kindle
      if (!best || score > best.score) best = { handIndex: x.handIndex, dest: lane, score };
    }
  }
  if (best) return { handIndex: best.handIndex, dest: best.dest };

  // 7. Overgrow its biggest creature; otherwise spend leftover spells sensibly.
  const overgrow = byEffect('overgrow');
  if (overgrow && overgrow.legal.targets.length) {
    const lane = overgrow.legal.targets
      .map((t) => t.lane)
      .sort((a, b) => w.lanes[b].power - w.lanes[a].power)[0];
    return { handIndex: overgrow.handIndex, dest: { side: 'warden', lane } };
  }
  if (rain && w.hp < w.maxHp - 2) return { handIndex: rain.handIndex, dest: null };
  if (ignite && p.lanes.some(Boolean)) {
    const lane = p.lanes.findIndex((c) => c && c.health <= ignite.def.amount + 1);
    if (lane !== -1) return { handIndex: ignite.handIndex, dest: { side: 'player', lane } };
  }
  return null;
}

// One plain sentence describing what the Warden is about to do to you —
// shown in the intent box so its choices can be read and countered.
export function wardenIntent(state, incoming) {
  if (state.over) return 'The duel is decided.';
  const w = state.warden;
  const boardPower = w.lanes.reduce((s, c) => s + (c ? c.power : 0), 0);
  if (incoming >= state.player.hp && incoming > 0) return `⚠ LETHAL: ${incoming} damage is coming at your hero. Guard or kill something!`;
  if (incoming > 0) return `Its creatures will strike your hero for ${incoming} after its turn. Block a lane or raise a Guard.`;
  if (boardPower > 0) return `Its board holds ${boardPower} power, all of it blocked — for now.`;
  if (w.hand.length >= 5) return `It holds ${w.hand.length} cards and ${w.energy} energy. Something big is coming.`;
  return 'The Warden watches, and waits.';
}
