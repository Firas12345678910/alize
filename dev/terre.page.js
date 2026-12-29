import * as THREE from 'three';
import { makeTextures } from '../src/textures.js'; import { initMaterials } from '../src/models.js';
import * as W from '../src/world.js'; import * as C from '../src/caves.js'; import { buildWater } from '../src/water.js';
const q = new URLSearchParams(location.search), r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false }); r.setSize(640, 360, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; r.autoClear = false; r.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.08, 1500); cam.rotation.order = 'YXZ'; cam.layers.enable(1);
const T = makeTextures(); initMaterials(T); const t0 = performance.now(); W.generateWorld(+(q.get('seed') || 1)); const t1 = performance.now(), env = W.buildWorld(scene, T), t2 = performance.now(), water = buildWater(scene); water.resize(640, 360);
const torch = new THREE.PointLight(0xffa04a, 0, 15, 1.5); scene.add(torch);
const G = (window.G = { THREE, W, C, env, cam, scene, r, water, torch, time: 0.4, gen: Math.round(t1 - t0), build: Math.round(t2 - t1), top: false,
  seed(s) { const a = performance.now(); W.generateWorld(s); const b = performance.now(); env.rebuild(); return [Math.round(b - a), Math.round(performance.now() - b), W.W.tries, W.W.issues]; },
  look(x, y, z, tx, ty, tz, o = {}) { cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = o.fov || 75; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); torch.position.set(x, y + 0.2, z); torch.intensity = o.torch || 0; const f = { x, y: y - 1.62, z }; env.snap = true; const fog = [scene.fog.near, scene.fog.far]; for (let i = 0; i < (o.n || 3); i++) env.update(i ? 1 / 60 : 0.2, o.time ?? 0.4, cam, f); if (o.nofog) { scene.fog.near = 5000; scene.fog.far = 9000; } if (o.sh) { } r.info.reset(); r.setRenderTarget(null); r.clear(); water.renderFrame(r, scene, cam, env, 1 / 60); void fog; const b = r.info.render; return { tris: b.triangles, calls: b.calls, cave: +env.cave.toFixed(2) }; },
  eye(x, z, yaw, pitch = 0, o = {}) { const y = (o.y ?? W.heightAt(x, z)) + 1.62; return G.look(x, y, z, x - Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z - Math.cos(yaw) * Math.cos(pitch), o); },
}); window.ready = true;
G.sheet = { // vues diverses
  ruines() { const { ruins: [x, z], start: [sx, sz] } = W.W, a = Math.atan2(sz - z, sx - x); return G.look(x - Math.cos(a) * 4, W.W.hill.y + 1.7, z - Math.sin(a) * 4, sx, 0, sz); },
  sentier() { const { ruins: [x, z] } = W.W; let b = null; for (let k = 0; k < 6000 && !b; k++) { const a = k * 2.4, d = 14 + (k % 30), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (W.trailAt(X, Z) > 0.9 && W.heightAt(X, Z) > 6 && W.heightAt(X, Z) < 14) b = [X, Z]; } const [X, Z] = b, y = W.heightAt(X, Z) + 1.7; return G.look(X, y, Z, x, W.W.hill.y, z); },
  cratere() { const v = W.W.lava[0]; return G.look(v.x + 11, W.W.craterY + 9.5, v.z + 4, v.x, W.W.craterY, v.z); },
  coulee() { const v = W.W.lava[3], c = W.W.lava[0], a = Math.atan2(v.z - c.z, v.x - c.x), x = v.x + Math.cos(a + 0.6) * 9, z = v.z + Math.sin(a + 0.6) * 9; return G.look(x, W.heightAt(x, z) + 1.7, z, v.x, v.y + 1, v.z); },
  nuit() { const [x, z] = W.W.start, v = W.W.islands[1]; return G.look(x, W.heightAt(x, z) + 1.7, z, v.x, 10, v.z, { time: 0.98 }); },
  volcannuit() { const I = W.W.islands[1], a = Math.atan2(I.z, I.x) + Math.PI, d = I.r + 20; return G.look(I.x + Math.cos(a) * d, 4, I.z + Math.sin(a) * d, I.x, 9, I.z, { time: 0.98 }); },
  maraisnuit() { const I = W.W.islands[3]; return G.look(I.x + 12, W.heightAt(I.x + 12, I.z) + 1.9, I.z, I.x - 20, 1, I.z + 4, { time: 0.98 }); },
  marais() { const I = W.W.islands[3]; let b = null; for (let k = 0; k < 900 && !b; k++) { const a = k * 2.4, d = 26 * Math.sqrt(k / 900), x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d; if (W.heightAt(x, z) < -0.4 && W.shore(x, z) > 9) b = [x, z]; } const [x, z] = b || [I.x, I.z]; return G.look(x + 7, W.heightAt(x + 7, z) + 1.9, z + 3, x - 6, 0.4, z - 3); },
  soir() { const [x, z] = W.W.start; return G.look(x, W.heightAt(x, z) + 1.7, z, x - 30, 3, z + 14, { time: 0.72 }); },
  fond() { const a = W.W.startAngle, [x, z] = W.W.start, X = x + Math.cos(a) * 30, Z = z + Math.sin(a) * 30; return G.look(X, W.heightAt(X, Z) + 1.6, Z, X + Math.cos(a + 0.6) * 10, W.heightAt(X, Z), Z + Math.sin(a + 0.6) * 10); },
};
for (const id of ['grotte', 'desert', 'swamp', 'mine']) G.sheet['seuil' + id] = () => { const e = C.caves.find((c) => c.id === id).entrance, x = e.x - e.dx * 3.4 + e.dz, z = e.z - e.dz * 3.4 - e.dx; return G.look(x, e.y + 1.7, z, e.x + e.dx, e.y + 0.3, e.z + e.dz); };
for (const id of ['volcano', 'frost']) G.sheet['seuil' + id] = () => { const e = C.caves.find((c) => c.id === id).entrance, x = e.x - e.dx * 3.4 + e.dz, z = e.z - e.dz * 3.4 - e.dx; return G.look(x, e.y + 1.7, z, e.x + e.dx, e.y + 0.3, e.z + e.dz); };
G.patch = () => { // objets a materiau standard poses en grotte : sombres au fond, eclaires par la torche ; et dehors : normaux
  const m = C.caveMaterialPatch(new THREE.MeshLambertMaterial({ color: 0xffffff })), c = C.caves[1], g = new THREE.Group(); for (const s of [...c.path.slice(0, 4)]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), m); b.position.set(s.x, s.y + 0.6, s.z); g.add(b); } const e = c.entrance, o = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), m); o.position.set(e.x - e.dx * 2, e.y + 0.6, e.z - e.dz * 2); g.add(o); scene.add(g); const r = G.look(e.x - e.dx * 6, e.y + 1.7, e.z - e.dz * 6, e.x + e.dx * 3, e.y + 1, e.z + e.dz * 3); return r; };
G.loin = () => { G.patch(); const c = C.caves[1], n = c.path[1], m = c.path[2]; return G.look(n.x, n.y + 1.7, n.z, m.x, m.y + 0.8, m.z, { torch: 26 }); };
