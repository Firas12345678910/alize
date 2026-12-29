// Taille du monde, partagee par tous les modules (metres, grille 1 m)
export const WORLD = 704, HALF = WORLD / 2, EDGE = HALF - 10;
// Pente (metres montes par metre) : au-dela de SLOPE_MAX le joueur ne monte plus et glisse. Les sentiers restent sous SLOPE_PATH.
export const SLOPE_MAX = 1.05, SLOPE_PATH = 0.55;
