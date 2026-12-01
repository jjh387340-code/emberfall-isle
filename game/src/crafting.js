// Emberfall Isle — gathering into crafting: recipes, inventory and using items.
// One clear job: the rules that turn raw wood, stone and fibre into survival.
import { ITEMS, RECIPES } from './config.js';

export function emptyInventory() {
  return { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0, bandage: 0, torch: 0, spear: 0 };
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

/** True when the inventory pays for the recipe (costs are not spent here). */
export function canAfford(inv, recipe) {
  return Object.entries(recipe.cost).every(([item, n]) => (inv[item] || 0) >= n);
}

/** What is missing, for the "need 2 more wood" hint. */
export function missingFor(inv, recipe) {
  return Object.entries(recipe.cost)
    .filter(([item, n]) => (inv[item] || 0) < n)
    .map(([item, n]) => `${n - (inv[item] || 0)} ${ITEMS[item].name}`);
}

/** Spend the cost and apply the recipe. Returns a message for the log. */
export function craft(inv, recipe, game) {
  if (!canAfford(inv, recipe)) return { ok: false, msg: `Need ${missingFor(inv, recipe).join(', ')}` };
  if (recipe.needsFire && !game.world.nearFire(game.player.x, game.player.y)) {
    return { ok: false, msg: 'Cooking needs a lit campfire nearby' };
  }
  for (const [item, n] of Object.entries(recipe.cost)) inv[item] -= n;
  if (recipe.build === 'item') {
    if (recipe.id === 'torch') {
      inv.torch = 1;
      game.player.hasTorch = true;
      game.player.torchLit = true;
      return { ok: true, msg: 'Torch crafted — press 4 to raise or lower it' };
    }
    if (recipe.id === 'spear') {
      inv.spear = 1;
      game.player.hasSpear = true;
      return { ok: true, msg: 'Spear crafted — your swings hit much harder now' };
    }
    if (recipe.id === 'bandage') {
      inv.bandage += 1;
      return { ok: true, msg: 'Bandage woven — press 5 to use one' };
    }
  }
  if (recipe.build === 'structure') {
    const x = game.player.x + game.player.facing * 46;
    const y = game.player.y + 30;
    game.world.addStructure(recipe.id, x, y);
    game.score += 30;
    return { ok: true, msg: `${recipe.name} built!` };
  }
  if (recipe.build === 'cook') {
    inv.cooked += 1;
    return { ok: true, msg: 'Meat roasted over the fire — smells like hope' };
  }
  if (recipe.build === 'signal') {
    const site = game.world.signalSite;
    game.world.addStructure('signal', site.x, site.y);
    game.signalBuilt = true;
    game.score += 100;
    return { ok: true, msg: 'SIGNAL FIRE LIT! Survive until the dawn of day 6!' };
  }
  return { ok: false, msg: 'Nothing happened' };
}

/** Eat, drink or heal with a consumable. Returns a message or null. */
export function useItem(inv, item, player) {
  const def = ITEMS[item];
  if (!def) return null;
  if ((inv[item] || 0) <= 0) return null;
  if (item === 'berry' || item === 'cooked' || item === 'meat') {
    if (item === 'meat') {
      player.hunger = Math.min(100, player.hunger + 8);
      player.health = Math.max(0, player.health - 4);
      inv.meat -= 1;
      return 'Raw meat… risky. -4 health, +8 hunger';
    }
    inv[item] -= 1;
    if (def.hunger) player.hunger = Math.min(100, player.hunger + def.hunger);
    if (def.thirst) player.thirst = Math.min(100, player.thirst + def.thirst);
    if (def.health) player.health = Math.min(100, player.health + def.health);
    return `${def.name} eaten — hunger restored`;
  }
  if (item === 'bandage') {
    if (player.health >= 100) return 'Already at full health';
    inv.bandage -= 1;
    player.health = Math.min(100, player.health + 25);
    return 'Bandage applied — +25 health';
  }
  return null;
}
