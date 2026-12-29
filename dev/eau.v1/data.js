// kind : hache abat les arbres, pioche casse la roche. dmg = degats aux creatures
export const ITEMS = {
  wood: { n: 'Bois', d: 'Base de presque tout.' }, stone: { n: 'Pierre', d: 'Se ramasse au sol ou se mine.' }, fiber: { n: 'Fibre', d: 'Trois fibres font une corde.' }, leaf: { n: 'Palme', d: 'Pour les toits et les lits.' },
  plank: { n: 'Planche', d: 'Bois taillé, prêt à bâtir.' }, rope: { n: 'Corde', d: 'Tient les outils et les murs.' }, hide: { n: 'Cuir', d: 'Pris sur un sanglier.' }, iron_ore: { n: 'Minerai de fer', d: 'À fondre au four.' }, iron: { n: 'Lingot de fer', d: 'Pour les outils solides.' },
  compass: { n: 'Boussole ancienne', d: 'Indispensable pour prendre la mer.', max: 1 },
  coconut: { n: 'Noix de coco', d: 'Désaltère et nourrit un peu.', food: { hunger: 8, thirst: 30 } }, berry: { n: 'Baies', d: 'À manger, ou à planter au potager.', food: { hunger: 9, thirst: 6 } },
  crabmeat: { n: 'Crabe cru', d: 'Cru, il rend malade.', food: { hunger: 10, thirst: -5, hp: -8 } }, crab_cooked: { n: 'Crabe grillé', d: 'Un bon repas.', food: { hunger: 34, hp: 8 } }, meat: { n: 'Viande crue', d: 'Crue, elle rend malade.', food: { hunger: 14, thirst: -5, hp: -10 } }, steak: { n: 'Viande grillée', d: 'Le meilleur repas de l’île.', food: { hunger: 52, hp: 18 } },
  axe_stone: { n: 'Hache en pierre', d: 'Abat les arbres.', tool: 'axe', power: 3, dmg: 9, dur: 90 }, pick_stone: { n: 'Pioche en pierre', d: 'Casse la roche et le minerai.', tool: 'pick', power: 3, dmg: 8, dur: 90 }, spear: { n: 'Lance', d: 'Frappe de loin.', tool: 'spear', power: 1, dmg: 17, dur: 80, reach: 4.4 },
  axe_iron: { n: 'Hache en fer', d: 'Abat un arbre en deux coups.', tool: 'axe', power: 6, dmg: 15, dur: 320 }, pick_iron: { n: 'Pioche en fer', d: 'Mine deux fois plus vite.', tool: 'pick', power: 6, dmg: 13, dur: 320 }, machete: { n: 'Machette', d: 'L’arme la plus forte.', tool: 'spear', power: 2, dmg: 32, dur: 300, reach: 3.4 },
  torch: { n: 'Torche', d: 'Éclaire en main ou posée. Éloigne les crabes de nuit.', build: 'torch' },
  foundation: { n: 'Plancher sur pilotis', d: 'La base d’un abri.', build: 'foundation' }, stone_foundation: { n: 'Socle en pierre', d: 'Une base massive.', build: 'stone_foundation' }, wall: { n: 'Mur en planches', d: 'Se fixe au bord d’un plancher.', build: 'wall' }, window: { n: 'Mur à fenêtre', d: 'Laisse entrer la lumière.', build: 'window' }, doorway: { n: 'Mur à porte', d: 'Clic droit pour ouvrir.', build: 'doorway' }, stone_wall: { n: 'Mur en pierre', d: 'Solide.', build: 'stone_wall' },
  floor: { n: 'Étage', d: 'Se pose en haut des murs.', build: 'floor' }, stairs: { n: 'Escalier', d: 'Mène à l’étage.', build: 'stairs' }, roof: { n: 'Toit de palmes', d: 'Se pose en haut des murs. R pour tourner.', build: 'roof' }, palisade: { n: 'Palissade', d: 'Barre la route aux créatures.', build: 'palisade' },
  campfire: { n: 'Feu de camp', d: 'Cuit, éclaire et éloigne les crabes.', build: 'campfire' }, workbench: { n: 'Établi', d: 'Ouvre les recettes avancées.', build: 'workbench' }, furnace: { n: 'Four', d: 'Fond le minerai de fer.', build: 'furnace' }, chest: { n: 'Coffre', d: '27 places de rangement.', build: 'chest' }, bed: { n: 'Lit', d: 'Passe la nuit et fixe ton point de retour.', build: 'bed' }, garden: { n: 'Potager', d: 'Plante des baies, récolte plus tard.', build: 'garden' }, collector: { n: 'Récupérateur d’eau', d: 'Se remplit tout seul.', build: 'collector' },
  boat: { n: 'Radeau', d: 'Pose-le au bord de l’eau et prends la mer.', build: 'boat', max: 1 },
};
for (const [id, it] of Object.entries(ITEMS)) { it.id = id; it.max ??= it.tool ? 1 : 64; }
// st : poste requis a proximite
export const RECIPES = [
  { out: 'axe_stone', c: 'tools', in: { wood: 2, stone: 3, fiber: 2 } }, { out: 'pick_stone', c: 'tools', in: { wood: 2, stone: 4, fiber: 2 } }, { out: 'spear', c: 'tools', in: { wood: 3, stone: 1, fiber: 2 } }, { out: 'torch', n: 2, c: 'tools', in: { wood: 1, fiber: 2 } },
  { out: 'axe_iron', c: 'tools', st: 'workbench', in: { iron: 3, wood: 2, rope: 1 } }, { out: 'pick_iron', c: 'tools', st: 'workbench', in: { iron: 3, wood: 2, rope: 1 } }, { out: 'machete', c: 'tools', st: 'workbench', in: { iron: 4, hide: 1, rope: 1 } },
  { out: 'plank', n: 2, c: 'mats', in: { wood: 1 } }, { out: 'rope', c: 'mats', in: { fiber: 3 } }, { out: 'iron', c: 'mats', st: 'furnace', in: { iron_ore: 2, wood: 1 } },
  { out: 'crab_cooked', c: 'food', st: 'campfire', in: { crabmeat: 1 } }, { out: 'steak', c: 'food', st: 'campfire', in: { meat: 1 } },
  { out: 'campfire', c: 'camp', in: { wood: 4, stone: 5 } }, { out: 'workbench', c: 'camp', in: { plank: 6, wood: 2, rope: 1 } }, { out: 'chest', c: 'camp', in: { plank: 6, rope: 1 } }, { out: 'bed', c: 'camp', in: { plank: 4, leaf: 5, fiber: 6 } }, { out: 'garden', c: 'camp', in: { plank: 4, wood: 2 } }, { out: 'collector', c: 'camp', st: 'workbench', in: { plank: 6, leaf: 4, rope: 2 } }, { out: 'furnace', c: 'camp', st: 'workbench', in: { stone: 20, wood: 4 } },
  { out: 'foundation', c: 'build', in: { plank: 4, wood: 2 } }, { out: 'wall', c: 'build', in: { plank: 4 } }, { out: 'window', c: 'build', in: { plank: 4 } }, { out: 'doorway', c: 'build', in: { plank: 5, rope: 1 } }, { out: 'roof', c: 'build', in: { leaf: 3, wood: 2 } }, { out: 'floor', c: 'build', in: { plank: 4 } }, { out: 'stairs', c: 'build', in: { plank: 5 } }, { out: 'palisade', c: 'build', in: { wood: 4 } }, { out: 'stone_foundation', c: 'build', st: 'workbench', in: { stone: 10 } }, { out: 'stone_wall', c: 'build', st: 'workbench', in: { stone: 8 } },
  { out: 'boat', c: 'camp', st: 'workbench', in: { wood: 30, plank: 20, rope: 8, leaf: 12, iron: 6, compass: 1 } },
];
export const CATS = [['tools', 'Outils', 'axe_stone'], ['mats', 'Matériaux', 'plank'], ['build', 'Bâtir', 'wall'], ['camp', 'Camp', 'campfire'], ['food', 'Cuisine', 'steak']];
export const STATIONS = { workbench: 'Établi', furnace: 'Four', campfire: 'Feu de camp' };
const n = (o, k) => o[k] || 0;
export const QUESTS = [
  { t: 'Ramasse du bois et des pierres', h: 'Cherche au sol, près de l’épave', p: (s) => [Math.min(n(s.got, 'wood'), 5) + Math.min(n(s.got, 'stone'), 5), 10] },
  { t: 'Fabrique une hache en pierre', h: 'E ouvre le sac. Les hautes herbes jaunes donnent de la fibre', p: (s) => [n(s.made, 'axe_stone'), 1] },
  { t: 'Abats des arbres', h: 'Garde le clic gauche enfoncé, hache en main', p: (s) => [n(s.did, 'tree'), 3] },
  { t: 'Pose un feu de camp', h: 'Fabrique-le, puis clic droit pour le poser', p: (s) => [n(s.put, 'campfire'), 1] },
  { t: 'Mange un repas grillé', h: 'Chasse un crabe sur la plage et cuis-le près du feu', p: (s) => [n(s.ate, 'crab_cooked') + n(s.ate, 'steak'), 1] },
  { t: 'Bâtis un abri', h: '1 plancher, 3 murs, 1 porte et 1 toit', p: (s) => [Math.min(n(s.put, 'foundation') + n(s.put, 'stone_foundation'), 1) + Math.min(n(s.put, 'wall') + n(s.put, 'window') + n(s.put, 'stone_wall'), 3) + Math.min(n(s.put, 'doorway'), 1) + Math.min(n(s.put, 'roof'), 1), 6] },
  { t: 'Dors dans un lit', h: 'La nuit, les grands crabes sortent de l’eau', p: (s) => [n(s.did, 'sleep'), 1] },
  { t: 'Pose un établi et un four', h: 'L’établi ouvre la recette du four', p: (s) => [Math.min(n(s.put, 'workbench'), 1) + Math.min(n(s.put, 'furnace'), 1), 2] },
  { t: 'Fonds du fer', h: 'Le minerai orange se trouve autour de la montagne', p: (s) => [n(s.made, 'iron'), 3] },
  { t: 'Explore les ruines', h: 'Un coffre attend au sommet de la montagne', p: (s) => [n(s.got, 'compass'), 1] },
  { t: 'Construis le radeau', h: 'Il se fabrique près de l’établi', p: (s) => [n(s.made, 'boat'), 1] },
  { t: 'Prends la mer', h: 'Pose le radeau au bord de l’eau, puis clic droit', p: (s) => [n(s.did, 'sail'), 1] },
];
