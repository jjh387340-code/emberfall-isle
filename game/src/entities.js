// Emberfall Isle — the living things: the survivor, the wolves and the boars.
// One clear job: movement, hunger-driven behaviour and combat for every creature.
import { BOAR, PLAYER, WOLF, WORLD } from './config.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = PLAYER.radius;
    this.facing = 1;
    this.moveX = 0;
    this.moveY = 0;
    this.moving = false;
    this.sprinting = false;
    this.swing = 0;
    this.swingDir = 0;
    this.attackTimer = 0;
    this.hurtTimer = 0;
    this.walkCycle = 0;
    this.health = PLAYER.maxHealth;
    this.hunger = PLAYER.maxHunger;
    this.thirst = PLAYER.maxThirst;
    this.warmth = PLAYER.maxWarmth;
    this.hasSpear = false;
    this.hasTorch = false;
    this.torchLit = false;
  }

  get damage() {
    return this.hasSpear ? PLAYER.spearDamage : PLAYER.bareDamage;
  }

  update(dt, input, world) {
    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    const len = Math.hypot(mx, my);
    this.moving = len > 0;
    this.sprinting = input.sprint && this.moving && this.hunger > 5;
    if (len > 0) {
      mx /= len;
      my /= len;
      this.moveX = mx;
      this.moveY = my;
      if (mx !== 0) this.facing = mx > 0 ? 1 : -1;
      this.walkCycle += dt * (this.sprinting ? 13 : 9);
    }
    const speed = PLAYER.speed * (this.sprinting ? PLAYER.sprintMultiplier : 1);
    const nx = clamp(this.x + mx * speed * dt, 60, WORLD.width - 60);
    const ny = clamp(this.y + my * speed * dt, 60, WORLD.height - 60);
    // The sea and the pond are not walkable; trees are soft obstacles.
    if (!world.isWater(nx, this.y)) this.x = nx;
    if (!world.isWater(this.x, ny)) this.y = ny;
    for (const res of world.resources) {
      if (res.kind !== 'tree') continue;
      const d = dist(this.x, this.y, res.x, res.y);
      if (d < this.radius + 14 && d > 0.01) {
        const push = (this.radius + 14 - d) / d;
        this.x += (this.x - res.x) * push * 0.5;
        this.y += (this.y - res.y) * push * 0.5;
      }
    }
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.swing = Math.max(0, this.swing - dt * 3.2);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
  }

  /** Start a swing; returns true when the attack actually fired. */
  attack() {
    if (this.attackTimer > 0) return false;
    this.attackTimer = PLAYER.attackCooldown;
    this.swing = 1;
    this.swingDir = this.facing;
    return true;
  }

  hurt(amount) {
    if (this.hurtTimer > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.hurtTimer = 0.7;
    return true;
  }
}

export class Wolf {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = WOLF.radius;
    this.hp = WOLF.hp;
    this.maxHp = WOLF.hp;
    this.attackTimer = 0;
    this.hurtTimer = 0;
    this.howlTimer = 2 + Math.random() * 3;
    this.facing = -1;
    this.alive = true;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt, player, world, isNight) {
    if (!this.alive) return;
    const d = dist(this.x, this.y, player.x, player.y);
    this.howlTimer -= dt;
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    // Wolves will not step into a campfire's glow.
    const fire = world.nearestStructure(this.x, this.y, 150, ['campfire', 'signal']);
    let tx = player.x;
    let ty = player.y;
    if (fire && d > 220) {
      tx = this.x + (this.x - fire.x);
      ty = this.y + (this.y - fire.y);
    }
    const dx = tx - this.x;
    const dy = ty - this.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = WOLF.speed * (isNight ? 1 : 0.75);
    // Circle at a wary distance, then lunge.
    const want = d > 90 ? 1 : d < 46 ? -0.4 : 0.25;
    this.x += (dx / len) * speed * want * dt;
    this.y += (dy / len) * speed * want * dt;
    this.x = clamp(this.x, 40, WORLD.width - 40);
    this.y = clamp(this.y, 40, WORLD.height - 40);
    if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
    this.phase += dt * 9;
    if (d < this.radius + player.radius + 8 && this.attackTimer <= 0) {
      this.attackTimer = WOLF.attackCooldown;
      if (player.hurt(WOLF.damage)) return 'bite';
    }
    return null;
  }

  hurt(amount) {
    this.hp -= amount;
    this.hurtTimer = 0.4;
    if (this.hp <= 0) this.alive = false;
    return this.alive;
  }
}

export class Boar {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = BOAR.radius;
    this.hp = BOAR.hp;
    this.maxHp = BOAR.hp;
    this.state = 'graze';
    this.stateTimer = 2 + Math.random() * 3;
    this.dirX = 1;
    this.dirY = 0;
    this.attackTimer = 0;
    this.alive = true;
    this.phase = Math.random() * Math.PI * 2;
  }

  update(dt, player, world) {
    if (!this.alive) return;
    const d = dist(this.x, this.y, player.x, player.y);
    this.stateTimer -= dt;
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.phase += dt * (this.state === 'charge' ? 14 : 5);
    if (this.state === 'graze') {
      if (this.stateTimer <= 0) {
        const a = Math.random() * Math.PI * 2;
        this.dirX = Math.cos(a);
        this.dirY = Math.sin(a);
        this.stateTimer = 2 + Math.random() * 3;
      }
      this.x += this.dirX * 26 * dt;
      this.y += this.dirY * 26 * dt;
      if (d < 150) {
        this.state = 'charge';
        this.stateTimer = 1.4;
      }
    } else if (this.state === 'charge') {
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.x += (dx / len) * BOAR.chargeSpeed * dt;
      this.y += (dy / len) * BOAR.chargeSpeed * dt;
      if (d < this.radius + player.radius + 6 && this.attackTimer <= 0) {
        this.attackTimer = 1.2;
        player.hurt(BOAR.damage);
        this.state = 'graze';
        this.stateTimer = 2;
      } else if (this.stateTimer <= 0) {
        this.state = 'graze';
        this.stateTimer = 2 + Math.random() * 2;
      }
    }
    this.x = clamp(this.x, 50, WORLD.width - 50);
    this.y = clamp(this.y, 50, WORLD.height - 50);
    if (world.isWater(this.x, this.y)) {
      this.x -= this.dirX * 40 * dt;
      this.y -= this.dirY * 40 * dt;
    }
  }

  hurt(amount) {
    this.hp -= amount;
    if (this.hp <= 0) this.alive = false;
    return this.alive;
  }
}
