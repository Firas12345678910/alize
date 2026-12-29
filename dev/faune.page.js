import * as THREE from 'three';
import { makeTextures } from '/src/textures.js'; import { initMaterials } from '/src/models.js';
import * as MC from '/src/models_creatures.js';
import { SPECIES } from '/src/species.js';
const cv = document.getElementById('c'), rd = new THREE.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true }); rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.BasicShadowMap; rd.autoClear = false; rd.setScissorTest(true);
initMaterials(makeTextures());
const W = 1280, H = 720; rd.setPixelRatio(1);
function scene(night) { const s = new THREE.Scene(); s.background = new THREE.Color(night ? 0x16243c : 0x9fd8e8); const sun = new THREE.DirectionalLight(night ? 0x9db8ff : 0xfff0d0, night ? 0.9 : 3); sun.position.set(4, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -5; c.right = c.top = 5; sun.shadow.bias = -0.002; const hm = new THREE.HemisphereLight(night ? 0x5a78b8 : 0xcfefff, night ? 0x223344 : 0x8a8a60, night ? 0.9 : 1.4); const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: night ? 0x3a5a4a : 0xe0c88a })); g.receiveShadow = true; s.add(sun, hm, g); s.sun = sun; s.ground = g; return s; }
// cellules : [{id, e, T, view:[yaw, pitch, dist, ty], root:{}}], grille cols x rows ; px = finesse
function sheet(cells, cols, rows, px = 1, night = false) { const w = W / px, h = H / px; rd.setSize(w, h, false); cv.style.width = W + 'px'; cv.style.height = H + 'px'; const s = scene(night), cw = Math.floor(w / cols), ch = Math.floor(h / rows), cam = new THREE.PerspectiveCamera(30, cw / ch, 0.05, 100);
  cells.forEach((c, i) => { if (!c) return; const R = MC.makeCreature(c.id), e = MC.poseState(c.e || {}); if (c.steps) for (let k = 0; k < c.steps; k++) { c.step(e, k); MC.POSE[c.id](R, e, (c.T || 0) + k / 60, 1 / 60); } MC.POSE[c.id](R, e, c.T ?? 0.4, 1 / 60); if (!c.e?.fade) R.root.scale.setScalar(c.s || 1); R.root.position.y = c.y || 0; s.add(R.root); const [ya, pi, d, ty] = c.view; cam.position.set(Math.sin(ya) * Math.cos(pi) * d, ty + Math.sin(pi) * d, Math.cos(ya) * Math.cos(pi) * d); cam.lookAt(0, ty, c.tz || 0); const x = (i % cols) * cw, y = h - (Math.floor(i / cols) + 1) * ch; rd.setViewport(x, y, cw, ch); rd.setScissor(x, y, cw, ch); rd.clear(); rd.render(s, cam); s.remove(R.root); });
}
window.F = { sheet, MC, SPECIES, THREE, rd, scene };
window.ready = true;
