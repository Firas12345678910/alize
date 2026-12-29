// Registre unique des especes : sert aux creatures, aux poissons et a l'index du joueur.
// zone : ile (main, volcano, desert, swamp, frost), 'cave', 'sea'. drops : [objet, min, max, chance]
import { X_SPECIES } from './x/data.js';
export const RARITY = { 1: ['Commun', '#cfe9ee'], 2: ['Peu commun', '#a8ee4b'], 3: ['Rare', '#56b8ff'], 4: ['Légendaire', '#ffd34d'] };
export const SPECIES = {
  // --- poissons : depth = profondeur d'eau voulue [min, max], when = 'day' | 'night' | undefined, len = longueur en metres, w = poids de tirage
  sardine: { n: 'Sardine', kind: 'fish', zone: 'any', rar: 1, w: 30, depth: [0.8, 5], len: 0.35, hp: 1, v: 2.2, school: 7, d: 'Vit en bancs serrés près des plages.' },
  mullet: { n: 'Mulet', kind: 'fish', zone: 'any', rar: 1, w: 22, depth: [0.6, 3], len: 0.55, hp: 1, v: 2, school: 3, d: 'Fouille le sable en eau peu profonde.' },
  clownfish: { n: 'Poisson-clown', kind: 'fish', zone: 'main', rar: 1, w: 16, depth: [1, 4], len: 0.32, hp: 1, v: 1.6, school: 3, d: 'Ne s’éloigne jamais de son rocher.' },
  bluetang: { n: 'Chirurgien bleu', kind: 'fish', zone: 'any', rar: 2, w: 12, depth: [1.5, 5], len: 0.45, hp: 1, v: 2.4, school: 4, d: 'Bleu vif, avec une queue jaune.' },
  parrotfish: { n: 'Poisson-perroquet', kind: 'fish', zone: 'main', rar: 2, w: 9, depth: [1.5, 5], len: 0.7, hp: 2, v: 2, school: 1, d: 'Broute le corail et recrache du sable.' },
  mahi: { n: 'Dorade coryphène', kind: 'fish', zone: 'any', rar: 2, w: 4, depth: [4, 20], len: 1.1, hp: 2, v: 3.6, school: 2, d: 'Une rapide chasseuse du large.' },
  ray: { n: 'Raie pastenague', kind: 'fish', zone: 'any', rar: 2, w: 8, depth: [1.2, 6], len: 1.4, hp: 3, v: 1.7, school: 1, d: 'Glisse au ras du fond.' },
  barracuda: { n: 'Barracuda', kind: 'fish', zone: 'any', rar: 3, w: 4, depth: [3, 20], len: 1.4, hp: 3, v: 4.6, school: 1, d: 'Immobile, puis très soudain.' },
  swampeel: { n: 'Anguille des brumes', kind: 'fish', zone: 'swamp', rar: 3, w: 9, depth: [0.7, 4], len: 1.2, hp: 2, v: 2.2, school: 1, d: 'Ne se montre qu’autour de l’île des brumes.' },
  icefish: { n: 'Poisson de glace', kind: 'fish', zone: 'frost', rar: 3, w: 9, depth: [1, 8], len: 0.6, hp: 2, v: 2.4, school: 2, d: 'Presque transparent.' },
  lavafish: { n: 'Rascasse de lave', kind: 'fish', zone: 'volcano', rar: 3, w: 9, depth: [1, 6], len: 0.7, hp: 3, v: 1.4, school: 1, d: 'Se chauffe aux sources du volcan.' },
  swordfish: { n: 'Espadon', kind: 'fish', zone: 'any', rar: 3, w: 2.5, depth: [6, 30], len: 2.4, hp: 5, v: 5.5, school: 1, d: 'Le plus rapide de l’archipel.' },
  goldcarp: { n: 'Carpe dorée', kind: 'fish', zone: 'any', rar: 4, w: 0.8, depth: [0.8, 4], len: 0.8, hp: 2, v: 3.8, school: 1, when: 'day', d: 'On dit qu’elle porte chance.' },
  coelacanth: { n: 'Cœlacanthe', kind: 'fish', zone: 'any', rar: 4, w: 1, depth: [5, 30], len: 1.7, hp: 5, v: 2.2, school: 1, when: 'night', d: 'Un fossile vivant, qui ne remonte que la nuit.' },
  // --- animaux paisibles (ou qui se defendent)
  crab: { n: 'Crabe', kind: 'animal', zone: 'any', rar: 1, hp: 12, v: 2.1, drops: [['crabmeat', 1, 1, 1]], d: 'File se cacher dès qu’on approche.' },
  turtle: { n: 'Tortue marine', kind: 'animal', zone: 'main', rar: 2, hp: 40, v: 0.6, drops: [['meat', 2, 2, 1], ['shell', 1, 1, 1]], d: 'Vient se reposer sur le sable.' },
  goat: { also: ['frost'], n: 'Chèvre sauvage', kind: 'animal', zone: 'main', rar: 1, hp: 30, v: 4.6, drops: [['meat', 2, 3, 1], ['hide', 1, 1, 1]], d: 'Grimpe les pentes de la montagne.' },
  fowl: { also: ['swamp'], n: 'Poule des bois', kind: 'animal', zone: 'main', rar: 1, hp: 8, v: 3.2, drops: [['meat', 1, 1, 1], ['feather', 2, 3, 1]], d: 'Picore à l’ombre des arbres.' },
  boar: { n: 'Sanglier', kind: 'animal', zone: 'main', rar: 1, hp: 55, v: 4.7, dmg: 12, drops: [['meat', 3, 3, 1], ['hide', 1, 1, 1]], d: 'Charge si on le blesse.' },
  iguana: { also: ['volcano'], n: 'Iguane', kind: 'animal', zone: 'desert', rar: 1, hp: 18, v: 3, drops: [['meat', 1, 1, 1], ['hide', 1, 1, 0.6]], d: 'Prend le soleil sur les rochers rouges.' },
  flamingo: { n: 'Flamant rose', kind: 'animal', zone: 'swamp', rar: 2, hp: 14, v: 2.6, drops: [['meat', 1, 1, 1], ['feather', 3, 4, 1]], d: 'Dort sur une patte dans la vase.' },
  penguin: { n: 'Manchot', kind: 'animal', zone: 'frost', rar: 1, hp: 16, v: 1.6, drops: [['meat', 1, 1, 1], ['feather', 1, 2, 1]], d: 'Maladroit à terre.' },
  // --- hostiles
  brute: { n: 'Crabe de nuit', kind: 'monster', zone: 'any', when: 'night', rar: 2, hp: 60, v: 3, dmg: 14, drops: [['crabmeat', 3, 4, 1], ['shell', 1, 1, 0.5]], d: 'Sort de l’eau à la nuit. Craint le feu.' },
  snake: { also: ['swamp'], n: 'Serpent des fougères', kind: 'monster', zone: 'main', rar: 2, hp: 18, v: 3.4, dmg: 8, poison: 6, drops: [['venom', 1, 1, 1]], d: 'Sa morsure empoisonne.' },
  shark: { n: 'Requin', kind: 'monster', zone: 'sea', rar: 2, hp: 80, v: 5, dmg: 22, drops: [['meat', 4, 4, 1], ['tooth', 2, 3, 1]], d: 'Rôde au large entre les îles.' },
  bat: { n: 'Chauve-souris', kind: 'monster', zone: 'cave', rar: 1, hp: 10, v: 4.5, dmg: 5, drops: [['hide', 1, 1, 0.4]], d: 'Pend au plafond des grottes.' },
  spider: { n: 'Araignée des mines', kind: 'monster', zone: 'cave', rar: 2, hp: 34, v: 3.8, dmg: 11, poison: 3, drops: [['fiber', 3, 5, 1], ['venom', 1, 1, 0.5]], d: 'Tend ses fils dans les galeries.' },
  golem: { n: 'Golem de cristal', kind: 'monster', zone: 'cave', rar: 4, hp: 190, v: 1.9, dmg: 28, drops: [['quartz', 5, 8, 1], ['gold_ore', 2, 4, 1]], d: 'Garde la salle la plus profonde.' },
  scorpion: { n: 'Scorpion géant', kind: 'monster', zone: 'desert', rar: 2, hp: 48, v: 3.6, dmg: 13, poison: 6, drops: [['venom', 1, 2, 1], ['shell', 1, 1, 0.5]], d: 'Attend sous le sable.' },
  salamander: { n: 'Salamandre de feu', kind: 'monster', zone: 'volcano', rar: 2, hp: 62, v: 3.4, dmg: 17, drops: [['sulfur', 1, 3, 1], ['coal', 1, 3, 1]], d: 'Sa peau brûle comme la braise.' },
  wolf: { n: 'Loup des neiges', kind: 'monster', zone: 'frost', rar: 2, hp: 52, v: 5.2, dmg: 14, drops: [['pelt', 1, 2, 1], ['meat', 2, 2, 1]], d: 'Chasse en meute.' },
  wisp: { n: 'Feu follet', kind: 'monster', zone: 'swamp', when: 'night', rar: 3, hp: 26, v: 2.8, dmg: 10, drops: [['glowshroom', 1, 2, 1], ['quartz', 1, 1, 0.5]], d: 'Une lueur verte qui attire les égarés.' },
};
Object.assign(SPECIES, X_SPECIES); for (const [id, s] of Object.entries(SPECIES)) s.id = id;
