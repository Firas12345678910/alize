import * as THREE from 'three';
import { creatureModels, M } from './models.js';
import { heightAt, grassAt, shore } from './world.js';
import { groundAt, moveBody } from './physics.js';
import { damp } from './util.js';

const K = { crab: { n: 'Crabe', hp: 12, r: 0.3, H: 0.6, s: 1, v: 2.1, drop: { crabmeat: 1 } }, boar: { n: 'Sanglier', hp: 55, r: 0.45, H: 1.2, s: 1, v: 4.7, dmg: 12, reach: 1.75, drop: { meat: 3, hide: 1 } }, brute: { n: 'Crabe de nuit', hp: 60, r: 0.75, H: 1.5, s: 2.5, v: 3.0, dmg: 14, reach: 2.2, drop: { crabmeat: 4 } } };
export class Creatures {
  constructor(scene, game) {
    this.scene = scene; this.g = game; this.list = []; this.t = 0; const m = creatureModels(); this.m = { crab: m.crab(false), brute: m.crab(true), boar: m.boar() };
    this.gulls = [...Array(7)].map((_, i) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), M.gull); q.rotation.x = -Math.PI / 2; const h = new THREE.Group(); h.add(q); h.userData = { r: 26 + i * 9, y: 24 + i * 2.5, a: i * 1.7, s: 0.13 + i * 0.012 }; scene.add(h); return h; });
  }
  spawn(t, x, z) { const d = K[t], m = this.m[t], o = new THREE.Group(), e = { t, d, x, z, y: heightAt(x, z), hp: d.hp, yaw: Math.random() * 6.28, st: 'idle', tm: Math.random() * 3, cd: 0, o, hurt: 0, ph: Math.random() * 9, kx: 0, kz: 0 };
    o.add(m.body.group()); if (m.legs) { e.l = [m.legs.group(), m.legs.group()]; e.l[1].rotation.y = Math.PI; e.c = [m.claw.group(), m.claw.group()]; e.c[0].position.set(-0.36, 0.28, 0.1); e.c[1].position.set(0.36, 0.28, 0.1); o.add(...e.l, ...e.c); } else { e.l = [[-0.2, 0.36], [0.2, 0.36], [-0.2, -0.42], [0.2, -0.42]].map(([a, b]) => { const g = m.leg.group(); g.position.set(a, 0.45, b); o.add(g); return g; }); }
    o.scale.setScalar(d.s); this.scene.add(o); this.list.push(e); return e; }
  remove(e) { this.scene.remove(e.o); this.list.splice(this.list.indexOf(e), 1); }
  populate(dt) { this.t -= dt; if (this.t > 0) return; this.t = 2.5; const p = this.g.player, n = (t) => this.list.filter((e) => e.t === t).length;
    const find = (ok, a, b) => { for (let i = 0; i < 30; i++) { const q = Math.random() * 6.28, d = a + Math.random() * (b - a), x = p.x + Math.cos(q) * d, z = p.z + Math.sin(q) * d; if (ok(x, z, heightAt(x, z))) return [x, z]; } };
    if (n('crab') < 9) { const s = find((x, z, h) => h > 0.1 && h < 0.95 && Math.abs(shore(x, z)) < 25, 14, 60); if (s) this.spawn('crab', ...s); }
    if (n('boar') < 4) { const s = find((x, z, h) => h > 2 && h < 9 && grassAt(x, z) > 0.4, 38, 80); if (s) this.spawn('boar', ...s); }
    if (this.g.night > 0.8 && n('brute') < Math.min(2 + Math.floor(this.g.day / 2), 5) && Math.random() < 0.5) { const s = find((x, z, h) => h > -0.6 && h < 0.7, 18, 60); if (s) this.spawn('brute', ...s); } }
  hit(e, dmg, dx, dz) { e.hp -= dmg; e.hurt = 0.25; const k = e.t === 'brute' ? 2.5 : 5; e.kx = dx * k; e.kz = dz * k; if (e.t === 'crab') { e.st = 'flee'; e.tm = 4; } else { e.st = 'chase'; e.tm = 9; } return e.hp <= 0; }
  ray(o, d, max) { let best = null, bt = max; for (const e of this.list) { const R = e.d.r * 1.25 + 0.1, cy = e.y + e.d.H * 0.5, ex = e.x - o.x, ey = cy - o.y, ez = e.z - o.z, t = ex * d.x + ey * d.y + ez * d.z; if (t < 0 || t - R > bt) continue; const q = ex * ex + ey * ey + ez * ez - t * t; if (q < R * R) { bt = Math.max(0, t - Math.sqrt(R * R - q)); best = e; } } return best && { e: best, t: bt }; }
  update(dt, time) {
    const G = this.g, p = G.player; this.populate(dt);
    for (const h of this.gulls) { const u = h.userData; u.a += dt * u.s; h.position.set(Math.cos(u.a) * u.r + 20, u.y + Math.sin(time * 0.5 + u.a) * 2, Math.sin(u.a) * u.r + 15); h.rotation.set(0, -u.a, Math.sin(time * 0.7 + u.a * 3) * 0.3); h.scale.x = 1 + Math.sin(time * 5 + u.a * 9) * 0.16; h.visible = G.night < 0.5; }
    for (let i = this.list.length - 1; i >= 0; i--) { const e = this.list[i], D = e.d, dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1; e.cd -= dt; e.tm -= dt; e.hurt = Math.max(0, e.hurt - dt);
      if (dist > 95 || (e.t === 'brute' && G.night < 0.3 && (heightAt(e.x, e.z) < -0.7 || dist > 45))) { this.remove(e); continue; }
      let v = 0, want = e.yaw; const fire = e.t === 'brute' && G.fireNear(e.x, e.z), alive = !G.dead && G.mode !== 'title';
      if (e.t === 'crab') { if (dist < 4 && e.st !== 'flee' && alive && !p.sneak) { e.st = 'flee'; e.tm = 2.2; } if (e.st === 'flee') { want = Math.atan2(-dx, -dz) + Math.sin(e.ph) * 0.7; v = D.v * 1.6; if (e.tm < 0) e.st = 'idle'; } }
      else if (e.t === 'brute') { if (G.night < 0.3) { want = Math.atan2(e.x, e.z); v = D.v; } else if (fire) { want = Math.atan2(e.x - fire.x, e.z - fire.z); v = D.v; e.st = 'idle'; e.tm = 1; } else if (dist < 30 && alive) { e.st = 'chase'; e.tm = 2; } }
      if (e.st === 'chase') { if (e.tm < 0 || !alive || (e.t === 'boar' && dist > 26)) e.st = 'idle'; else { want = Math.atan2(dx, dz); v = dist > D.reach * 0.75 ? D.v : 0; if (dist < D.reach && Math.abs(p.y - e.y) < 1.6 && e.cd < 0) { e.cd = 1.5; e.wind = 0.38; } } }
      if (e.wind > 0) { e.wind -= dt; v = 0; if (e.wind <= 0 && dist < D.reach + 0.35 && Math.abs(p.y - e.y) < 1.8 && G.clear(e, p)) G.hurt(D.dmg, dx / dist, dz / dist, D.n); }
      if (e.st === 'idle' && v === 0) { if (e.tm < 0) { e.tm = 2 + Math.random() * 4; e.go = Math.random() < 0.6; e.dir = Math.random() * 6.28; } if (e.go) { want = e.dir; v = D.v * 0.33; } }
      let da = ((want - e.yaw + 9.4248) % 6.2832) - 3.1416; e.yaw += da * Math.min(1, dt * 7); const side = e.t === 'crab' && e.st === 'flee' ? 0 : 0, a = e.yaw + side, ox = e.x, oz = e.z;
      const mx = Math.sin(a) * v * dt + e.kx * dt, mz = Math.cos(a) * v * dt + e.kz * dt; e.kx = damp(e.kx, 0, 7, dt); e.kz = damp(e.kz, 0, 7, dt);
      const nh = heightAt(e.x + mx * 4, e.z + mz * 4); if (e.t === 'crab' && (nh > 1.5 || nh < -0.5)) { e.dir = e.yaw + 2.5; e.ph += 1; if (e.st !== 'flee' || nh < -0.5) e.yaw += 2.2 * dt * 3; if (nh < -0.8) continue; }
      if (e.t === 'boar' && nh < 0.6) { e.dir = e.yaw + 2.6; if (e.st === 'idle') e.yaw += dt * 5; else if (nh < -0.3) continue; }
      const bump = moveBody(e, mx, mz, G.builds, G.flora, D.r, D.H); if (bump && v) e.dir = e.yaw + 1.5; const [gy] = groundAt(G.builds, e.x, e.z, e.y, D.r); e.y = damp(e.y, gy, 14, dt);
      const sp = Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-4); e.ph += sp * dt * (e.t === 'boar' ? 4.2 : 7 / D.s); const w = Math.sin(e.ph), w2 = Math.cos(e.ph), amp = Math.min(1, sp);
      e.o.position.set(e.x, e.y + (e.t === 'boar' ? Math.abs(w) * 0.05 * amp : Math.abs(w) * 0.04 * D.s * amp), e.z); e.o.rotation.set(e.wind > 0 ? -0.22 : 0, e.yaw, 0);
      if (e.t === 'boar') { e.l[0].rotation.x = e.l[3].rotation.x = w * 0.7 * amp; e.l[1].rotation.x = e.l[2].rotation.x = -w * 0.7 * amp; } else { e.l[0].rotation.z = w * 0.22 * amp; e.l[1].rotation.z = w2 * 0.22 * amp; const up = e.wind > 0 ? -1.1 : Math.sin(time * 2 + e.ph) * 0.12; e.c[0].rotation.set(up, 0.25, 0); e.c[1].rotation.set(up, -0.25, 0); }
      const f = e.hurt > 0 ? 1 + e.hurt * 0.7 : 1; e.o.scale.set(D.s * f, D.s / f, D.s * f);
    }
  }
}
