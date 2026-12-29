import * as THREE from 'three';
import { makeTextures } from './eau.v1/textures.js'; import { initMaterials } from './eau.v1/models.js'; import { Flora } from './eau.v1/flora.js';
import { buildWorld, heightAt, biomeAt, shore, U } from '../src/world.js'; import { buildWater, swellAt } from '../src/water.js'; import { Fish, fishModel } from '../src/fish.js'; import { SPECIES } from '../src/species.js';
const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.08, 1500); camera.rotation.order = 'YXZ'; camera.layers.enable(1);
const T = makeTextures(); initMaterials(T); const env = buildWorld(scene, T); const flora = new Flora(scene, [[60, 40, 2.5]]); const W = 640, H = 360; renderer.setSize(W, H, false); canvas.style.width = W * 2 + 'px'; canvas.style.height = H * 2 + 'px';
const p = { x: 60, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, eh: 1.62 }, G = { player: p, night: 0, mode: 'play', dead: false }; const fish = new Fish(scene, G, { heightAt, biomeAt }), v1 = window.__v1, water = v1 ? null : buildWater(scene); if (water) env.water.visible = false; else env.water.getRenderTarget().setSize(Math.ceil(W / 1.5), Math.ceil(H / 1.5));
const S = { time: 0.42, flora, renderer, scene, camera, env, water, fish, fishModel, SPECIES, THREE, G, p, heightAt, shore, U, swellAt,
  cam(x, y, z, yaw, pitch) { Object.assign(p, { x, y: y - 1.62, z, yaw, pitch }); }, // yaw : 0 = -z
  tick(dt = 1 / 60, sim = true) { camera.position.set(p.x, p.y + p.eh, p.z); camera.rotation.set(p.pitch, p.yaw, 0); camera.updateMatrixWorld(); env.update(dt, S.time, camera, p); G.night = env.night; if (sim) fish.update(dt); },
  draw() { renderer.info.reset(); if (water) water.renderFrame(renderer, scene, camera, env, 1 / 60); else { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); } },
  // distance au rivage le long d'un angle : renvoie le point ou la profondeur vaut d
  at(a, d) { let r = 20; while (heightAt(Math.cos(a) * r, Math.sin(a) * r) > -d && r < 124) r += 0.25; return [Math.cos(a) * r, Math.sin(a) * r]; },
  run(n, dt) { for (let i = 0; i < n; i++) S.tick(dt); S.draw(); },
  bench(n = 120) { const gl = renderer.getContext(), px = new Uint8Array(4); const go = () => { S.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; for (let i = 0; i < 20; i++) go(); const t = performance.now(); for (let i = 0; i < n; i++) go(); return ((performance.now() - t) / n).toFixed(2) + ' ms, ' + renderer.info.render.calls + ' dessins'; } };
window.S = S; window.ready = true;
