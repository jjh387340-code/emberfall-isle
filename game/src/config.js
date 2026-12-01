// Emberfall Isle — tuning, recipes and world constants.
// One clear job: every number the rest of the game balances against lives here.
export const GAME_NAME = 'Emberfall Isle';
export const GAME_TAGLINE = 'Survive five days. Light the signal fire. Go home.';

export const WORLD = {
  width: 2600,
  height: 1900,
  seed: 20261130,
  treeCount: 90,
  rockCount: 46,
  bushCount: 34,
  boarCount: 3,
};

export const TIME = {
  /** Seconds of one full day + night. */
  dayLength: 150,
  /** Fraction of the cycle that is daylight (0..1). */
  dayFraction: 0.62,
  /** Days to survive before the rescue dawn. */
  daysToSurvive: 5,
};

export const PLAYER = {
  radius: 16,
  speed: 205,
  sprintMultiplier: 1.35,
  maxHealth: 100,
  maxHunger: 100,
  maxThirst: 100,
  maxWarmth: 100,
  /** Hunger points lost per second. */
  hungerDrain: 0.42,
  /** Thirst points lost per second. */
  thirstDrain: 0.5,
  /** Warmth lost per second at night, away from fire or shelter. */
  nightChill: 1.1,
  /** Warmth gained per second near a lit campfire or inside a shelter. */
  warmGain: 6,
  /** Health lost per second while starving, parched or freezing. */
  exposureDamage: 1.6,
  /** Health regained per second while fed, watered and warm. */
  recoveryRate: 1.2,
  attackRange: 62,
  attackArc: 1.9,
  attackCooldown: 0.42,
  bareDamage: 1,
  spearDamage: 3,
  gatherRange: 78,
};

export const WOLF = {
  radius: 15,
  speed: 148,
  hp: 3,
  damage: 11,
  attackCooldown: 1.1,
  /** Wolves only hunt after dark (and at dawn's edge). */
  spawnAtNight: true,
  maxPack: 4,
};

export const BOAR = {
  radius: 17,
  speed: 120,
  chargeSpeed: 235,
  hp: 4,
  damage: 9,
  meatDrop: 2,
};

export const WEATHER = {
  /** Chance a new day opens with rain. */
  rainChance: 0.35,
  /** Extra warmth drain per second while it rains. */
  rainChill: 0.9,
};

/** Crafting recipes: what a build costs and what it gives. */
export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    desc: 'Light and warmth. Cook meat beside it. Wolves keep their distance.',
    cost: { wood: 5, stone: 3 },
    build: 'structure',
    key: '1',
  },
  {
    id: 'torch',
    name: 'Torch',
    desc: 'A hand of fire. Pushes the night back and keeps you warm.',
    cost: { wood: 2, fiber: 1 },
    build: 'item',
    key: '2',
  },
  {
    id: 'spear',
    name: 'Spear',
    desc: 'Three times the bite of bare hands. Wolves think twice.',
    cost: { wood: 3, stone: 2 },
    build: 'item',
    key: '3',
  },
  {
    id: 'shelter',
    name: 'Shelter',
    desc: 'A lean-to of branches. Sleep off the cold inside it.',
    cost: { wood: 8, fiber: 4 },
    build: 'structure',
    key: '4',
  },
  {
    id: 'bandage',
    name: 'Bandage',
    desc: 'Woven fibre. Press 5 to use: restores 25 health.',
    cost: { fiber: 2 },
    build: 'item',
    key: '5',
  },
  {
    id: 'cooked',
    name: 'Cooked Meat',
    desc: 'Needs a lit campfire nearby. +38 hunger, +8 health.',
    cost: { meat: 1 },
    build: 'cook',
    needsFire: true,
    key: '6',
  },
  {
    id: 'signal',
    name: 'Signal Fire',
    desc: 'THE WAY HOME. 15 wood, 5 stone. Light it before the dawn of day 6.',
    cost: { wood: 15, stone: 5 },
    build: 'signal',
    key: '7',
  },
];

/** Item display names, colours and what eating/drinking them does. */
export const ITEMS = {
  wood: { name: 'Wood', color: '#a4713b' },
  stone: { name: 'Stone', color: '#9aa3ad' },
  fiber: { name: 'Fibre', color: '#c9b458' },
  berry: { name: 'Berries', color: '#d94f70', hunger: 12, thirst: 4 },
  meat: { name: 'Raw Meat', color: '#c96a5a', hunger: 8 },
  cooked: { name: 'Cooked Meat', color: '#e08a4c', hunger: 38, health: 8 },
  bandage: { name: 'Bandage', color: '#e8e0c8', health: 25 },
  torch: { name: 'Torch', color: '#f5a623' },
  spear: { name: 'Spear', color: '#b9c4cc' },
};

export const GATHER = {
  treeWood: 3,
  treeHits: 3,
  rockStone: 3,
  rockHits: 3,
  bushBerries: 3,
  bushFiber: 2,
  bushRegrowSeconds: 60,
};

export const SCORE = {
  daySurvived: 100,
  wolfDrivenOff: 25,
  boarHunted: 40,
  structureBuilt: 30,
};
