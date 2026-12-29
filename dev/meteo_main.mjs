// Lignes a changer dans main.js pour que le nageur suive la houle de tempete : [avant, apres]
export const LINES = [
  ['const gy = heightAt(p.x, p.z), depth = -gy, sea = depth > 0 && p.y > gy - 0.8, swim = sea && depth > 1.15 && p.y < -0.7;', 'const gy = heightAt(p.x, p.z), depth = -gy, sea = depth > 0 && p.y > gy - 0.8, lv = depth > 0 ? water.swellAt(p.x, p.z, U.uTime.value) : 0; if (p.swim && p.y > -1.45 + (p.lv || 0)) p.y += lv - (p.lv || 0); p.lv = lv; const swim = sea && depth > 1.15 && p.y < -0.7 + Math.max(0, lv);'],
  ['under = p.y < -1.45,', 'under = p.y < -1.45 + lv,'],
  ['vy = (-1.18 + water.swellAt(p.x, p.z, U.uTime.value) - p.y) * 6;', 'vy = (-1.18 + lv - p.y) * 6;'],
  ['if (p.y > -1.12) p.y = -1.12; p.ground = false;', 'if (p.y > -1.12 + lv) p.y = -1.12 + lv; p.ground = false;'],
  ['const dv = swim && p.y + p.eh < -0.05;', 'const dv = swim && p.y + p.eh < -0.05 + lv;'],
];
