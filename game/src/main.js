// Emberfall Isle — the game itself: loop, survival simulation, win and lose.
// One clear job: own the game state and advance it one step at a time.
import { BOAR, PLAYER, SCORE, TIME, WOLF, WORLD } from './config.js';
import { AudioSys } from './audio.js';
import { canAfford, craft, emptyInventory, recipeById, useItem } from './crafting.js';
import { Input } from './input.js';
import { Boar, Player, Wolf } from './entities.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_HELP = 'help';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.audio = new AudioSys();
    this.screen = SCREEN_TITLE;
    this.elapsed = 0;
    this.reset();
  }

  reset(seed = WORLD.seed) {
    this.world = new World(seed);
    this.player = new Player(WORLD.width / 2, WORLD.height * 0.55);
    this.inv = emptyInventory();
    this.wolves = [];
    this.boars = [];
    for (let i = 0; i < WORLD.boarCount; i += 1) {
      this.boars.push(new Boar(
        WORLD.width * (0.25 + 0.5 * Math.random()),
        WORLD.height * (0.25 + 0.5 * Math.random()),
      ));
    }
    this.day = 1;
    this.dayTime = 0;
    this.score = 0;
    this.wolvesDrivenOff = 0;
    this.signalBuilt = false;
    this.craftOpen = false;
    this.craftSel = 0;
    this.hint = '';
    this.log = [];
    this.camera = { x: 0, y: 0 };
    this.darkness = 0;
    this.isNight = false;
    this.dayPhase = 0;
    this.gatherTimer = 0;
    this.nightSpawned = false;
    this.dawnAnnounced = false;
    this.stats = { gathered: 0, crafted: 0, kills: 0 };
    this.say('Washed ashore on Emberfall Isle. Gather wood and stone before dark.');
  }

  get dayPhaseValue() {
    return this.dayTime / TIME.dayLength;
  }

  say(text, life = 6) {
    this.log.push({ text, life });
    if (this.log.length > 6) this.log.shift();
  }

  canAffordRecipe(recipe) {
    return canAfford(this.inv, recipe);
  }

  // ---- actions ----
  tryGather() {
    const p = this.player;
    if (this.gatherTimer > 0) return;
    const near = this.world.nearestResource(p.x, p.y, PLAYER.gatherRange);
    if (near) {
      this.gatherTimer = 0.32;
      this.audio.chop();
      const got = this.world.harvest(near, this.inv);
      if (got) {
        this.stats.gathered += 1;
        this.world.floater(near.x, near.y - 30, got.label, '#ffe9a8');
        this.say(got.label);
        this.audio.pickup();
      }
      return;
    }
    if (this.world.isPond(p.x, p.y)) {
      this.gatherTimer = 0.4;
      p.thirst = Math.min(100, p.thirst + 34);
      this.audio.drink();
      this.world.floater(p.x, p.y - 30, '+34 💧 Drank', '#9fd8ff');
      this.say('Cool pond water. Thirst restored.');
      return;
    }
    this.say('Nothing to gather here — find trees, rocks or berry bushes.');
  }

  tryAttack() {
    const p = this.player;
    if (!p.attack()) return;
    this.audio.swing();
    const range = PLAYER.attackRange + 14;
    let hitAnything = false;
    const inArc = (e) => {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.radius) return false;
      const ang = Math.atan2(dy, dx);
      const facing = Math.atan2(p.moveY || 0, p.moveX || 1);
      let diff = Math.abs(ang - facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff < PLAYER.attackArc || d < 40;
    };
    for (const wolf of this.wolves) {
      if (!wolf.alive || !inArc(wolf)) continue;
      hitAnything = true;
      this.audio.hit();
      this.world.burst(wolf.x, wolf.y, '#ff6a5a', 8);
      if (!wolf.hurt(p.damage)) {
        wolf.alive = false;
        this.wolvesDrivenOff += 1;
        this.score += SCORE.wolfDrivenOff;
        this.stats.kills += 1;
        this.say('Wolf driven off! +25');
      } else {
        wolf.x += (wolf.x - p.x) * 0.3;
        wolf.y += (wolf.y - p.y) * 0.3;
      }
    }
    for (const boar of this.boars) {
      if (!boar.alive || !inArc(boar)) continue;
      hitAnything = true;
      this.audio.hit();
      this.world.burst(boar.x, boar.y, '#ff6a5a', 8);
      if (!boar.hurt(p.damage)) {
        boar.alive = false;
        this.inv.meat += BOAR.meatDrop;
        this.score += SCORE.boarHunted;
        this.stats.kills += 1;
        this.world.floater(boar.x, boar.y - 30, `+${BOAR.meatDrop} Raw Meat`, '#ffb59a');
        this.say(`Boar hunted! +${BOAR.meatDrop} raw meat — cook it at a campfire.`);
      }
    }
    if (!hitAnything) {
      // Swinging at a tree or rock gathers from it too.
      const near = this.world.nearestResource(p.x, p.y, PLAYER.gatherRange);
      if (near) this.tryGather();
    }
  }

  tryCraftKey(n) {
    const recipe = recipeById(
      ['campfire', 'torch', 'spear', 'shelter', 'bandage', 'cooked', 'signal'][n - 1],
    );
    if (!recipe) return;
    const res = craft(this.inv, recipe, this);
    this.say(res.msg);
    if (res.ok) {
      this.stats.crafted += 1;
      this.audio.craft();
      if (recipe.id === 'campfire' || recipe.id === 'shelter') this.score += SCORE.structureBuilt;
    }
  }

  // ---- simulation ----
  step(dt) {
    const p = this.player;
    this.elapsed += dt;
    this.dayTime += dt;
    if (this.dayTime >= TIME.dayLength) {
      this.dayTime -= TIME.dayLength;
      this.day += 1;
      this.nightSpawned = false;
      this.dawnAnnounced = false;
      this.score += SCORE.daySurvived;
      this.audio.dawn();
      if (this.day > TIME.daysToSurvive && this.signalBuilt) {
        this.winGame();
        return;
      }
      if (this.day > TIME.daysToSurvive) {
        this.say('Dawn of day 6 — but no signal fire! Build it on the stone ring, north beach.');
      } else {
        this.say(`Day ${this.day} dawns. ${TIME.daysToSurvive - this.day + 1} day(s) to the rescue dawn.`);
      }
    }
    const phase = this.dayTime / TIME.dayLength;
    this.dayPhase = phase;
    this.isNight = phase > TIME.dayFraction;
    const nightDepth = this.isNight
      ? clamp((phase - TIME.dayFraction) / (1 - TIME.dayFraction), 0, 1)
      : 0;
    this.darkness = this.isNight
      ? clamp(0.3 + nightDepth * 0.7, 0, 1) * 0.92
      : 0;
    if (this.isNight && !this.nightSpawned) {
      this.nightSpawned = true;
      this.spawnNightPack();
    }
    if (this.isNight && this.wolves.length === 0 && this.dayTime < TIME.dayLength - 20) {
      this.spawnNightPack();
    }

    // Survival drains.
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt * (p.sprinting ? 1.5 : 1));
    p.thirst = Math.max(0, p.thirst - PLAYER.thirstDrain * dt);
    const nearFire = this.world.nearFire(p.x, p.y);
    const sheltered = this.world.inShelter(p.x, p.y);
    const torchWarm = p.hasTorch && p.torchLit;
    if (this.isNight || this.world.raining) {
      let chill = this.isNight ? PLAYER.nightChill : 0;
      if (this.world.raining) chill += 0.9;
      if (nearFire || sheltered) {
        p.warmth = Math.min(100, p.warmth + PLAYER.warmGain * dt);
      } else if (torchWarm) {
        p.warmth = Math.max(0, p.warmth - chill * 0.25 * dt);
      } else {
        p.warmth = Math.max(0, p.warmth - chill * dt);
      }
    } else {
      p.warmth = Math.min(100, p.warmth + 2.5 * dt);
    }
    if (p.hunger <= 0 || p.thirst <= 0 || p.warmth <= 0) {
      p.health = Math.max(0, p.health - PLAYER.exposureDamage * dt);
      if (p.hunger <= 0 && !this.starveWarned) {
        this.starveWarned = true;
        this.say('⚠ Starving! Eat berries or meat — health is falling.');
      }
      if (p.thirst <= 0 && !this.thirstWarned) {
        this.thirstWarned = true;
        this.say('⚠ Parched! Drink at the pond — health is falling.');
      }
      if (p.warmth <= 0 && !this.coldWarned) {
        this.coldWarned = true;
        this.say('⚠ Freezing! Get to a fire or shelter — health is falling.');
      }
    } else {
      this.starveWarned = false;
      this.thirstWarned = false;
      this.coldWarned = false;
      p.health = Math.min(100, p.health + PLAYER.recoveryRate * dt);
    }
    if (p.health <= 0) {
      this.loseGame();
      return;
    }

    this.gatherTimer = Math.max(0, this.gatherTimer - dt);
    p.update(dt, this.input, this.world);
    for (const wolf of this.wolves) {
      const ev = wolf.update(dt, p, this.world, this.isNight);
      if (ev === 'bite') {
        this.audio.hurt();
        this.say('A wolf bit you! Get to the firelight!');
      }
      if (wolf.howlTimer <= 0) {
        wolf.howlTimer = 6 + Math.random() * 5;
        this.audio.howl();
      }
    }
    this.wolves = this.wolves.filter((w) => w.alive);
    for (const boar of this.boars) boar.update(dt, p, this.world);
    this.boars = this.boars.filter((b) => b.alive);
    this.world.update(dt, this.day);

    // Camera follows the player, clamped to the island.
    const vw = this.renderer.w;
    const vh = this.renderer.h;
    this.camera.x = clamp(p.x - vw / 2, 0, WORLD.width - vw);
    this.camera.y = clamp(p.y - vh / 2, 0, WORLD.height - vh);

    // Context hint: what E does right here.
    const near = this.world.nearestResource(p.x, p.y, PLAYER.gatherRange);
    if (near) {
      this.hint = near.kind === 'tree'
        ? 'E — Chop tree'
        : near.kind === 'rock'
          ? 'E — Mine stone'
          : 'E — Pick berries & fibre';
    } else if (this.world.isPond(p.x, p.y)) {
      this.hint = 'E — Drink from the pond';
    } else if (this.isNight && this.wolves.length > 0) {
      this.hint = 'Wolves! Space to fight — firelight keeps them back';
    } else {
      this.hint = '';
    }
    for (const entry of this.log) entry.life -= dt;
    this.log = this.log.filter((e) => e.life > 0);
  }

  spawnNightPack() {
    const p = this.player;
    const count = Math.min(WOLF.maxPack, 1 + Math.floor(this.day / 2));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const d = 520 + Math.random() * 260;
      const x = clamp(p.x + Math.cos(a) * d, 80, WORLD.width - 80);
      const y = clamp(p.y + Math.sin(a) * d, 80, WORLD.height - 80);
      this.wolves.push(new Wolf(x, y));
    }
    this.audio.howl();
    this.say(`🌙 Night falls — ${count} ${count === 1 ? 'wolf' : 'wolves'} on the hunt! Stay near fire!`);
  }

  winGame() {
    this.screen = SCREEN_WIN;
    this.score += 500;
    this.audio.win();
  }

  loseGame() {
    this.screen = SCREEN_OVER;
    this.audio.lose();
  }

  // ---- input routing ----
  handleInput() {
    const k = this.input;
    if (this.screen === SCREEN_TITLE) {
      if (k.wasPressed('enter') || k.wasPressed(' ') || k.mouseClicked) {
        this.audio.unlock();
        this.screen = SCREEN_PLAY;
        this.say('Day 1 — gather wood and stone, build a campfire before dark.');
      }
      return;
    }
    if (this.screen === SCREEN_OVER || this.screen === SCREEN_WIN) {
      if (k.wasPressed('r') || k.wasPressed('enter') || k.mouseClicked) {
        this.reset();
        this.screen = SCREEN_PLAY;
      }
      return;
    }
    if (k.wasPressed('p') || k.wasPressed('escape')) {
      if (this.screen === SCREEN_PLAY) this.screen = SCREEN_PAUSE;
      else if (this.screen === SCREEN_PAUSE) this.screen = SCREEN_PLAY;
      else if (this.screen === SCREEN_HELP) this.screen = SCREEN_PLAY;
    }
    if (this.screen === SCREEN_PAUSE) return;
    if (k.wasPressed('h')) {
      this.screen = this.screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      return;
    }
    if (this.screen === SCREEN_HELP) return;
    if (k.wasPressed('m')) {
      this.audio.unlock();
      this.say(this.audio.toggleMute() ? 'Sound muted' : 'Sound on');
    }
    if (k.wasPressed('c')) {
      this.craftOpen = !this.craftOpen;
      this.audio.unlock();
    }
    if (this.craftOpen) {
      if (k.wasPressed('arrowup') || k.wasPressed('w')) this.craftSel = (this.craftSel + 6) % 7;
      if (k.wasPressed('arrowdown') || k.wasPressed('s')) this.craftSel = (this.craftSel + 1) % 7;
      if (k.wasPressed('enter')) {
        this.tryCraftKey(this.craftSel + 1);
      }
      for (let n = 1; n <= 7; n += 1) {
        if (k.wasPressed(String(n))) this.tryCraftKey(n);
      }
      if (k.mouseClicked) this.tryCraftKey(this.craftSel + 1);
      return;
    }
    if (k.wasPressed('e')) this.tryGather();
    if (k.wasPressed(' ') || k.mouseClicked) this.tryAttack();
    if (k.wasPressed('1')) {
      const m = useItem(this.inv, 'berry', this.player);
      if (m) { this.say(m); this.audio.eat(); }
    }
    if (k.wasPressed('2')) {
      const m = useItem(this.inv, 'cooked', this.player);
      if (m) { this.say(m); this.audio.eat(); }
    }
    if (k.wasPressed('5')) {
      const m = useItem(this.inv, 'bandage', this.player);
      if (m) { this.say(m); this.audio.eat(); }
    }
    if (k.wasPressed('4') && this.player.hasTorch) {
      this.player.torchLit = !this.player.torchLit;
      this.say(this.player.torchLit ? 'Torch raised' : 'Torch lowered');
    }
  }

  // ---- frame ----
  frame(dt) {
    this.handleInput();
    if (this.screen === SCREEN_PLAY && !this.craftOpen) this.step(Math.min(dt, 0.05));
    else if (this.screen === SCREEN_PLAY && this.craftOpen) this.elapsed += dt;
    else this.elapsed += dt * 0.2;
    this.render();
    this.input.endFrame();
  }

  render() {
    const r = this.renderer;
    const { ctx } = r;
    ctx.save();
    if (this.screen === SCREEN_TITLE) {
      r.drawTitle(this);
      ctx.restore();
      return;
    }
    ctx.translate(-this.camera.x, -this.camera.y);
    r.drawWorld(this);
    r.drawLighting(this);
    ctx.restore();
    r.drawSky(this);
    if (this.screen !== SCREEN_OVER && this.screen !== SCREEN_WIN) r.drawHUD(this);
    if (this.screen === SCREEN_HELP) r.drawHelp(this);
    if (this.screen === SCREEN_PAUSE) {
      r.overlay('Paused', [
        'The island waits. Your fire does not — it keeps burning.',
        '',
        'P or Esc to keep playing · H for help · R on the end screens to start over',
      ]);
    }
    if (this.screen === SCREEN_OVER) {
      r.overlay('💀  The island keeps you', [
        `You survived ${this.day - 1} day${this.day - 1 === 1 ? '' : 's'} and scored ${this.score} points.`,
        `Gathered ${this.stats.gathered} times · crafted ${this.stats.crafted} things · drove off ${this.wolvesDrivenOff} wolves.`,
        '',
        'Press R to wash ashore again',
      ], '#ff6a5a');
    }
    if (this.screen === SCREEN_WIN) {
      r.overlay('🚢  RESCUED!', [
        'The signal fire caught the eye of a passing boat.',
        `Five days on Emberfall Isle — and you are going home. Score: ${this.score}`,
        `Gathered ${this.stats.gathered} times · crafted ${this.stats.crafted} things · drove off ${this.wolvesDrivenOff} wolves.`,
        '',
        'Press R to play again',
      ], '#8be28b', 0.55);
    }
  }
}

// ---- boot ----
const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__emberfall = game;

function fit() {
  const w = Math.min(window.innerWidth, 1600);
  const h = Math.min(window.innerHeight, 1000);
  game.renderer.resize(w, h);
}
window.addEventListener('resize', fit);
fit();

// Screenshot staging: ?shot=1|2|3|4 renders a real, deterministic moment of play.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot, game);
  game.render();
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    game.frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
