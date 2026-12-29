// Donnees du module tribu : les Croque-Brume, cannibales de l'Ile des Brumes, leurs pieges et leurs objets. Aucun import.
export const ITEMS = {
  masque_brume: { n: 'Masque de Croque-Brume', d: 'Dans ton sac : les Croque-Brume te laissent approcher et hésitent avant d’attaquer.', max: 1 },
  sarbacane: { n: 'Sarbacane', d: 'Clic droit pour souffler un dard. Silencieuse et précise.', max: 1 },
  dard: { n: 'Dard', d: 'Se tire à la sarbacane. Un dard qui manque sa cible se ramasse.', dmg: 15 },
};
export const SPECIES = {
  croque: { n: 'Croque-Brume', kind: 'monster', zone: 'swamp', rar: 2, hp: 46, v: 4.8, dmg: 13, drops: [['tooth', 1, 1, 0.6], ['rope', 1, 2, 0.7], ['resin', 1, 1, 0.35], ['masque_brume', 1, 1, 0.08]], d: 'Cannibale masqué de boue et d’écorce. Il se tapit dans un buisson, qui remue un peu.' },
  souffleur: { n: 'Souffleur de brume', kind: 'monster', zone: 'swamp', rar: 3, hp: 32, v: 4.4, dmg: 5, poison: 3, drops: [['dard', 3, 5, 1], ['venom', 1, 1, 0.6], ['sarbacane', 1, 1, 0.35]], d: 'Garde ses distances. Ses dards engourdissent les jambes.' },
  grandmasque: { n: 'Grand Masque', kind: 'monster', zone: 'swamp', rar: 4, hp: 170, v: 3.7, dmg: 23, drops: [['masque_brume', 1, 1, 1], ['jade', 2, 3, 1], ['gold', 1, 2, 1], ['tooth', 2, 3, 1]], d: 'Le chef des Croque-Brume. Il remue la grande marmite et attend un invité.' },
};
export const DEATHS = { croque: 'Les Croque-Brume t’ont mis à la marmite', grandmasque: 'Le Grand Masque t’a servi au dîner', dard: 'Un dard empoisonné t’a endormi pour de bon', pieux: 'Tu es tombé sur des pieux', tronc: 'Un tronc balancier t’a fauché', collet: 'Un collet t’a pris par le pied' };
export const RECIPES = [
  { out: 'sarbacane', p: ['swamp', 2], c: 'tools', st: 'workbench', in: { wood: 3, resin: 1, rope: 1 } },
  { out: 'dard', n: 4, c: 'tools', in: { wood: 1, feather: 1 } },
];
const did = (s, k) => s.did[k] || 0;
export const QUESTS = [
  { after: 'Débarque sur les quatre îles', t: 'Surprends un Croque-Brume', h: 'Île des Brumes : un buisson remue sans vent ? Frappe-le le premier', p: (s) => [Math.min(1, did(s, 'tribu_surprise')), 1] },
  { after: 'Surprends un Croque-Brume', t: 'Vole le trésor des Croque-Brume', h: 'Leur camp brûle d’un feu vert, à l’intérieur de l’Île des Brumes', p: (s) => [did(s, 'tribu_tresor'), 1] },
];
