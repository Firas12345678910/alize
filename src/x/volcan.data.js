// Donnees du module volcan (voir CONTRAT4.md). Aucun import.
export const ITEMS = { basalte: { n: 'Bloc de basalte', d: 'Lourd et brûlant. Resserre la gueule d’un évent.', max: 6 }, coeur_cendre: { n: 'Cœur de cendre', d: 'Dans ton sac, il te tient chaud : le froid de l’Île Blanche ne te mord plus.', max: 1 } };
export const SPECIES = {}, DEATHS = { bombe_lave: 'Une bombe de lave t’a écrasé', mer_bouillante: 'La mer bouillante t’a emporté', vapeur: 'Le jet de vapeur t’a brûlé vif' };
export const RECIPES = [];
export const QUESTS = [
  { after: 'Complète ton index', t: 'Rouvre un évent du volcan', h: 'Île de Cendre : reste assez longtemps, et le volcan s’éveillera', p: (s) => [Math.min(1, Math.max(s.did.event || 0, s.did.volcan_calme || 0)), 1] },
  { after: 'Rouvre un évent du volcan', t: 'Apaise le volcan', h: 'Trois évents, puis trois coups de gong à l’autel du cratère', p: (s) => [Math.min(1, s.did.volcan_calme || 0), 1] },
];
