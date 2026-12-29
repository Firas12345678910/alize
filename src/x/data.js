// Donnees ajoutees par les modules de src/x : objets, recettes, especes, quetes, textes de mort. Aucun import ici ni dans les *.data.js.
import * as glace from './glace.data.js'; import * as desert from './desert.data.js'; import * as volcan from './volcan.data.js'; import * as tribu from './tribu.data.js'; import * as mer from './mer.data.js'; import * as meteo from './meteo.data.js';
const L = [glace, desert, volcan, tribu, mer, meteo], join = (k) => Object.assign({}, ...L.map((m) => m[k] || {}));
export const X_ITEMS = join('ITEMS'), X_SPECIES = join('SPECIES'), X_DEATHS = join('DEATHS'), X_RECIPES = L.flatMap((m) => m.RECIPES || []), X_QUESTS = L.flatMap((m) => m.QUESTS || []);
