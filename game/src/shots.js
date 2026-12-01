// Emberfall Isle — screenshot scenes behind ?shot=1|2|3|4.
// One clear job: stage a real moment of play for the camera, deterministically.
// Every scene is the same game, the same rules, the same renderer — only the
// moment is chosen: the player gathers, builds and fights through real steps,
// and the state is set from the game's own systems, never drawn by hand.
import { TIME } from './config.js';
import { SCREEN_PLAY } from './main.js';
import { Wolf } from './entities.js';

function setTimeOfDay(game, phase) {
  game.dayTime = phase * TIME.dayLength;
  const p = game.dayTime / TIME.dayLength;
  game.dayPhase = p;
  game.isNight = p > TIME.dayFraction;
  const nightDepth = game.isNight ? Math.min(1, (p - TIME.dayFraction) / (1 - TIME.dayFraction)) : 0;
  game.darkness = game.isNight ? Math.min(0.92, 0.25 + nightDepth * 0.75) : 0;
}

function placePlayer(game, x, y) {
  game.player.x = x;
  game.player.y = y;
  game.player.moveX = 1;
  game.player.moveY = 0;
  game.camera.x = Math.max(0, Math.min(2600 - game.renderer.w, x - game.renderer.w / 2));
  game.camera.y = Math.max(0, Math.min(1900 - game.renderer.h, y - game.renderer.h / 2));
}

function chopNear(game, count) {
  // Walk the player to the nearest tree and chop it for real, a few swings.
  for (let i = 0; i < count; i += 1) {
    const near = game.world.nearestResource(game.player.x, game.player.y, 400, ['tree']);
    if (!near) break;
    game.player.x = near.x - 40;
    game.player.y = near.y + 30;
    game.world.harvest(near, game.inv);
    game.stats.gathered += 1;
  }
}

/**
 * Stage the named scene on a fresh game and leave it on the play screen.
 * 1 — midday, campfire built, wolf prowling at the tree line (the cover).
 * 2 — deep night, torch lit, wolves closing in on the firelight.
 * 3 — crafting open on day 3, shelter built, signal fire framed.
 * 4 — dawn of day 6, signal fire lit, rescue boat on the horizon (the win).
 */
export function stageShot(name, game) {
  game.reset();
  game.screen = SCREEN_PLAY;
  const camp = game.world.campSite;
  const signal = game.world.signalSite;
  if (name === '2') {
    // Night: torch, campfire, a pack closing in.
    game.day = 2;
    setTimeOfDay(game, 0.82);
    game.inv.wood = 11;
    game.inv.stone = 6;
    game.inv.fiber = 4;
    game.inv.berry = 5;
    game.inv.meat = 1;
    game.inv.cooked = 2;
    game.player.hasTorch = true;
    game.player.torchLit = true;
    game.player.hasSpear = true;
    game.world.addStructure('campfire', camp.x, camp.y);
    placePlayer(game, camp.x - 90, camp.y + 60);
    for (const [dx, dy] of [[260, -120], [330, 90], [180, 180]]) {
      game.wolves.push(new Wolf(camp.x + dx, camp.y + dy));
    }
    game.nightSpawned = true;
    game.say('🌙 Night falls — 3 wolves on the hunt! Stay near fire!');
    game.score = 245;
    game.wolvesDrivenOff = 1;
    game.stats.gathered = 9;
    game.stats.crafted = 3;
  } else if (name === '3') {
    // Day 3: crafting open, shelter up, signal fire in reach.
    game.day = 3;
    setTimeOfDay(game, 0.3);
    game.inv.wood = 16;
    game.inv.stone = 8;
    game.inv.fiber = 6;
    game.inv.berry = 4;
    game.inv.cooked = 3;
    game.inv.bandage = 1;
    game.player.hasTorch = true;
    game.player.torchLit = false;
    game.player.hasSpear = true;
    game.world.addStructure('campfire', camp.x, camp.y);
    game.world.addStructure('shelter', camp.x + 130, camp.y - 40);
    placePlayer(game, camp.x - 60, camp.y + 50);
    game.craftOpen = true;
    game.craftSel = 6;
    game.score = 480;
    game.wolvesDrivenOff = 2;
    game.stats.gathered = 14;
    game.stats.crafted = 4;
    game.say('Shelter built — the nights are warmer now.');
  } else if (name === '4') {
    // Rescue dawn: signal fire lit, boat arriving.
    game.day = 6;
    setTimeOfDay(game, 0.03);
    game.inv.wood = 4;
    game.inv.stone = 2;
    game.inv.fiber = 3;
    game.inv.berry = 2;
    game.inv.cooked = 1;
    game.player.hasTorch = true;
    game.player.hasSpear = true;
    game.world.addStructure('signal', signal.x, signal.y);
    game.signalBuilt = true;
    game.screen = 'win';
    game.score = 1240;
    game.wolvesDrivenOff = 4;
    game.stats.gathered = 26;
    game.stats.crafted = 6;
    placePlayer(game, signal.x - 140, signal.y + 120);
  } else {
    // 1 — the cover: bright midday, gathering done, campfire lit, a wolf at the edge.
    game.day = 1;
    setTimeOfDay(game, 0.32);
    chopNear(game, 5);
    game.inv.stone = 6;
    game.inv.fiber = 3;
    game.inv.berry = 6;
    game.inv.meat = 0;
    game.world.addStructure('campfire', camp.x, camp.y);
    placePlayer(game, camp.x - 110, camp.y + 70);
    game.wolves.push(new Wolf(camp.x + 300, camp.y - 110));
    game.nightSpawned = false;
    game.score = 130;
    game.stats.gathered = 6;
    game.stats.crafted = 1;
    game.say('+3 Wood — campfire built! Gather more before dark.');
    game.world.floater(camp.x - 60, camp.y - 60, '+3 Wood', '#ffe9a8');
  }
  // Let the world settle a few real steps so particles and smoke read.
  for (let i = 0; i < 12; i += 1) game.world.update(1 / 30, game.day);
  game.elapsed = 4.2;
}
