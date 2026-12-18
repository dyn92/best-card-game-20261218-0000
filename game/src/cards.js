// cards.js — the Emberfall Duel card pool: three suits, told apart by colour AND shape.
// Ember = orange triangle, Tide = blue circle, Thorn = green diamond. Every card is an
// original invention for this game; the deck lists below are the two duelists' decks.

export const SUITS = {
  ember: { id: 'ember', name: 'Ember', shape: '▲', lane: 0 },
  tide:  { id: 'tide',  name: 'Tide',  shape: '●', lane: 1 },
  thorn: { id: 'thorn', name: 'Thorn', shape: '◆', lane: 2 },
};
export const LANE_SUITS = ['ember', 'tide', 'thorn'];

// kind: 'creature' (power/health, takes a lane) or 'spell' (resolves at once).
// keywords: guard | swift | lifedrain | insight (draw on play) | spark (1 to enemy hero)
// spell effects: blast (damage a target) | mend (heal hero, draw) | surge (+energy)
//                riptide (damage all enemy creatures) | overgrow (+2/+2 a friendly creature)
export const CARD_POOL = {
  // ---- Ember: fast, hot, fragile ----
  cinderImp:    { id:'cinderImp',    name:'Cinder Imp',    suit:'ember', kind:'creature', cost:1, power:2, health:1, keywords:['swift'],     art:'♨', text:'Swift — strikes first.' },
  ashHound:     { id:'ashHound',     name:'Ash Hound',     suit:'ember', kind:'creature', cost:2, power:3, health:2, keywords:[],            art:'♞', text:'It hunts by the smell of smoke.' },
  magmaBrute:   { id:'magmaBrute',   name:'Magma Brute',   suit:'ember', kind:'creature', cost:4, power:5, health:4, keywords:[],            art:'♜', text:'Slow. Then suddenly not.' },
  phoenixHerald:{ id:'phoenixHerald',name:'Phoenix Herald',suit:'ember', kind:'creature', cost:6, power:6, health:5, keywords:['lifedrain'], art:'♛', text:'Lifedrain — its hits heal you.' },
  ignite:       { id:'ignite',       name:'Ignite',        suit:'ember', kind:'spell',    cost:2, effect:'blast', amount:3, art:'✹', text:'Deal 3 damage to any creature or hero.' },
  kindling:     { id:'kindling',     name:'Kindling',      suit:'ember', kind:'spell',    cost:0, effect:'surge', amount:2, art:'✧', text:'Gain +2 energy this turn.' },

  // ---- Tide: patient, sturdy, card advantage ----
  mistSprite:   { id:'mistSprite',   name:'Mist Sprite',   suit:'tide',  kind:'creature', cost:1, power:1, health:3, keywords:['insight'],   art:'♟', text:'Insight — draw a card when played.' },
  tideCaller:   { id:'tideCaller',   name:'Tide Caller',   suit:'tide',  kind:'creature', cost:2, power:2, health:3, keywords:[],            art:'♝', text:'The sea answers in its own time.' },
  coralGuardian:{ id:'coralGuardian',name:'Coral Guardian',suit:'tide',  kind:'creature', cost:3, power:2, health:6, keywords:['guard'],     art:'♖', text:'Guard — enemies must strike it first.' },
  leviathanPup: { id:'leviathanPup', name:'Leviathan Pup', suit:'tide',  kind:'creature', cost:5, power:5, health:6, keywords:[],            art:'♘', text:'It will grow. That is the threat.' },
  healingRain:  { id:'healingRain',  name:'Healing Rain',  suit:'tide',  kind:'spell',    cost:2, effect:'mend', amount:4, art:'☂', text:'Heal your hero for 4. Draw a card.' },
  riptide:      { id:'riptide',      name:'Riptide',       suit:'tide',  kind:'spell',    cost:3, effect:'riptide', amount:2, art:'≈', text:'Deal 2 damage to every enemy creature.' },

  // ---- Thorn: guards, ambushes, growth ----
  brambleCub:   { id:'brambleCub',   name:'Bramble Cub',   suit:'thorn', kind:'creature', cost:1, power:1, health:2, keywords:['guard'],     art:'♟', text:'Guard — enemies must strike it first.' },
  thornArcher:  { id:'thornArcher',  name:'Thorn Archer',  suit:'thorn', kind:'creature', cost:2, power:3, health:1, keywords:['spark'],     art:'♗', text:'Spark — deal 1 to the enemy hero when played.' },
  vineStalker:  { id:'vineStalker',  name:'Vine Stalker',  suit:'thorn', kind:'creature', cost:3, power:4, health:3, keywords:['swift'],     art:'♞', text:'Swift — strikes first.' },
  elderTreant:  { id:'elderTreant',  name:'Elder Treant',  suit:'thorn', kind:'creature', cost:6, power:5, health:9, keywords:['guard'],     art:'♜', text:'Guard — enemies must strike it first.' },
  overgrow:     { id:'overgrow',     name:'Overgrow',      suit:'thorn', kind:'spell',    cost:2, effect:'overgrow', amount:2, art:'❀', text:'Give a friendly creature +2/+2.' },
  seedling:     { id:'seedling',     name:'Seedling',      suit:'thorn', kind:'creature', cost:1, power:2, health:2, keywords:[],            art:'♙', text:'Every forest starts as an argument.' },
};

const copies = (id, n) => Array.from({ length: n }, () => id);

// Your deck: balanced across the three suits, built to Attune and Kindle.
export const PLAYER_DECK = [
  ...copies('cinderImp', 2), ...copies('ashHound', 2), ...copies('magmaBrute', 2),
  ...copies('phoenixHerald', 1), ...copies('ignite', 2), ...copies('kindling', 1),
  ...copies('mistSprite', 2), ...copies('tideCaller', 2), ...copies('coralGuardian', 2),
  ...copies('leviathanPup', 1), ...copies('healingRain', 1), ...copies('riptide', 1),
  ...copies('brambleCub', 2), ...copies('thornArcher', 2), ...copies('vineStalker', 2),
  ...copies('elderTreant', 1), ...copies('overgrow', 1), ...copies('seedling', 1),
]; // 28 cards

// The Ash Warden's deck: heavier guards and brutes, a little less card draw.
export const WARDEN_DECK = [
  ...copies('cinderImp', 2), ...copies('ashHound', 2), ...copies('magmaBrute', 2),
  ...copies('phoenixHerald', 1), ...copies('ignite', 2),
  ...copies('mistSprite', 2), ...copies('tideCaller', 2), ...copies('coralGuardian', 2),
  ...copies('leviathanPup', 2), ...copies('healingRain', 1), ...copies('riptide', 1),
  ...copies('brambleCub', 2), ...copies('thornArcher', 1), ...copies('vineStalker', 2),
  ...copies('elderTreant', 2), ...copies('overgrow', 1), ...copies('seedling', 1),
]; // 29 cards

export const KEYWORD_LABEL = {
  guard: 'GUARD', swift: 'SWIFT', lifedrain: 'LIFEDRAIN', insight: 'INSIGHT', spark: 'SPARK',
};
