// Lieux a decouvrir : 6 par ile. r = rayon du replat ; site = ou le terrain doit les poser.
// site : 'summit' point le plus haut, 'high' plateau ou corniche en hauteur atteint par un sentier, 'inland' interieur, 'coast' pres du rivage, 'far' cote opposee au point d'arrivee habituel
export const PLACES = {
  main: [['ruines', 'Ruines du sommet', 'summit', 7], ['phare', 'Vieux phare', 'coast', 6], ['camp', 'Camp abandonné', 'inland', 6], ['cercle', 'Cercle de pierres', 'high', 7], ['cabane', 'Cabane du pêcheur', 'coast', 6], ['grandarbre', 'Grand arbre creux', 'far', 7]],
  volcano: [['autel', 'Autel du cratère', 'summit', 5], ['forge', 'Forge ancienne', 'high', 6], ['basalte', 'Orgues de basalte', 'coast', 7], ['mineurs', 'Camp des mineurs', 'inland', 6], ['geant', 'Squelette du géant', 'far', 8], ['tourbrulee', 'Tour brûlée', 'high', 6]],
  desert: [['temple', 'Temple ensablé', 'inland', 9], ['arche', 'Belvédère rouge', 'summit', 5], ['oasis', 'Oasis', 'inland', 8], ['caravane', 'Caravane échouée', 'far', 6], ['baleine', 'Os de la baleine', 'coast', 8], ['obelisque', 'Obélisque', 'high', 5]],
  swamp: [['pilotis', 'Village sur pilotis', 'coast', 9], ['idole', 'Idole moussue', 'inland', 6], ['passeur', 'Barque du passeur', 'far', 6], ['souche', 'Souche géante', 'inland', 7], ['cimetiere', 'Cimetière noyé', 'high', 7], ['sorciere', 'Hutte de la sorcière', 'summit', 6]],
  frost: [['observatoire', 'Observatoire gelé', 'summit', 6], ['navire', 'Navire pris dans la glace', 'coast', 9], ['igloo', 'Igloos', 'inland', 6], ['tourguet', 'Tour de guet', 'high', 5], ['source', 'Source chaude', 'inland', 7], ['monolithe', 'Monolithe bleu', 'far', 6]],
};
export const PLACE_NAME = {}; for (const [isl, L] of Object.entries(PLACES)) for (const [k, n] of L) PLACE_NAME[isl + '_' + k] = n;
