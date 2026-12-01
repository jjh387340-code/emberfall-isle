// Emberfall Isle — the island itself: terrain, resources, structures and weather.
// One clear job: own the world state and answer "what is here?" for the rest of the game.
import { GATHER, WORLD } from './config.js';
import { makeNoise, makeRandom } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_POND = 'pond';

const BEACH = 150;
const POND = { x: 0.68, y: 0.34, r: 150 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export class World {
  constructor(seed = WORLD.seed) {
    this.seed = seed;
    this.rand = makeRandom(seed);
    this.noise = makeNoise(seed ^ 0x9e3779b9);
    this.time = 0;
    this.resources = [];
    this.structures = [];
    this.particles = [];
    this.floaters = [];
    this.raining = false;
    this.rainSeed = this.rand.next();
    this.generate();
  }

  generate() {
    const r = this.rand;
    const placed = [];
    const clearOf = (x, y, gap) => placed.every((p) => dist(x, y, p.x, p.y) > gap);
    const scatter = (count, gap, make) => {
      let tries = 0;
      let made = 0;
      while (made < count && tries < count * 40) {
        tries += 1;
        const x = r.range(BEACH, WORLD.width - BEACH);
        const y = r.range(BEACH, WORLD.height - BEACH);
        if (this.isWater(x, y)) continue;
        if (!clearOf(x, y, gap)) continue;
        placed.push({ x, y });
        this.resources.push(make(x, y));
        made += 1;
      }
    };
    scatter(WORLD.treeCount, 62, (x, y) => ({
      kind: KIND_TREE, x, y, hp: GATHER.treeHits, maxHp: GATHER.treeHits,
      sway: r.range(0, Math.PI * 2), size: r.range(0.85, 1.25),
    }));
    scatter(WORLD.rockCount, 70, (x, y) => ({
      kind: KIND_ROCK, x, y, hp: GATHER.rockHits, maxHp: GATHER.rockHits,
      size: r.range(0.8, 1.3), rot: r.range(0, Math.PI * 2),
    }));
    scatter(WORLD.bushCount, 66, (x, y) => ({
      kind: KIND_BUSH, x, y, hp: 1, maxHp: 1, berries: true,
      regrow: 0, size: r.range(0.85, 1.2),
    }));
    // The signal circle: a ring of pale stones on the north beach, where the
    // signal fire must be built.
    this.signalSite = { x: WORLD.width * 0.5, y: BEACH * 0.62 };
    this.campSite = { x: WORLD.width * 0.5, y: WORLD.height * 0.55 };
  }

  /** True when the point is sea (outside the island) or the freshwater pond. */
  isWater(x, y) {
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    const nx = (x - cx) / (WORLD.width / 2);
    const ny = (y - cy) / (WORLD.height / 2);
    const edge = Math.sqrt(nx * nx + ny * ny);
    const wobble = (this.noise(x / 420, y / 420) - 0.5) * 0.22;
    if (edge + wobble > 0.94) return true;
    return dist(x, y, POND.x * WORLD.width, POND.y * WORLD.height) < POND.r;
  }

  isPond(x, y) {
    return dist(x, y, POND.x * WORLD.width, POND.y * WORLD.height) < POND.r + 10;
  }

  /** Sand near the shore, grass inland, dense green where the noise is high. */
  terrainAt(x, y) {
    if (this.isWater(x, y)) return 'water';
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    const edge = Math.hypot((x - cx) / (WORLD.width / 2), (y - cy) / (WORLD.height / 2));
    if (edge > 0.8) return 'sand';
    return this.noise(x / 260, y / 260) > 0.56 ? 'forest' : 'grass';
  }

  nearestResource(x, y, maxDist, kinds) {
    let best = null;
    let bestD = maxDist;
    for (const res of this.resources) {
      if (kinds && !kinds.includes(res.kind)) continue;
      if (res.kind === KIND_BUSH && !res.berries) continue;
      const d = dist(x, y, res.x, res.y);
      if (d < bestD) {
        bestD = d;
        best = res;
      }
    }
    return best;
  }

  /** Hit a resource with the axe: returns what fell, or null. */
  harvest(res, out) {
    if (res.kind === KIND_TREE) {
      res.hp -= 1;
      this.burst(res.x, res.y, '#7ec850', 7);
      if (res.hp <= 0) {
        this.remove(res);
        out.wood = (out.wood || 0) + GATHER.treeWood;
        return { wood: GATHER.treeWood, label: `+${GATHER.treeWood} Wood` };
      }
      out.wood = (out.wood || 0) + 1;
      return { wood: 1, label: '+1 Wood' };
    }
    if (res.kind === KIND_ROCK) {
      res.hp -= 1;
      this.burst(res.x, res.y, '#b9c4cc', 6);
      if (res.hp <= 0) {
        this.remove(res);
        out.stone = (out.stone || 0) + GATHER.rockStone;
        return { stone: GATHER.rockStone, label: `+${GATHER.rockStone} Stone` };
      }
      out.stone = (out.stone || 0) + 1;
      return { stone: 1, label: '+1 Stone' };
    }
    if (res.kind === KIND_BUSH) {
      res.berries = false;
      res.regrow = GATHER.bushRegrowSeconds;
      this.burst(res.x, res.y, '#d94f70', 8);
      out.berry = (out.berry || 0) + GATHER.bushBerries;
      out.fiber = (out.fiber || 0) + GATHER.bushFiber;
      return { berry: GATHER.bushBerries, fiber: GATHER.bushFiber, label: `+${GATHER.bushBerries} Berries  +${GATHER.bushFiber} Fibre` };
    }
    return null;
  }

  remove(res) {
    const i = this.resources.indexOf(res);
    if (i >= 0) this.resources.splice(i, 1);
  }

  addStructure(kind, x, y) {
    const s = { kind, x, y, lit: kind === 'campfire' || kind === 'signal', builtAt: this.time };
    this.structures.push(s);
    if (kind === 'campfire') this.burst(x, y, '#f5a623', 14);
    if (kind === 'signal') this.burst(x, y, '#ff7a3c', 22);
    return s;
  }

  nearestStructure(x, y, maxDist, kinds) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.structures) {
      if (kinds && !kinds.includes(s.kind)) continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  nearFire(x, y) {
    return this.nearestStructure(x, y, 170, ['campfire', 'signal']) !== null;
  }

  inShelter(x, y) {
    return this.nearestStructure(x, y, 90, ['shelter']) !== null;
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = this.rand.range(0, Math.PI * 2);
      const sp = this.rand.range(30, 130);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: this.rand.range(0.35, 0.8), maxLife: 0.8, color, size: this.rand.range(2, 5),
      });
    }
  }

  floater(x, y, text, color = '#ffffff') {
    this.floaters.push({ x, y, text, color, life: 1.1 });
  }

  /** Rain, regrowth, particles and smoke advance with the clock. */
  update(dt, day) {
    this.time += dt;
    if (day !== this.lastDay) {
      this.lastDay = day;
      this.raining = this.rand.next() < 0.35;
      this.rainSeed = this.rand.next();
    }
    for (const res of this.resources) {
      if (res.kind === KIND_BUSH && !res.berries) {
        res.regrow -= dt;
        if (res.regrow <= 0) res.berries = true;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i -= 1) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y -= 34 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
  }
}
