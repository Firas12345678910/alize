// Adresse du serveur en ligne. Vide : le bouton « Jouer en ligne » n'apparait pas. ?serveur=ws://localhost:8191 sert aux essais sur ce PC, jamais vers un autre hote.
const FIXE = 'wss://teach-knitting-nokia-purchased.trycloudflare.com'; const q = new URLSearchParams(location.search).get('serveur');
export const SERVEUR = q && /^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(q) ? q : import.meta.env.VITE_ALIZE_SERVEUR || FIXE;
