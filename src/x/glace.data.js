// Donnees du module glace (voir CONTRAT4.md). Aucun import.
export const ITEMS = {
  givracier: { n: 'Givracier', d: 'Un métal bleu, plus froid que la glace. Il n’affleure qu’au pied de la grande montagne de l’Île Blanche.' },
  piolets: { n: 'Piolets', d: 'Clic gauche contre une paroi de l’Île Blanche pour t’accrocher, puis avance pour monter.', tool: 'pick', power: 2, tier: 1, dmg: 14, dur: 240 },
  crampons: { n: 'Crampons', d: 'Dans ton sac : grimper te fatigue presque deux fois moins.', max: 1 },
};
export const SPECIES = {}, DEATHS = { stalactite: 'Une stalactite t’a fauché sur la paroi' };
export const RECIPES = [{ out: 'piolets', c: 'tools', st: 'workbench', in: { givracier: 4, wood: 2, rope: 2 } }];
export const QUESTS = [
  { after: 'Débarque sur les quatre îles', t: 'Fabrique des piolets', h: 'Mine le givracier bleu au pied de la grande montagne de l’Île Blanche. Établi requis', p: (s) => [Math.min(s.made.piolets || 0, 1), 1] },
  { after: 'Fabrique des piolets', t: 'Entre dans une grotte de la montagne', h: 'Suis la glace claire. Reprends ton souffle sur chaque corniche', p: (s) => [Math.min(s.did.grotte_flanc || 0, 1), 1] },
];
