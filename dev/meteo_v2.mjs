import v from './meteo_vues.mjs';
export default async (o) => { await o.page.evaluate(() => { window.__fire = (m) => { const g = __g, c = g.camera.position, y = g.G.player.yaw + 0.25, d = +(window.__D || 260), x = c.x - Math.sin(y) * d, z = c.z - Math.cos(y) * d; if (m.V.bolt > 0) m.fire(x, Math.max(0, g.heightAt(x, z)), z); }; }); await v(o); };
