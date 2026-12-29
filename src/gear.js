// Lances jetees, bombes et pirogues.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { rock, rockRay, floorAt, moveBody, underground } from './physics.js';
import { damp, clamp } from './util.js';
import { EDGE } from './size.js';
const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), O0 = { x: 0, y: 0, z: 0 }, D0 = { x: 0, y: 0, z: 0 };
const wet = (e) => e.y < 0 && heightAt(e.x, e.z) < 0.2;

export class Shots {
  constructor(scene, C) { this.scene = scene; this.C = C; this.list = []; }
  add(kind, id, d, pos, vel) { const m = this.C.mesh(id); this.scene.add(m); const s = { kind, id, d, m, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, st: 'fly', cargo: [] }; this.list.push(s); return s; }
  remove(s) { this.scene.remove(s.m); this.list.splice(this.list.indexOf(s), 1); }
  clear() { while (this.list.length) this.remove(this.list[0]); }
  update(dt) {
    const C = this.C, p = C.G.player;
    for (let i = this.list.length - 1; i >= 0; i--) { const s = this.list[i]; s.t += dt; const w = wet(s);
      if (s.st === 'fly') {
        const sp = Math.hypot(s.vx, s.vy, s.vz) || 1e-3; D0.x = s.vx / sp; D0.y = s.vy / sp; D0.z = s.vz / sp; O0.x = s.x; O0.y = s.y; O0.z = s.z; const len = sp * dt + 0.05;
        if (s.kind === 'spear' && sp > 3) { const f = C.fish.ray(O0, D0, len + 0.35), c = C.life.ray(O0, D0, len + 0.2); if (f) { const dead = C.hitFish(f.e, C.dmg(s.id) * 1.5, D0, true); if (dead) { s.cargo.push(...dead); this.impale(s, f.e.sp.id); } s.vx *= 0.25; s.vy *= 0.25; s.vz *= 0.25; if (this.recall(s)) continue; } else if (c) { C.hitLife(c.e, C.dmg(s.id) * 1.6, D0); C.wear(s); s.vx *= -0.1; s.vz *= -0.1; s.vy = 1; if (s.d <= 0) { this.remove(s); C.snd('break', s); continue; } if (this.recall(s)) continue; } }
        const b = C.builds.ray(O0, D0, len), r = rockRay(O0, D0, len);
        if (b || r < len) { const t = Math.min(b ? b.t : len, r); s.x += D0.x * t; s.y += D0.y * t; s.z += D0.z * t;
          if (s.kind === 'bomb') { s.x -= D0.x * 0.12; s.y -= D0.y * 0.12; s.z -= D0.z * 0.12; if (Math.abs(s.vy) > 0.6) s.vy *= -0.35; else s.vy = 0; if (rock(s.x + D0.x * 0.3, s.y, s.z + D0.z * 0.3) > 0) { s.vx *= -0.35; s.vz *= -0.35; } else { s.vx *= 0.6; s.vz *= 0.6; } s.y = Math.max(s.y, rock(s.x, s.y, s.z) > 0 ? floorAt(s.x, s.y + 0.6, s.z) + 0.1 : s.y); }
          else { s.st = 'stuck'; C.snd(w ? 'bubble' : 'spear_hit', s); C.wear(s); if (this.recall(s)) continue; } }
        else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
        if (w && !s.w) { s.w = 1; C.splash(s.x, s.z); }
        if (w) { const k = Math.exp(-dt * 1.9); s.vx *= k; s.vz *= k; s.vy = s.vy * k + dt * (s.kind === 'bomb' ? -4 : sp < 3.5 ? 2.2 : -1.2); if (s.kind === 'spear' && sp < 1.4 && s.t > 1) { s.st = 'float'; if (this.recall(s)) continue; } } else s.vy -= 9.8 * dt;
        if (s.kind === 'spear' && s.st === 'fly') { V.set(s.vx, s.vy, s.vz).normalize(); s.m.quaternion.setFromUnitVectors(UP, V); } else if (s.kind === 'bomb') { s.m.rotation.x += s.vz * dt * 3; s.m.rotation.z -= s.vx * dt * 3; }
      } else if (s.st === 'float') { s.y = damp(s.y, -0.03 + Math.sin(s.t * 2) * 0.04, 1.6, dt); s.m.quaternion.slerp(C.flat, Math.min(1, dt * 2)); }
      else if (s.st === 'back') { const dx = p.x - s.x, dy = p.y + 1.1 - s.y, dz = p.z - s.z, l = Math.hypot(dx, dy, dz), v = Math.min(l, 17 * dt); s.x += (dx / l) * v; s.y += (dy / l) * v; s.z += (dz / l) * v; if (l < 0.9) { this.grab(s); continue; } }
      if (s.kind === 'bomb' && s.t > 2.6) { this.remove(s); C.explode(s.x, s.y + 0.2, s.z); continue; }
      if (s.kind === 'spear' && s.st !== 'back' && s.t > 0.7 && !C.G.dead && C.G.mode !== 'title' && Math.hypot(p.x - s.x, p.z - s.z) < 2 && Math.abs(p.y + 0.8 - s.y) < 2.4) { this.grab(s); continue; }
      s.m.position.set(s.x, s.y, s.z); }
  }
  recall(s) { if (!this.C.back(s.id)) return false; if (s.d <= 0) { this.remove(s); this.C.snd('break', s); return true; } s.st = 'back'; return false; }
  impale(s, id) { const m = this.C.fishMesh(id); m.position.y = 0.5 - s.cargo.length * 0.08; s.m.add(m); }
  grab(s) { this.remove(s); this.C.take(s); }
  save() { return this.list.filter((s) => s.kind === 'spear').map((s) => [s.id, s.d, +s.x.toFixed(1), +s.y.toFixed(1), +s.z.toFixed(1), s.cargo]); }
  load(L) { for (const [id, d, x, y, z, cargo] of L || []) { const s = this.add('spear', id, d, { x, y, z }, O0); s.st = wet(s) ? 'float' : 'stuck'; s.cargo = cargo || []; } }
}

export class Canoes {
  constructor(scene, C) { this.scene = scene; this.C = C; this.list = []; this.t = 0; }
  add(x, z, yaw, hp = 100) { const b = { x, z, y: 0, yaw, v: 0, w: 0, hp, side: 1, st: 0, kx: 0, kz: 0, roll: 0, m: this.C.model() }; this.scene.add(b.m); this.list.push(b); this.pose(b); return b; }
  remove(b) { this.scene.remove(b.m); this.list.splice(this.list.indexOf(b), 1); }
  clear() { while (this.list.length) this.remove(this.list[0]); }
  pose(b) { const g = heightAt(b.x, b.z), sea = this.C.swell(b.x, b.z); b.y = Math.max(sea, g + 0.08); b.m.position.set(b.x, b.y, b.z); b.m.rotation.set(Math.sin(this.t * 1.1 + b.x) * 0.02 + b.v * 0.006, b.yaw, Math.sin(this.t * 1.4 + b.z) * 0.035 + b.roll); }
  ray(o, d, max) { let best = null, bt = max; for (const b of this.list) { const ex = b.x - o.x, ey = b.y + 0.3 - o.y, ez = b.z - o.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (const k of [-1.5, -0.75, 0, 0.75, 1.5]) { const ax = ex + s * k, az = ez + c * k, t = ax * d.x + ey * d.y + az * d.z; if (t < 0 || t > bt) continue; if (ax * ax + ey * ey + az * az - t * t < 0.36) { bt = t; best = b; } } } return best && { e: best, t: bt }; }
  update(dt, ride, inp) {
    this.t += dt; for (const b of this.list) { const on = b === ride; b.st -= dt; const wade = heightAt(b.x, b.z) > -0.12;
      if (on) { if (inp.f && b.st <= 0) { b.st = inp.run ? 0.62 : 0.8; b.side *= -1; b.push = inp.f > 0 ? (inp.run ? 2.7 : 2.05) : -1.6; b.pt = 0.38; this.C.stroke(b); } b.w += -inp.s * dt * 2.6; }
      if (b.pt > 0) { b.pt -= dt; b.v += b.push * dt / 0.38 * (wade ? 0.35 : 1); }
      b.v *= Math.exp(-dt * (wade ? 3.5 : 0.52)); b.w *= Math.exp(-dt * 2.4); b.roll = damp(b.roll, -b.w * 0.12, 3, dt); b.kx *= Math.exp(-dt * 2); b.kz *= Math.exp(-dt * 2); const y0 = b.yaw; b.yaw += b.w * dt; b.turn = b.yaw - y0;
      if (Math.abs(b.v) + Math.abs(b.kx) + Math.abs(b.kz) > 0.02) { const nx = b.x + (-Math.sin(b.yaw) * b.v + b.kx) * dt, nz = b.z + (-Math.cos(b.yaw) * b.v + b.kz) * dt, g = heightAt(nx - Math.sin(b.yaw) * 1.6 * Math.sign(b.v), nz - Math.cos(b.yaw) * 1.6 * Math.sign(b.v)), here = heightAt(b.x, b.z); if (g > 0.3 && g > here) { if (b.v > 2.5) this.C.land(b); b.v *= -0.05; b.kx = b.kz = 0; } else { const q = { x: b.x, y: 0, z: b.z }; moveBody(q, nx - b.x, nz - b.z, this.C.builds, this.C.flora(), 0.8, 1); b.x = q.x; b.z = q.z; } }
      const R = Math.max(Math.abs(b.x), Math.abs(b.z)); if (R > EDGE) { b.x = clamp(b.x, -EDGE, EDGE); b.z = clamp(b.z, -EDGE, EDGE); b.v *= 0.5; if (on) this.C.edge(); } this.pose(b); }
  }
  exit(b) { let best = null, bd = 9; for (let a = 0; a < 16; a++) for (const r of [1.6, 2.6, 3.8]) { const x = b.x + Math.cos(a / 16 * 6.283) * r, z = b.z + Math.sin(a / 16 * 6.283) * r, h = heightAt(x, z); if (h < -0.75 || underground({ x, y: h - 1.5, z })) continue; const d = r - Math.min(0.6, h) * 2; if (d < bd) { bd = d; best = [x, Math.max(h, -0.9), z]; } } return best || [b.x + Math.cos(b.yaw) * 1.3, -1.1, b.z - Math.sin(b.yaw) * 1.3]; }
}
