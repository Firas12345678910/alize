// Donnees du module desert (voir CONTRAT4.md). Aucun import.
export const ITEMS = { cheche: { n: 'Chèche', d: 'Dans ton sac, il ralentit la chaleur de l’Île Rouge.', max: 1 } };
export const SPECIES = {}, DEATHS = { chaleur: 'La chaleur de l’Île Rouge t’a terrassé' };
export const RECIPES = [{ out: 'cheche', c: 'gear', in: { fiber: 8, leaf: 2 } }];
export const QUESTS = [
  { after: 'Débarque sur une autre île', t: 'Trouve une vraie oasis', h: 'Île Rouge : les oiseaux ne tournent qu’au-dessus des eaux sûres', p: (s) => [Math.min(1, s.did.oasis_eau || 0), 1] },
  { after: 'Fonds du fer', t: 'Démasque deux mirages', h: 'Île Rouge : un mirage n’a pas d’ombre. Approche-toi pour en être sûr', p: (s) => [Math.min(2, s.did.oasis_mirage || 0), 2] },
];
