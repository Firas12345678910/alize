// Donnees du module meteo (voir CONTRAT4.md). Aucun import.
export const ITEMS = {}, SPECIES = {}, RECIPES = [], QUESTS = [];
export const DEATHS = { foudre: 'La foudre t’a frappé' };
// Etats du ciel. cloud : couverture, dark : noirceur, pre : precipitations, wind, sea : 0..1, vis : visibilite en metres, mist : brume au sol, bolt : eclairs par seconde, k : ce qui tombe
const S = (o) => ({ cloud: 0, dark: 0, pre: 0, wind: 0.15, sea: 0, vis: 620, mist: 0, bolt: 0, chill: 0, k: 'rain', fc: 0xb8c4cc, ...o });
export const STATES = {
  beau: S({}),
  nuageux: S({ cloud: 0.62, dark: 0.25, wind: 0.32, sea: 0.08, vis: 520 }),
  pluie: S({ cloud: 0.9, dark: 0.5, pre: 0.62, wind: 0.38, sea: 0.16, vis: 270, fc: 0x95a4ac }),
  orage: S({ cloud: 1, dark: 0.82, pre: 0.9, wind: 0.58, sea: 0.4, vis: 220, bolt: 0.075, fc: 0x66737c }),
  avis: S({ cloud: 0.86, dark: 0.7, wind: 0.68, sea: 0.42, vis: 380, fc: 0x71808a }), // presage : ciel noir, vent, houle qui monte, encore sec
  tempete: S({ cloud: 1, dark: 0.95, pre: 1, wind: 1, sea: 1, vis: 175, bolt: 0.05, fc: 0x56656e }),
  brume: S({ cloud: 0.35, dark: 0.1, wind: 0.05, vis: 62, mist: 0.9, fc: 0xc6d2d6 }),
  neige: S({ cloud: 0.8, dark: 0.18, pre: 0.5, wind: 0.3, sea: 0.1, vis: 170, k: 'snow', fc: 0xd6e2ec }),
  blizzard: S({ cloud: 1, dark: 0.3, pre: 1, wind: 1, sea: 0.7, vis: 30, k: 'snow', chill: 1, fc: 0xcfdce8 }),
  sable: S({ cloud: 0.55, dark: 0.2, pre: 1, wind: 0.95, sea: 0.35, vis: 36, k: 'sand', fc: 0xd9a05c }),
  cendres: S({ cloud: 0.75, dark: 0.55, pre: 0.5, wind: 0.22, sea: 0.06, vis: 190, k: 'ash', fc: 0x7d7076 }),
};
export const NAMES = { beau: 'Beau temps', nuageux: 'Nuageux', pluie: 'Pluie', orage: 'Orage', avis: 'Le vent se lève', tempete: 'Tempête', brume: 'Brume', neige: 'Neige', blizzard: 'Blizzard', sable: 'Vent de sable', cendres: 'Pluie de cendres' };
export const VIOLENT = ['orage', 'tempete', 'blizzard', 'sable'];
// Tirage par ile : poids des evenements, et duree des eclaircies par rapport a l'ile de depart
export const CLIMATE = {
  main: { clear: 1, nuageux: 2.4, pluie: 3.4, orage: 2.2, tempete: 1.4, brume: 0.6 },
  volcano: { clear: 1, nuageux: 1.6, cendres: 5, orage: 1.4, tempete: 0.8 },
  desert: { clear: 1.05, nuageux: 1.6, sable: 4.2, orage: 0.5, tempete: 0.4 },
  swamp: { clear: 0.92, nuageux: 0.8, pluie: 4.4, brume: 4.2, orage: 1.4, tempete: 0.8 },
  frost: { clear: 1, nuageux: 1.4, neige: 5, blizzard: 2.4 },
};
// Changer d'ile traduit le temps en cours : la pluie devient neige sur l'Ile Blanche...
export const LOCAL = {
  main: { neige: 'pluie', blizzard: 'tempete', sable: 'nuageux', cendres: 'nuageux' },
  swamp: { neige: 'pluie', blizzard: 'tempete', sable: 'nuageux', cendres: 'nuageux' },
  volcano: { neige: 'cendres', blizzard: 'tempete', sable: 'nuageux', brume: 'nuageux' },
  desert: { neige: 'nuageux', blizzard: 'sable', cendres: 'nuageux', brume: 'nuageux', pluie: 'nuageux' },
  frost: { pluie: 'neige', orage: 'neige', tempete: 'blizzard', sable: 'blizzard', cendres: 'neige', brume: 'neige' },
};
export const DUR = { nuageux: [100, 190], pluie: [130, 230], orage: [130, 210], tempete: [120, 240], brume: [130, 230], neige: [130, 240], blizzard: [120, 190], sable: [120, 190], cendres: [140, 240], avis: [70, 95] };
export const CALM = [255, 440]; // duree d'une eclaircie
export const GRACE = 360; // rien de violent avant 6 minutes de jeu
