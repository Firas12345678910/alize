// Donnees du module mer (voir CONTRAT4.md). Aucun import.
// especes : scape = paysages sous-marins ou l'espece vit (voir scapeAt dans relief_mer.js)
export const ITEMS = {
  scaphandre: { n: 'Scaphandre', d: 'Clic droit pour l’enfiler ou l’ôter. Il te fait marcher au fond de la mer.', max: 1 },
  reservoir: { n: 'Réservoir d’orichalque', d: 'Dans ton sac : le scaphandre emporte deux fois plus d’air.', max: 1 },
  phare_abyssal: { n: 'Phare abyssal', d: 'Dans ton sac : la lampe du scaphandre porte bien plus loin.', max: 1 },
  amulette_perle: { n: 'Amulette de perle', d: 'Dans ton sac : les bêtes des fonds te blessent deux fois moins.', max: 1 },
  trident: { n: 'Trident des abysses', d: 'L’arme la plus forte de l’archipel. Il revient toujours dans ta main.', tool: 'spear', power: 1, dmg: 58, dur: 1200, reach: 5, back: 1 },
  pearl: { n: 'Perle', d: 'Se cache dans les huîtres géantes.' }, corail_rouge: { n: 'Corail rouge', d: 'Pousse sur les récifs. Il apaise le venin.' }, orichalque: { n: 'Orichalque', d: 'Un métal vert qu’on ne trouve qu’au fond de la fosse.' },
  perle_noire: { n: 'Perle noire', d: 'Le trésor de la fosse. Dans ton sac : la pression ne te blesse plus jamais.' }, leurre: { n: 'Leurre de baudroie', d: 'Il brille encore.' }, gelee: { n: 'Gelée électrique', d: 'Elle picote les doigts.' },
};
export const SPECIES = {
  ange: { n: 'Poisson-ange', kind: 'fish', zone: 'sea', scape: ['recif'], rar: 1, w: 26, depth: [3, 16], len: 0.5, hp: 1, v: 1.9, school: 3, d: 'Rayé comme un tapis, il tourne autour des coraux.' },
  vieille: { n: 'Vieille des algues', kind: 'fish', zone: 'sea', scape: ['laminaires'], rar: 1, w: 26, depth: [3, 16], len: 0.65, hp: 2, v: 1.8, school: 2, d: 'Se confond avec les grandes algues brunes.' },
  merou: { n: 'Mérou', kind: 'fish', zone: 'sea', scape: ['roches'], rar: 2, w: 18, depth: [6, 20], len: 1.5, hp: 5, v: 1.7, school: 1, d: 'Un gros curieux qui vit sous les arches.' },
  turbot: { n: 'Turbot', kind: 'fish', zone: 'sea', scape: ['sable'], rar: 1, w: 22, depth: [6, 20], len: 0.8, hp: 2, v: 1.6, school: 1, d: 'Plat comme une assiette, couleur de sable.' },
  braisier: { n: 'Blennie des fumeurs', kind: 'fish', zone: 'sea', scape: ['fumeurs'], rar: 3, w: 20, depth: [6, 20], len: 0.5, hp: 2, v: 2, school: 3, d: 'Aime l’eau brûlante des cheminées.' },
  morue: { n: 'Morue pâle', kind: 'fish', zone: 'sea', scape: ['glace'], rar: 2, w: 22, depth: [5, 20], len: 0.95, hp: 3, v: 2.2, school: 4, d: 'Vit sous la glace, sans jamais se presser.' },
  silure: { n: 'Silure des racines', kind: 'fish', zone: 'sea', scape: ['vase'], rar: 2, w: 22, depth: [4, 16], len: 1.2, hp: 4, v: 1.6, school: 1, d: 'Tâte la vase avec ses moustaches.' },
  lanterne: { n: 'Poisson-lanterne', kind: 'fish', zone: 'sea', scape: ['fosse'], rar: 3, w: 26, depth: [17, 40], len: 0.3, hp: 1, v: 1.8, school: 9, d: 'Un banc de petites étoiles dans la fosse.' },
  vipere: { n: 'Poisson-dragon', kind: 'fish', zone: 'sea', scape: ['fosse'], rar: 4, w: 8, depth: [20, 40], len: 1.3, hp: 4, v: 2.4, school: 1, d: 'Des dents de verre et une ligne de feux bleus.' },
  murene: { n: 'Murène', kind: 'monster', zone: 'sea', rar: 2, hp: 46, v: 7, dmg: 15, drops: [['hide', 1, 2, 1], ['meat', 1, 2, 1]], d: 'Guette au fond de son trou. Elle ouvre la gueule avant de jaillir : recule, puis frappe quand elle est sortie.' },
  meduse: { n: 'Méduse électrique', kind: 'monster', zone: 'sea', rar: 2, hp: 15, v: 0.7, dmg: 9, drops: [['gelee', 1, 1, 0.7]], d: 'Dérive en banc. Elle s’illumine juste avant de décharger : garde tes distances.' },
  baudroie: { n: 'Baudroie abyssale', kind: 'monster', zone: 'sea', rar: 3, hp: 110, v: 5.4, dmg: 26, drops: [['leurre', 1, 1, 1], ['tooth', 1, 2, 1]], d: 'Sa petite lumière rose attire les curieux. Écarte-toi de côté quand elle charge.' },
  crabe_cuirasse: { n: 'Crabe cuirassé', kind: 'monster', zone: 'sea', rar: 3, hp: 130, v: 1.7, dmg: 20, drops: [['shell', 2, 3, 1], ['crabmeat', 3, 4, 1]], d: 'De face, rien ne le perce. Tourne autour de lui, ou frappe quand il lève les pinces.' },
  pieuvre: { n: 'Pieuvre géante', kind: 'monster', zone: 'sea', rar: 3, hp: 75, v: 3.2, dmg: 5, drops: [['pearl', 1, 1, 0.6], ['meat', 2, 3, 1]], d: 'Prend la couleur du rocher et t’agrippe. Deux bons coups lui font lâcher prise.' },
};
export const DEATHS = { pression: 'La pression des profondeurs t’a écrasé', scaphandre: 'Ton scaphandre n’avait plus d’air', fumeur: 'L’eau brûlante d’un fumeur t’a emporté' };
export const RECIPES = [
  { out: 'scaphandre', p: ['swamp', 4], c: 'gear', st: 'workbench', in: { copper: 10, hide: 4, resin: 4, quartz: 3, rope: 3 } },
  { out: 'reservoir', p: ['swamp', 4], c: 'gear', st: 'furnace', in: { orichalque: 4, copper: 4, shell: 1 } },
  { out: 'phare_abyssal', p: ['swamp', 4], c: 'gear', st: 'workbench', in: { leurre: 1, quartz: 2, copper: 2 } },
  { out: 'amulette_perle', p: ['swamp', 4], c: 'gear', st: 'furnace', in: { pearl: 4, silver: 2, rope: 1 } },
  { out: 'antidote', n: 2, c: 'gear', in: { corail_rouge: 2, gelee: 1 } },
];
const n = (o, k) => o[k] || 0;
export const QUESTS = [
  { after: 'Débarque sur les quatre îles', t: 'Fabrique un scaphandre', h: 'Quatre lieux de l’Île des Brumes en gardent le plan. La résine le rend étanche', p: (s) => [n(s.made, 'scaphandre'), 1] },
  { after: 'Fabrique un scaphandre', t: 'Descends dans la fosse', h: 'Le fond plonge entre les îles. Pars en pirogue, puis marche vers le noir', p: (s) => [n(s.did, 'fosse'), 1] },
  { after: 'Descends dans la fosse', t: 'Trouve le trésor de la fosse', h: 'Ouvre un coffre d’épave : il cache une carte des profondeurs', p: (s) => [n(s.did, 'tresor_fosse'), 1] },
];
