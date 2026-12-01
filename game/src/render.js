// Emberfall Isle — everything the eye sees: terrain, creatures, light and HUD.
// One clear job: draw the game state; it never changes the state it draws.
import { GAME_NAME, ITEMS, RECIPES, TIME } from './config.js';
import { KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';

const BAR_W = 190;
const BAR_H = 13;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280;
    this.h = 800;
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  // ---- world ----
  /** Soft terrain: pre-rendered once per island into a small canvas, then drawn
   * scaled up with smoothing, so biome edges melt instead of tiling. */
  terrainCacheFor(world) {
    if (this.terrainCache && this.terrainCacheWorld === world) return this.terrainCache;
    const cw = 260;
    const ch = 190;
    const off = document.createElement('canvas');
    off.width = cw;
    off.height = ch;
    const octx = off.getContext('2d');
    const colors = { water: '#2f6f8f', sand: '#d9c184', forest: '#4a7a3a', grass: '#69a04b' };
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        octx.fillStyle = colors[world.terrainAt(x * 10 + 5, y * 10 + 5)];
        octx.fillRect(x, y, 1, 1);
      }
    }
    this.terrainCache = off;
    this.terrainCacheWorld = world;
    return off;
  }

  drawWorld(game) {
    const { ctx } = this;
    const { world, camera } = game;
    const view = { x0: camera.x - 40, y0: camera.y - 40, x1: camera.x + this.w + 40, y1: camera.y + this.h + 40 };
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.terrainCacheFor(world), 0, 0, 2600, 1900);
    // Sparse grass tufts, placed by a fixed hash of the tile so they never move.
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    const tile = 130;
    for (let ty = Math.max(0, Math.floor(view.y0 / tile)); ty * tile < Math.min(1900, view.y1); ty += 1) {
      for (let tx = Math.max(0, Math.floor(view.x0 / tile)); tx * tile < Math.min(2600, view.x1); tx += 1) {
        const t = world.terrainAt(tx * tile + tile / 2, ty * tile + tile / 2);
        if (t !== 'grass' && t !== 'forest') continue;
        for (let i = 0; i < 3; i += 1) {
          const gx = tx * tile + ((tx * 37 + ty * 91 + i * 53) % tile);
          const gy = ty * tile + ((tx * 17 + ty * 61 + i * 29) % tile);
          ctx.fillRect(gx, gy, 5, 2);
        }
      }
    }
    // Pond shimmer.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(0.68 * 2600, 0.34 * 1900, 150, 150, 0, 0, Math.PI * 2);
    ctx.fill();
    // Signal site ring.
    const s = world.signalSite;
    ctx.strokeStyle = 'rgba(240,235,220,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8e0c8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL SITE', s.x, s.y - 56);
    this.drawStructures(game);
    this.drawResources(game, view);
    this.drawCreatures(game);
    this.drawParticles(game);
    ctx.restore();
  }

  drawStructures(game) {
    const { ctx } = this;
    for (const st of game.world.structures) {
      if (st.kind === 'campfire' || st.kind === 'signal') {
        const big = st.kind === 'signal';
        ctx.fillStyle = '#6e6a63';
        ctx.beginPath();
        ctx.arc(st.x, st.y + 8, big ? 30 : 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a8580';
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(st.x + Math.cos(a) * (big ? 22 : 14), st.y + 6 + Math.sin(a) * 8, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Flame: three flickering tongues.
        const t = game.elapsed * 9;
        const flames = big
          ? [[0, 44, '#ff9a3c'], [-14, 32, '#ffb347'], [14, 30, '#ff6a2c']]
          : [[0, 30, '#ff9a3c'], [-9, 20, '#ffb347'], [9, 18, '#ff6a2c']];
        for (const [dx, h, col] of flames) {
          const wob = Math.sin(t + dx) * 3;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(st.x + dx + wob - 7, st.y + 6);
          ctx.quadraticCurveTo(st.x + dx + wob - 4, st.y - h, st.x + dx + wob, st.y - h - 10);
          ctx.quadraticCurveTo(st.x + dx + wob + 4, st.y - h, st.x + dx + wob + 7, st.y + 6);
          ctx.closePath();
          ctx.fill();
        }
        // Signal smoke column.
        if (big) {
          for (let i = 0; i < 6; i += 1) {
            const p = ((game.elapsed * 0.25 + i / 6) % 1);
            ctx.fillStyle = `rgba(235,235,230,${0.5 * (1 - p)})`;
            ctx.beginPath();
            ctx.arc(st.x + Math.sin(p * 9 + i) * 14 - p * 26, st.y - 70 - p * 190, 12 + p * 22, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (st.kind === 'shelter') {
        ctx.fillStyle = '#8a5a2e';
        ctx.beginPath();
        ctx.moveTo(st.x - 42, st.y + 18);
        ctx.lineTo(st.x, st.y - 34);
        ctx.lineTo(st.x + 42, st.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#6d4522';
        ctx.beginPath();
        ctx.moveTo(st.x - 26, st.y + 18);
        ctx.lineTo(st.x, st.y - 18);
        ctx.lineTo(st.x + 26, st.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#3d2c17';
        ctx.beginPath();
        ctx.moveTo(st.x - 13, st.y + 18);
        ctx.lineTo(st.x, st.y - 4);
        ctx.lineTo(st.x + 13, st.y + 18);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawResources(game, view) {
    const { ctx } = this;
    for (const res of game.world.resources) {
      if (res.x < view.x0 || res.x > view.x1 || res.y < view.y0 || res.y > view.y1) continue;
      if (res.kind === KIND_TREE) {
        const sway = Math.sin(game.elapsed * 1.2 + res.sway) * 3;
        ctx.fillStyle = '#6d4a26';
        ctx.fillRect(res.x - 5, res.y - 6, 10, 34);
        ctx.fillStyle = res.hp < res.maxHp ? '#5da244' : '#3f8f3a';
        ctx.beginPath();
        ctx.moveTo(res.x + sway - 26, res.y - 4);
        ctx.lineTo(res.x + sway, res.y - 62 * res.size);
        ctx.lineTo(res.x + sway + 26, res.y - 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#57a04e';
        ctx.beginPath();
        ctx.moveTo(res.x + sway - 18, res.y - 26);
        ctx.lineTo(res.x + sway, res.y - 74 * res.size);
        ctx.lineTo(res.x + sway + 18, res.y - 26);
        ctx.closePath();
        ctx.fill();
        if (res.hp < res.maxHp) this.drawHpBar(res.x, res.y - 84, 34, res.hp / res.maxHp);
      } else if (res.kind === KIND_ROCK) {
        ctx.save();
        ctx.translate(res.x, res.y);
        ctx.rotate(res.rot);
        ctx.fillStyle = '#8d97a1';
        ctx.beginPath();
        ctx.moveTo(-20, 8);
        ctx.lineTo(-12, -16);
        ctx.lineTo(10, -20);
        ctx.lineTo(22, 2);
        ctx.lineTo(12, 12);
        ctx.lineTo(-10, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#aab4be';
        ctx.beginPath();
        ctx.moveTo(-12, -14);
        ctx.lineTo(8, -18);
        ctx.lineTo(14, -4);
        ctx.lineTo(-4, -6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (res.hp < res.maxHp) this.drawHpBar(res.x, res.y - 30, 34, res.hp / res.maxHp);
      } else if (res.kind === KIND_BUSH) {
        ctx.fillStyle = res.berries ? '#2f7a33' : '#5a7a4a';
        ctx.beginPath();
        ctx.arc(res.x - 12, res.y, 14 * res.size, 0, Math.PI * 2);
        ctx.arc(res.x + 12, res.y, 14 * res.size, 0, Math.PI * 2);
        ctx.arc(res.x, res.y - 10, 15 * res.size, 0, Math.PI * 2);
        ctx.fill();
        if (res.berries) {
          ctx.fillStyle = '#d94f70';
          for (const [dx, dy] of [[-10, -4], [8, -12], [12, 2], [-2, 4]]) {
            ctx.beginPath();
            ctx.arc(res.x + dx, res.y + dy, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  drawHpBar(x, y, w, frac) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#7ec850';
    ctx.fillRect(x - w / 2, y, w * clamp(frac, 0, 1), 4);
  }

  drawCreatures(game) {
    const { ctx } = this;
    for (const boar of game.boars) {
      if (!boar.alive) continue;
      const bob = Math.sin(boar.phase) * 2;
      ctx.fillStyle = '#6b4a35';
      ctx.beginPath();
      ctx.ellipse(boar.x, boar.y + bob, 24, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(boar.x + 20, boar.y - 4 + bob, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6a4a';
      ctx.beginPath();
      ctx.moveTo(boar.x + 26, boar.y - 12 + bob);
      ctx.lineTo(boar.x + 30, boar.y - 20 + bob);
      ctx.lineTo(boar.x + 32, boar.y - 10 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2b1d12';
      ctx.beginPath();
      ctx.arc(boar.x + 24, boar.y - 6 + bob, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8e0c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(boar.x + 28, boar.y + 2 + bob);
      ctx.quadraticCurveTo(boar.x + 34, boar.y + 6 + bob, boar.x + 30, boar.y + 10 + bob);
      ctx.stroke();
      if (boar.hp < boar.maxHp) this.drawHpBar(boar.x, boar.y - 26, 36, boar.hp / boar.maxHp);
    }
    for (const wolf of game.wolves) {
      if (!wolf.alive) continue;
      const run = Math.sin(wolf.phase) * 3;
      const dir = wolf.facing;
      ctx.fillStyle = '#5a5f6b';
      ctx.beginPath();
      ctx.ellipse(wolf.x, wolf.y, 24, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(wolf.x + 20 * dir, wolf.y - 8, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(wolf.x + 14 * dir, wolf.y - 16);
      ctx.lineTo(wolf.x + 18 * dir, wolf.y - 26);
      ctx.lineTo(wolf.x + 22 * dir, wolf.y - 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3c4048';
      ctx.beginPath();
      ctx.moveTo(wolf.x - 22, wolf.y - 4);
      ctx.lineTo(wolf.x - 34, wolf.y - 12 + run);
      ctx.lineTo(wolf.x - 30, wolf.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff5a4e';
      ctx.beginPath();
      ctx.arc(wolf.x + 23 * dir, wolf.y - 10, 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (wolf.hp < wolf.maxHp) this.drawHpBar(wolf.x, wolf.y - 32, 36, wolf.hp / wolf.maxHp);
    }
    // The survivor.
    const p = game.player;
    const bob = p.moving ? Math.abs(Math.sin(p.walkCycle)) * 3 : 0;
    const blink = p.hurtTimer > 0 && Math.floor(game.elapsed * 14) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    const legSwing = p.moving ? Math.sin(p.walkCycle) * 7 : 0;
    ctx.strokeStyle = '#2e3a55';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y + 4);
    ctx.lineTo(p.x - 4 + legSwing, p.y + 16);
    ctx.moveTo(p.x + 4, p.y + 4);
    ctx.lineTo(p.x + 4 - legSwing, p.y + 16);
    ctx.stroke();
    // Body: rust-red jacket.
    ctx.fillStyle = '#c94f38';
    roundRect(ctx, p.x - 11, p.y - 14 + bob * 0.4, 22, 20, 7);
    ctx.fill();
    // Arms; one holds the axe or spear.
    ctx.strokeStyle = '#c94f38';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x - 10, p.y - 8);
    ctx.lineTo(p.x - 15, p.y + 2);
    ctx.moveTo(p.x + 10, p.y - 8);
    ctx.lineTo(p.x + 15, p.y + 2);
    ctx.stroke();
    // Head with hair and a headlamp glow at night.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 22 + bob * 0.4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 25 + bob * 0.4, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d1a16';
    ctx.beginPath();
    ctx.arc(p.x + p.facing * 4, p.y - 22 + bob * 0.4, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // Tool in hand.
    const handX = p.x + 15;
    const handY = p.y + 2 + bob * 0.4;
    if (p.hasSpear) {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 14);
      ctx.lineTo(handX + p.facing * 6, handY - 26);
      ctx.stroke();
      ctx.fillStyle = '#cfd6dd';
      ctx.beginPath();
      ctx.moveTo(handX + p.facing * 6, handY - 26);
      ctx.lineTo(handX + p.facing * 12, handY - 18);
      ctx.lineTo(handX + p.facing * 2, handY - 16);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX, handY - 12);
      ctx.lineTo(handX, handY + 8);
      ctx.stroke();
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.arc(handX + 2, handY - 13, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Swing arc.
    if (p.swing > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${p.swing * 0.85})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6, 44, p.swingDir > 0 ? -1.2 : Math.PI - 1.2, p.swingDir > 0 ? 1.2 : Math.PI + 1.2);
      ctx.stroke();
    }
    // Torch glow in hand.
    if (p.hasTorch && p.torchLit) {
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(p.x - 15, p.y - 6, 4 + Math.sin(game.elapsed * 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Floating pickup text.
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of game.world.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(game) {
    const { ctx } = this;
    for (const p of game.world.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    // Rain.
    if (game.world.raining) {
      ctx.strokeStyle = 'rgba(180,200,220,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 90; i += 1) {
        const rx = ((i * 137 + game.elapsed * 900) % (this.w + 40)) + game.camera.x - 20;
        const ry = ((i * 211 + game.elapsed * 1400) % (this.h + 40)) + game.camera.y - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 14);
      }
      ctx.stroke();
    }
  }

  // ---- light & sky ----
  drawLighting(game) {
    const { ctx } = this;
    const darkness = game.darkness;
    if (darkness <= 0.02) return;
    ctx.save();
    ctx.fillStyle = `rgba(8,12,34,${darkness * 0.82})`;
    ctx.fillRect(game.camera.x, game.camera.y, this.w, this.h);
    // Warm pools of light, added over the dark: fires, the torch, the player.
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, strength) => {
      const g = ctx.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, `rgba(255,176,84,${strength})`);
      g.addColorStop(0.55, `rgba(255,140,60,${strength * 0.45})`);
      g.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const st of game.world.structures) {
      if (st.kind === 'campfire') glow(st.x, st.y, 210, 0.5);
      if (st.kind === 'signal') glow(st.x, st.y, 300, 0.6);
    }
    if (game.player.hasTorch && game.player.torchLit) glow(game.player.x, game.player.y, 150, 0.45);
    glow(game.player.x, game.player.y, 70, 0.22);
    ctx.restore();
  }

  drawSky(game) {
    const { ctx } = this;
    // Sun / moon dial drawn on the world layer top edge is skipped; the HUD
    // clock carries the time. This paints the vignette and hurt flash.
    const v = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.45, this.w / 2, this.h / 2, this.h * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, this.w, this.h);
    if (game.player.hurtTimer > 0.25) {
      ctx.fillStyle = `rgba(200,30,20,${(game.player.hurtTimer - 0.25) * 0.5})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  // ---- HUD ----
  bar(x, y, w, h, frac, color, label, icon) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = '#222a33';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${icon} ${label}`, x + 6, y + h - 3);
  }

  drawHUD(game) {
    const { ctx } = this;
    const p = game.player;
    ctx.save();
    ctx.translate(0, 0);
    // Top-left stat block.
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    roundRect(ctx, 12, 12, 216, 108, 10);
    ctx.fill();
    this.bar(22, 22, BAR_W, BAR_H, p.health / 100, '#e5484d', `${Math.ceil(p.health)}`, '♥');
    this.bar(22, 42, BAR_W, BAR_H, p.hunger / 100, '#f5a623', `${Math.ceil(p.hunger)}`, '🍖');
    this.bar(22, 62, BAR_W, BAR_H, p.thirst / 100, '#3fa7d6', `${Math.ceil(p.thirst)}`, '💧');
    this.bar(22, 82, BAR_W, BAR_H, p.warmth / 100, '#ff7a3c', `${Math.ceil(p.warmth)}`, '🔥');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HEALTH   HUNGER   THIRST   WARMTH', 22, 116);
    // Day + clock, top centre.
    const day = game.day;
    const phase = game.dayPhase;
    const isNight = game.isNight;
    const clockW = 300;
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    roundRect(ctx, this.w / 2 - clockW / 2, 12, clockW, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${day}  ${isNight ? '🌙 NIGHT' : '☀️ DAY'}${game.world.raining ? '  🌧 RAIN' : ''}`, this.w / 2, 34);
    // Clock arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(this.w / 2 - 120, 52);
    ctx.lineTo(this.w / 2 + 120, 52);
    ctx.stroke();
    ctx.strokeStyle = isNight ? '#9db8ff' : '#ffd166';
    ctx.beginPath();
    ctx.moveTo(this.w / 2 - 120, 52);
    ctx.lineTo(this.w / 2 - 120 + 240 * phase, 52);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(this.w / 2 - 120 + 240 * phase, 52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(isNight ? 'wolves hunt now — stay near fire' : 'gather before dark', this.w / 2, 78);
    // Objective, under the clock.
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    const obj = game.signalBuilt
      ? '✓ Signal fire lit — survive to the dawn of day 6!'
      : `Objective: build the Signal Fire (${game.inv.wood}/15 wood, ${game.inv.stone}/5 stone)`;
    ctx.font = 'bold 13px system-ui, sans-serif';
    const ow = ctx.measureText(obj).width + 24;
    roundRect(ctx, this.w / 2 - ow / 2, 84, ow, 26, 8);
    ctx.fill();
    ctx.fillStyle = game.signalBuilt ? '#8be28b' : '#ffd166';
    ctx.fillText(obj, this.w / 2, 102);
    // Score, top right.
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    roundRect(ctx, this.w - 172, 12, 160, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Score  ${game.score}`, this.w - 26, 34);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`Wolves driven off: ${game.wolvesDrivenOff}`, this.w - 26, 52);
    // Minimap.
    this.drawMinimap(game);
    // Inventory hotbar, bottom centre.
    this.drawHotbar(game);
    // Context hint.
    if (game.hint) {
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const hw = ctx.measureText(game.hint).width + 28;
      ctx.fillStyle = 'rgba(10,14,20,0.7)';
      roundRect(ctx, this.w / 2 - hw / 2, this.h - 156, hw, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(game.hint, this.w / 2, this.h - 136);
    }
    // Toast log, bottom left.
    ctx.textAlign = 'left';
    ctx.font = '13px system-ui, sans-serif';
    let ty = this.h - 24;
    for (let i = game.log.length - 1; i >= 0; i -= 1) {
      const entry = game.log[i];
      ctx.globalAlpha = clamp(entry.life, 0, 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(entry.text, 16, ty);
      ty -= 20;
      if (ty < this.h - 120) break;
    }
    ctx.globalAlpha = 1;
    // Crafting panel.
    if (game.craftOpen) this.drawCraftPanel(game);
    ctx.restore();
  }

  drawMinimap(game) {
    const { ctx } = this;
    const mw = 150;
    const mh = 110;
    const mx = this.w - mw - 14;
    const my = 76;
    const sx = mw / 2600;
    const sy = mh / 1900;
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    roundRect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 8);
    ctx.fill();
    ctx.fillStyle = '#69a04b';
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = '#d9c184';
    ctx.fillRect(mx, my, mw, 6);
    ctx.fillRect(mx, my + mh - 6, mw, 6);
    ctx.fillRect(mx, my, 6, mh);
    ctx.fillRect(mx + mw - 6, my, 6, mh);
    ctx.fillStyle = '#2f6f8f';
    ctx.beginPath();
    ctx.arc(mx + 0.68 * mw, my + 0.34 * mh, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a3c';
    for (const st of game.world.structures) {
      ctx.fillRect(mx + st.x * sx - 2, my + st.y * sy - 2, 5, 5);
    }
    ctx.fillStyle = '#ff5a4e';
    for (const w of game.wolves) {
      if (w.alive) ctx.fillRect(mx + w.x * sx - 2, my + w.y * sy - 2, 4, 4);
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(mx + game.player.x * sx, my + game.player.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx + game.player.x * sx, my + game.player.y * sy, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHotbar(game) {
    const { ctx } = this;
    const slots = [
      ['wood', '🪵'], ['stone', '🪨'], ['fiber', '🌾'], ['berry', '🫐'],
      ['meat', '🥩'], ['cooked', '🍗'], ['bandage', '🩹'],
    ];
    const size = 52;
    const gap = 6;
    const total = slots.length * (size + gap) - gap;
    let x = this.w / 2 - total / 2;
    const y = this.h - 96;
    // Gear line sits above the slots now, so nothing is clipped at the edge.
    ctx.textAlign = 'center';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const gear = [
      game.player.hasSpear ? '🗡 Spear ready' : '🗡 No spear — craft one (C)',
      game.player.hasTorch ? (game.player.torchLit ? '🔥 Torch lit (4)' : '🔥 Torch (4)') : '🔥 No torch — craft one (C)',
    ].join('   •   ');
    ctx.fillText(gear, this.w / 2, y - 10);
    ctx.font = 'bold 12px system-ui, sans-serif';
    slots.forEach(([item, icon], i) => {
      ctx.fillStyle = 'rgba(10,14,20,0.72)';
      roundRect(ctx, x, y, size, size, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(icon, x + size / 2, y + 26);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(String(game.inv[item] || 0), x + size / 2, y + 46);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(ITEMS[item].name, x + size / 2, y + size + 12);
      if (item === 'berry' || item === 'cooked' || item === 'bandage') {
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(i === 3 ? '1' : i === 5 ? '2' : '5', x + 4, y + 12);
      }
      x += size + gap;
    });
  }

  drawCraftPanel(game) {
    const { ctx } = this;
    const pw = 520;
    const ph = 44 + RECIPES.length * 52 + 26;
    const px = this.w / 2 - pw / 2;
    const py = this.h / 2 - ph / 2;
    ctx.fillStyle = 'rgba(8,10,16,0.88)';
    roundRect(ctx, px, py, pw, ph, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('🔨 Crafting  —  press 1–7 or click, C to close', px + 18, py + 28);
    RECIPES.forEach((r, i) => {
      const y = py + 44 + i * 52;
      const afford = game.canAffordRecipe(r);
      ctx.fillStyle = i === game.craftSel ? 'rgba(255,209,102,0.18)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, px + 10, y, pw - 20, 46, 8);
      ctx.fill();
      ctx.fillStyle = afford ? '#fff' : 'rgba(255,255,255,0.45)';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`${r.key}. ${r.name}`, px + 22, y + 19);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(r.desc, px + 22, y + 36);
      const cost = Object.entries(r.cost).map(([k, n]) => `${n} ${ITEMS[k].name}`).join(' + ');
      ctx.textAlign = 'right';
      ctx.fillStyle = afford ? '#8be28b' : '#ff9a8b';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(cost, px + pw - 22, y + 19);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Tip: stand by your campfire to cook meat. The signal fire goes on the stone ring, north beach.', px + 18, py + ph - 12);
  }

  // ---- screens ----
  overlay(title, lines, accent = '#ffd166', alpha = 0.72) {
    const { ctx } = this;
    ctx.fillStyle = `rgba(6,10,18,${alpha})`;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(title, this.w / 2, this.h / 2 - 90);
    ctx.fillStyle = '#fff';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, this.w / 2, this.h / 2 - 40 + i * 28);
    });
  }

  drawTitle(game) {
    const { ctx } = this;
    // Dusk gradient behind the title.
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, '#1c2f57');
    g.addColorStop(0.55, '#c96a3c');
    g.addColorStop(1, '#2c1a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(this.w * 0.78, 150, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.25)';
    ctx.beginPath();
    ctx.arc(this.w * 0.78, 150, 84, 0, Math.PI * 2);
    ctx.fill();
    // Silhouette island.
    ctx.fillStyle = '#16241a';
    ctx.beginPath();
    ctx.moveTo(0, this.h);
    ctx.lineTo(0, this.h - 190);
    ctx.quadraticCurveTo(this.w * 0.3, this.h - 320, this.w * 0.55, this.h - 210);
    ctx.quadraticCurveTo(this.w * 0.8, this.h - 300, this.w, this.h - 170);
    ctx.lineTo(this.w, this.h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0e1a12';
    ctx.beginPath();
    ctx.moveTo(this.w * 0.2, this.h - 210);
    ctx.lineTo(this.w * 0.2 + 26, this.h - 300);
    ctx.lineTo(this.w * 0.2 + 52, this.h - 210);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('🔥 ' + GAME_NAME, this.w / 2, 210);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('You washed ashore with nothing but an axe and a rumour of rescue.', this.w / 2, 258);
    ctx.fillText('Survive five days. Gather, craft, fight the night — and light the signal fire.', this.w / 2, 290);
    const pulse = 0.6 + Math.sin(game.elapsed * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('▶  Press ENTER to begin', this.w / 2, 360);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '15px system-ui, sans-serif';
    const help = [
      'WASD / arrows — move    Shift — sprint    E — gather / chop / drink    Space — attack',
      'C — crafting    1 berries · 2 cooked meat · 5 bandage · 4 torch    P — pause    M — sound',
      'Eat when hungry, drink at the pond, stay warm by fire at night. Wolves hunt after dark.',
    ];
    help.forEach((line, i) => ctx.fillText(line, this.w / 2, 420 + i * 26));
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('An original game — art, sound and story made for this island. No network, no downloads.', this.w / 2, this.h - 24);
  }

  drawHelp(game) {
    this.overlay('How to survive', [
      'WASD / arrows move · Shift sprint · E gather, chop, mine, pick, drink',
      'Space swings your axe or spear · C opens crafting · 1 / 2 / 5 eat or heal',
      'Hunger and thirst fall all day; warmth falls at night and in rain.',
      'Campfire = light, warmth and cooking. Shelter = a warm place to wait out the dark.',
      'Wolves hunt at night and fear firelight. Boars charge — but they drop meat.',
      'Build the SIGNAL FIRE on the stone ring, north beach, then live to the dawn of day 6.',
      '',
      'Press H or Esc to return',
    ]);
  }
}
