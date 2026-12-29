import { PLACES } from './places_data.js';
import { SPECIES } from './species.js';
import { X_ITEMS, X_RECIPES, X_QUESTS } from './x/data.js';
// kind : hache abat les arbres, pioche casse la roche. dmg = degats aux creatures
export const ITEMS = {
  wood: { n: 'Bois', d: 'Base de presque tout.' }, stone: { n: 'Pierre', d: 'Se ramasse au sol ou se mine.' }, fiber: { n: 'Fibre', d: 'Trois fibres font une corde.' }, leaf: { n: 'Palme', d: 'Pour les toits et les lits.' },
  plank: { n: 'Planche', d: 'Bois taillé, prêt à bâtir.' }, rope: { n: 'Corde', d: 'Tient les outils et les murs.' }, hide: { n: 'Cuir', d: 'Pris sur les animaux.' }, iron_ore: { n: 'Minerai de fer', d: 'À fondre au four.' }, copper_ore: { n: 'Minerai de cuivre', d: 'Le premier métal à fondre.' }, silver_ore: { n: 'Minerai d’argent', d: 'Vient de l’Île Blanche.' }, gold_ore: { n: 'Minerai d’or', d: 'Au fond des grottes et sur l’Île Rouge.' }, coal: { n: 'Charbon', d: 'Brûle bien mieux que le bois.' }, quartz: { n: 'Quartz', d: 'Un cristal qui luit dans le noir.' }, sulfur: { n: 'Soufre', d: 'Avec du charbon, il explose.' }, obsidian: { n: 'Obsidienne', d: 'Un verre volcanique très tranchant.' }, amber: { n: 'Ambre', d: 'Une résine vieille de mille siècles.' }, jade: { n: 'Jade', d: 'Se cache dans les brumes.' }, sapphire: { n: 'Saphir', d: 'Bleu comme la glace.' }, ruby: { n: 'Rubis', d: 'Rouge comme la lave.' },
  copper: { n: 'Lingot de cuivre', d: 'Pour des outils meilleurs que la pierre.' }, silver: { n: 'Lingot d’argent', d: 'Sertit les gemmes.' }, gold: { n: 'Lingot d’or', d: 'Rare et précieux.' },
  feather: { n: 'Plume', d: 'Légère. Elle flotte sur l’eau.' }, shell: { n: 'Carapace', d: 'Dure comme la pierre.' }, venom: { n: 'Venin', d: 'Sert à préparer l’antidote.' }, tooth: { n: 'Dent de requin', d: 'Fait une excellente pointe.' }, pelt: { n: 'Fourrure', d: 'Épaisse et chaude.' }, resin: { n: 'Résine', d: 'Rend une coque étanche.' }, iron: { n: 'Lingot de fer', d: 'Pour les outils solides.' },
  compass: { n: 'Boussole ancienne', d: 'Révèle sur ta carte les lieux encore cachés.', max: 1 },
  coconut: { n: 'Noix de coco', d: 'Désaltère et nourrit un peu.', food: { hunger: 8, thirst: 30 } }, berry: { n: 'Baies', d: 'À manger, ou à planter au potager.', food: { hunger: 9, thirst: 6 } },
  mushroom: { n: 'Champignon', d: 'Pousse sur l’Île des Brumes.', food: { hunger: 9 } }, glowshroom: { n: 'Champignon luisant', d: 'Éclaire les grottes. Peu digeste.', food: { hunger: 4, hp: -4 } }, cactus_fruit: { n: 'Figue de cactus', d: 'Pleine de jus.', food: { hunger: 8, thirst: 24 } }, fish_cooked: { n: 'Poisson grillé', d: 'Croustillant et nourrissant.', food: { hunger: 30, hp: 10 } }, antidote: { n: 'Antidote', d: 'Arrête le poison et soigne.', food: { hp: 25, cure: 1 } },
  crabmeat: { n: 'Crabe cru', d: 'Cru, il rend malade.', food: { hunger: 10, thirst: -5, hp: -8 } }, crab_cooked: { n: 'Crabe grillé', d: 'Un bon repas.', food: { hunger: 34, hp: 8 } }, meat: { n: 'Viande crue', d: 'Crue, elle rend malade.', food: { hunger: 14, thirst: -5, hp: -10 } }, steak: { n: 'Viande grillée', d: 'Le meilleur repas de l’île.', food: { hunger: 52, hp: 18 } },
  axe_stone: { n: 'Hache en pierre', d: 'Abat les arbres.', tool: 'axe', power: 3, dmg: 9, dur: 90 }, pick_stone: { n: 'Pioche en pierre', d: 'Casse la roche et le minerai.', tool: 'pick', power: 3, tier: 1, dmg: 8, dur: 90 }, spear: { n: 'Lance', d: 'Pour chasser et pêcher. Garde le clic droit enfoncé pour la lancer.', tool: 'spear', power: 1, dmg: 17, dur: 80, reach: 4.4 },
  axe_iron: { n: 'Hache en fer', d: 'Abat un arbre en deux coups.', tool: 'axe', power: 6, dmg: 15, dur: 320 }, pick_iron: { n: 'Pioche en fer', d: 'Mine deux fois plus vite.', tool: 'pick', power: 6, tier: 3, dmg: 13, dur: 320 }, machete: { n: 'Machette', d: 'Frappe très vite.', tool: 'blade', power: 2, dmg: 32, dur: 300, reach: 3.4 },
  axe_copper: { n: 'Hache en cuivre', d: 'Coupe mieux que la pierre.', tool: 'axe', power: 4.5, dmg: 12, dur: 180 }, pick_copper: { n: 'Pioche en cuivre', d: 'Entame le quartz, l’argent, le soufre et l’ambre.', tool: 'pick', power: 4.5, tier: 2, dmg: 10, dur: 180 }, axe_obsidian: { n: 'Hache en obsidienne', d: 'La plus tranchante de l’archipel.', tool: 'axe', power: 9, dmg: 24, dur: 520 }, pick_obsidian: { n: 'Pioche en obsidienne', d: 'Rien ne lui résiste.', tool: 'pick', power: 9, tier: 4, dmg: 18, dur: 520 },
  spear_iron: { n: 'Lance en fer', d: 'Plus perçante. Clic droit maintenu pour la lancer.', tool: 'spear', power: 1, dmg: 29, dur: 240, reach: 4.5 }, harpoon: { n: 'Harpon', d: 'Sa corde le ramène toujours dans ta main.', tool: 'spear', power: 1, dmg: 40, dur: 340, reach: 4.6, back: 1 },
  lantern: { n: 'Lanterne', d: 'Éclaire dès qu’elle est dans ta barre, même outil en main.', max: 1 }, bomb: { n: 'Bombe', d: 'Clic droit pour la lancer. Fait éclater la roche.' }, cloak: { n: 'Cape de fourrure', d: 'Dans ton sac, elle te protège du froid et réduit d’un tiers les dégâts.', max: 1 },
  amulet_jade: { n: 'Amulette de jade', d: 'Dans ton sac : le poison ne te fait plus rien.', max: 1 }, amulet_ruby: { n: 'Amulette de rubis', d: 'Dans ton sac : tes coups font moitié plus mal.', max: 1 }, amulet_sapphire: { n: 'Amulette de saphir', d: 'Dans ton sac : tu respires trois fois plus longtemps sous l’eau.', max: 1 }, amulet_amber: { n: 'Amulette d’ambre', d: 'Dans ton sac : ton souffle revient deux fois plus vite.', max: 1 },
  canoe: { n: 'Pirogue', d: 'Pose-la sur l’eau pour rejoindre les autres îles.', build: 'canoe', max: 1 },
  torch: { n: 'Torche', d: 'Éclaire en main ou posée. Éloigne les crabes de nuit.', build: 'torch' },
  foundation: { n: 'Plancher sur pilotis', d: 'La base d’un abri.', build: 'foundation' }, stone_foundation: { n: 'Socle en pierre', d: 'Une base massive.', build: 'stone_foundation' }, wall: { n: 'Mur en planches', d: 'Se fixe au bord d’un plancher.', build: 'wall' }, window: { n: 'Mur à fenêtre', d: 'Laisse entrer la lumière.', build: 'window' }, doorway: { n: 'Mur à porte', d: 'Clic droit pour ouvrir.', build: 'doorway' }, stone_wall: { n: 'Mur en pierre', d: 'Solide.', build: 'stone_wall' },
  floor: { n: 'Étage', d: 'Se pose en haut des murs.', build: 'floor' }, stairs: { n: 'Escalier', d: 'Mène à l’étage.', build: 'stairs' }, roof: { n: 'Toit de palmes', d: 'Se pose en haut des murs. R pour tourner.', build: 'roof' }, palisade: { n: 'Palissade', d: 'Barre la route aux créatures.', build: 'palisade' },
  campfire: { n: 'Feu de camp', d: 'Cuit, éclaire et éloigne les crabes.', build: 'campfire' }, workbench: { n: 'Établi', d: 'Ouvre les recettes avancées.', build: 'workbench' }, furnace: { n: 'Four', d: 'Fond tous les minerais.', build: 'furnace' }, chest: { n: 'Coffre', d: '27 places de rangement.', build: 'chest' }, bed: { n: 'Lit', d: 'Passe la nuit et fixe ton point de retour.', build: 'bed' }, garden: { n: 'Potager', d: 'Plante des baies, récolte plus tard.', build: 'garden' }, collector: { n: 'Récupérateur d’eau', d: 'Se remplit tout seul.', build: 'collector' },
  boat: { n: 'Radeau', d: 'Pose-le au bord de l’eau et prends la mer.', build: 'boat', max: 1 },
};
Object.assign(ITEMS, X_ITEMS); for (const s of Object.values(SPECIES)) if (s.kind === 'fish') ITEMS['fish_' + s.id] = { n: s.n, d: s.d, fish: s.id, food: { hunger: Math.round(6 + s.len * 9), hp: s.id === 'goldcarp' ? 60 : -3 } };
for (const [id, it] of Object.entries(ITEMS)) { it.id = id; it.max ??= it.tool ? 1 : 64; }
// st : poste requis a proximite
export const RECIPES = [
  { out: 'axe_stone', c: 'tools', in: { wood: 2, stone: 3, fiber: 2 } }, { out: 'pick_stone', c: 'tools', in: { wood: 2, stone: 4, fiber: 2 } }, { out: 'spear', c: 'tools', in: { wood: 3, stone: 1, fiber: 2 } }, { out: 'torch', n: 2, c: 'tools', in: { wood: 1, fiber: 2 } },
  { out: 'pick_copper', p: ['main', 2], c: 'tools', st: 'workbench', in: { copper: 3, wood: 2, rope: 1 } }, { out: 'axe_copper', p: ['main', 2], c: 'tools', st: 'workbench', in: { copper: 3, wood: 2, rope: 1 } },
  { out: 'axe_iron', p: ['desert', 2], c: 'tools', st: 'workbench', in: { iron: 3, wood: 2, rope: 1 } }, { out: 'pick_iron', p: ['desert', 2], c: 'tools', st: 'workbench', in: { iron: 3, wood: 2, rope: 1 } }, { out: 'machete', p: ['desert', 4], c: 'tools', st: 'workbench', in: { iron: 4, hide: 1, rope: 1 } }, { out: 'spear_iron', p: ['desert', 2], c: 'tools', st: 'workbench', in: { iron: 2, wood: 3, rope: 1 } }, { out: 'harpoon', p: ['frost', 4], c: 'tools', st: 'workbench', in: { iron: 3, tooth: 2, rope: 4 } }, { out: 'pick_obsidian', p: ['volcano', 4], c: 'tools', st: 'workbench', in: { obsidian: 5, iron: 2, resin: 2 } }, { out: 'axe_obsidian', p: ['volcano', 4], c: 'tools', st: 'workbench', in: { obsidian: 5, iron: 2, resin: 2 } },
  { out: 'lantern', p: ['swamp', 2], c: 'gear', st: 'workbench', in: { iron: 2, quartz: 2, rope: 1 } }, { out: 'bomb', p: ['volcano', 2], n: 2, c: 'gear', st: 'workbench', in: { sulfur: 2, coal: 2, fiber: 2 } }, { out: 'cloak', p: ['main', 4], c: 'gear', st: 'workbench', in: { hide: 5, feather: 4, rope: 2 } }, { out: 'antidote', c: 'gear', in: { venom: 1, mushroom: 2 } }, { out: 'canoe', p: ['main', 6], c: 'gear', st: 'workbench', in: { wood: 16, plank: 4, rope: 4, copper: 2 } },
  { out: 'amulet_sapphire', p: ['frost', 6], c: 'gear', st: 'furnace', in: { sapphire: 3, silver: 2, rope: 1 } }, { out: 'amulet_ruby', p: ['volcano', 6], c: 'gear', st: 'furnace', in: { ruby: 3, gold: 2, rope: 1 } }, { out: 'amulet_jade', p: ['swamp', 6], c: 'gear', st: 'furnace', in: { jade: 3, silver: 2, rope: 1 } }, { out: 'amulet_amber', p: ['desert', 6], c: 'gear', st: 'furnace', in: { amber: 3, gold: 2, rope: 1 } },
  { out: 'plank', n: 2, c: 'mats', in: { wood: 1 } }, { out: 'rope', c: 'mats', in: { fiber: 3 } }, { out: 'iron', c: 'mats', st: 'furnace', in: { iron_ore: 2, wood: 1 } }, { out: 'iron', n: 2, c: 'mats', st: 'furnace', in: { iron_ore: 3, coal: 1 } }, { out: 'copper', c: 'mats', st: 'furnace', in: { copper_ore: 2, wood: 1 } }, { out: 'copper', n: 2, c: 'mats', st: 'furnace', in: { copper_ore: 3, coal: 1 } }, { out: 'silver', c: 'mats', st: 'furnace', in: { silver_ore: 2, coal: 1 } }, { out: 'gold', c: 'mats', st: 'furnace', in: { gold_ore: 2, coal: 1 } },
  { out: 'crab_cooked', c: 'food', st: 'campfire', in: { crabmeat: 1 } }, { out: 'fish_cooked', c: 'food', st: 'campfire', in: { any_fish: 1 } }, { out: 'steak', c: 'food', st: 'campfire', in: { meat: 1 } },
  { out: 'campfire', c: 'camp', in: { wood: 4, stone: 5 } }, { out: 'workbench', c: 'camp', in: { plank: 6, wood: 2, rope: 1 } }, { out: 'chest', c: 'camp', in: { plank: 6, rope: 1 } }, { out: 'bed', c: 'camp', in: { plank: 4, leaf: 5, fiber: 6 } }, { out: 'garden', c: 'camp', in: { plank: 4, wood: 2 } }, { out: 'collector', c: 'camp', st: 'workbench', in: { plank: 6, leaf: 4, rope: 2 } }, { out: 'furnace', p: ['main', 1], c: 'camp', st: 'workbench', in: { stone: 20, wood: 4 } },
  { out: 'foundation', c: 'build', in: { plank: 4, wood: 2 } }, { out: 'wall', c: 'build', in: { plank: 4 } }, { out: 'window', c: 'build', in: { plank: 4 } }, { out: 'doorway', c: 'build', in: { plank: 5, rope: 1 } }, { out: 'roof', c: 'build', in: { leaf: 3, wood: 2 } }, { out: 'floor', c: 'build', in: { plank: 4 } }, { out: 'stairs', c: 'build', in: { plank: 5 } }, { out: 'palisade', c: 'build', in: { wood: 4 } }, { out: 'stone_foundation', c: 'build', st: 'workbench', in: { stone: 10 } }, { out: 'stone_wall', c: 'build', st: 'workbench', in: { stone: 8 } },
  { out: 'boat', p: ['all', 30], e: 4, c: 'camp', st: 'workbench', in: { wood: 30, plank: 20, rope: 8, leaf: 12, iron: 6, resin: 6 } },
];
export const CATS = [['tools', 'Outils', 'axe_stone'], ['gear', 'Équipement', 'canoe'], ['mats', 'Matériaux', 'plank'], ['build', 'Bâtir', 'wall'], ['camp', 'Camp', 'campfire'], ['food', 'Cuisine', 'fish_cooked']];
export const STATIONS = { workbench: 'Établi', furnace: 'Four', campfire: 'Feu de camp' };
RECIPES.push(...X_RECIPES); RECIPES.forEach((r, i) => (r.i = i));
export const ISLES = { main: 'Île du Naufrage', volcano: 'Île de Cendre', desert: 'Île Rouge', swamp: 'Île des Brumes', frost: 'Île Blanche' };
export const TIERS = ['', 'en pierre', 'en cuivre', 'en fer', 'en obsidienne'];
const n = (o, k) => o[k] || 0, isles = (s) => ['volcano', 'desert', 'swamp', 'frost'].filter((k) => s.did['isle_' + k]).length;
/** Lieux decouverts sur une ile (ou 'all'). */
export const placesFound = (s, isl) => (isl === 'all' ? Object.keys(PLACES).reduce((a, k) => a + placesFound(s, k), 0) : PLACES[isl].filter(([k]) => s.did[`lieu_${isl}_${k}`]).length);
export const placesOf = (isl) => (isl === 'all' ? 30 : PLACES[isl].length);
export const shards = (s) => ['volcano', 'desert', 'swamp', 'frost'].filter((k) => s.did['eclat_' + k]).length;
const lieux = (isl, k) => (s) => [Math.min(placesFound(s, isl), k), k];
export const QUESTS = [
  { t: 'Ramasse du bois et des pierres', h: 'Cherche au sol, près de l’épave', p: (s) => [Math.min(n(s.got, 'wood'), 5) + Math.min(n(s.got, 'stone'), 5), 10] },
  { t: 'Ouvre ta carte', h: 'Appuie sur M. Elle se dessine à mesure que tu marches', p: (s) => [n(s.did, 'map'), 1] },
  { t: 'Fabrique une hache en pierre', h: 'E ouvre le sac. Les hautes herbes jaunes donnent de la fibre', p: (s) => [n(s.made, 'axe_stone'), 1] },
  { t: 'Abats des arbres', h: 'Garde le clic gauche enfoncé, puis ramasse les rondins', p: (s) => [n(s.did, 'tree'), 3] },
  { t: 'Fabrique une lance', h: 'Elle sert à chasser et à pêcher', p: (s) => [n(s.made, 'spear'), 1] },
  { t: 'Découvre un premier lieu', h: 'Suis le sentier et ouvre le coffre que tu y trouves', p: lieux('main', 1) },
  { t: 'Pêche un poisson', h: 'Clic gauche pour piquer, clic droit maintenu pour lancer', p: (s) => [n(s.did, 'fish'), 1] },
  { t: 'Ouvre ton index', h: 'Appuie sur J : tes découvertes y sont rangées', p: (s) => [n(s.did, 'index'), 1] },
  { t: 'Pose un feu de camp', h: 'Fabrique-le, puis clic droit pour le poser', p: (s) => [n(s.put, 'campfire'), 1] },
  { t: 'Mange un repas grillé', h: 'Cuis ta pêche ou ta chasse près du feu', p: (s) => [n(s.ate, 'crab_cooked') + n(s.ate, 'steak') + n(s.ate, 'fish_cooked'), 1] },
  { t: 'Bâtis un abri', h: '1 plancher, 3 murs, 1 porte et 1 toit', p: (s) => [Math.min(n(s.put, 'foundation') + n(s.put, 'stone_foundation'), 1) + Math.min(n(s.put, 'wall') + n(s.put, 'window') + n(s.put, 'stone_wall'), 3) + Math.min(n(s.put, 'doorway'), 1) + Math.min(n(s.put, 'roof'), 1), 6] },
  { t: 'Dors dans un lit', h: 'La nuit, les grands crabes sortent de l’eau', p: (s) => [n(s.did, 'sleep'), 1] },
  { t: 'Pose un établi et un four', h: 'L’établi ouvre la recette du four', p: (s) => [Math.min(n(s.put, 'workbench'), 1) + Math.min(n(s.put, 'furnace'), 1), 2] },
  { t: 'Entre dans une grotte', h: 'M ouvre la carte. Prends une torche', p: (s) => [n(s.did, 'cave'), 1] },
  { t: 'Explore les ruines du sommet', h: 'Suis le sentier de la montagne. La boussole y révèle les lieux cachés sur ta carte', p: (s) => [n(s.got, 'compass'), 1] },
  { t: 'Fonds du cuivre', h: 'La roche aux taches vertes et orange. Il ouvre la pioche en cuivre', p: (s) => [n(s.made, 'copper'), 3] },
  { t: 'Explore toute l’Île du Naufrage', h: 'Chaque lieu cache un morceau du plan de la pirogue', p: lieux('main', 6) },
  { t: 'Couds une cape de fourrure', h: 'Sans elle, le froid de l’Île Blanche te tuera', p: (s) => [n(s.made, 'cloak'), 1] },
  { t: 'Fabrique une pirogue', h: 'À l’établi, onglet Équipement', p: (s) => [n(s.made, 'canoe'), 1] },
  { t: 'Débarque sur une autre île', h: 'Pose la pirogue sur l’eau. Gare aux requins', p: (s) => [isles(s), 1] },
  { t: 'Trouve les plans du fer', h: 'Deux lieux de l’Île Rouge gardent les outils en fer', p: lieux('desert', 2) },
  { t: 'Fonds du fer', h: 'L’Île Rouge et l’Île Blanche en regorgent', p: (s) => [n(s.made, 'iron'), 3] },
  { t: 'Complète ton index', h: 'J ouvre l’index : découvre 15 espèces', p: (s) => [Object.values(s.idx).filter((e) => e.s).length, 15] },
  { t: 'Débarque sur les quatre îles', h: 'Chacune garde ses minerais, ses bêtes et ses plans', p: (s) => [isles(s), 4] },
  { t: 'Réunis les éclats de boussole', h: 'Un par île, au plus profond d’une de ses grottes', p: (s) => [shards(s), 4] },
  { t: 'Découvre tout l’archipel', h: 'Les 30 lieux réunis donnent le plan du radeau', p: lieux('all', 30) },
  { t: 'Construis le radeau', h: 'À l’établi. La résine vient des sapins de l’Île Blanche', p: (s) => [n(s.made, 'boat'), 1] },
  { t: 'Prends la mer', h: 'Pose le radeau au bord de l’eau, puis clic droit', p: (s) => [n(s.did, 'sail'), 1] },
];
// quetes des modules : { after: titre de la quete precedente, t, h, p }
for (const q of X_QUESTS) { const i = QUESTS.findIndex((k) => k.t === q.after); QUESTS.splice(i < 0 ? QUESTS.length - 2 : i + 1, 0, q); }
