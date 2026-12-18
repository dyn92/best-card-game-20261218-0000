// shots.js — deterministic scenes for screenshots (?shot=title|play|win|lose).
// Each builds a real game state through the engine, then arranges a readable
// mid-duel moment: both hands, creatures in the lanes, life totals, the log.
// These are the game's own renders, staged — never edited images.

import { CARD_POOL } from './cards.js';
import { newGame } from './engine.js';

const creature = (id, lane, attuned, power, health) => ({
  uid: 9000 + lane * 10 + id.length, id, lane, attuned, power, health,
  maxHealth: CARD_POOL[id].health + (attuned ? 1 : 0),
  keywords: CARD_POOL[id].keywords.slice(), justPlayed: false,
});
const handCard = (id, i) => ({ uid: 8000 + i, id });

export function shotState(kind) {
  const state = newGame('duel', 20261218);
  state.turn = 6;
  state.player.hp = 14;
  state.warden.hp = 11;
  state.player.maxEnergy = 7;
  state.player.energy = 5;
  state.warden.maxEnergy = 7;
  state.warden.energy = 7;
  state.player.deck = state.player.deck.slice(0, 15);
  state.warden.deck = state.warden.deck.slice(0, 14);
  // A board with a story: your Attuned Phoenix Herald faces an empty Ember lane
  // (lethal pressure), the Warden's Coral Guardian holds Tide, your Vine Stalker
  // is about to Swift-kill the Thorn Archer.
  state.player.lanes = [
    creature('phoenixHerald', 0, true, 7, 6),
    creature('tideCaller', 1, true, 3, 2),
    creature('vineStalker', 2, true, 5, 4),
  ];
  state.warden.lanes = [
    null,
    creature('coralGuardian', 1, true, 3, 5),
    creature('thornArcher', 2, true, 4, 2),
  ];
  state.player.hand = ['ignite', 'coralGuardian', 'cinderImp', 'healingRain', 'elderTreant']
    .map(handCard);
  state.warden.hand = ['a', 'b', 'c', 'd', 'e'].map((_, i) => handCard('ashHound', 50 + i));
  state.stats = { cardsPlayed: 11, damageDealt: 17, creaturesSlain: 4 };
  state.log = [
    'Phoenix Herald strikes the Warden for 7. Lifedrain restores 2.',
    'Coral Guardian steps in — Guard!',
    'KINDLED! Two ember cards in one turn — you draw a card.',
    'Vine Stalker is Attuned in the Thorn lane!',
    '— Turn 6: your move —',
  ];
  if (kind === 'win') {
    state.warden.hp = 0;
    state.over = 'player';
    state.phase = 'over';
  }
  if (kind === 'lose') {
    state.player.hp = 0;
    state.warden.hp = 6;
    state.over = 'warden';
    state.phase = 'over';
    state.stats = { cardsPlayed: 13, damageDealt: 14, creaturesSlain: 3 };
  }
  return state;
}
