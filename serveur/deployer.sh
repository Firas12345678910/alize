#!/usr/bin/env bash
# Installe (ou met a jour) le serveur en ligne d'Alize sur Google Cloud. A lancer dans Google Cloud Shell : bash deployer.sh
set -euo pipefail
cd "$(dirname "$0")"
REGION="${REGION:-europe-west1}"; NOM=alize-serveur
DUREE_H="${DUREE_H:-2}" # heures d'ouverture apres l'installation ; DUREE_H=0 : sans limite. Relancer le script rouvre le serveur, les mondes sont gardes.
[[ "$DUREE_H" =~ ^[0-9]+$ ]] || { echo "DUREE_H doit etre un nombre entier d'heures"; exit 1; }
fin() { if [ "$DUREE_H" = 0 ]; then echo 0; else echo $(( $(date +%s) + DUREE_H * 3600 )); fi; }
PROJET="${PROJET:-$(gcloud config get-value project 2>/dev/null)}"
if [ -z "$PROJET" ] || [ "$PROJET" = "(unset)" ]; then echo "Choisis d'abord ton projet : gcloud config set project ID_DU_PROJET"; exit 1; fi
if [ "$(gcloud billing projects describe "$PROJET" --format='value(billingEnabled)' 2>/dev/null || true)" = "False" ]; then echo "La facturation n'est pas activee sur $PROJET : https://console.cloud.google.com/billing/linkedaccount?project=$PROJET"; exit 1; fi
echo "Projet : $PROJET   Region : $REGION"
echo "1/5 Services Google"; gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com firestore.googleapis.com --project "$PROJET"
echo "2/5 Base de donnees"
if ! gcloud firestore databases describe --database='(default)' --project "$PROJET" >/dev/null 2>&1; then gcloud firestore databases create --location="$REGION" --type=firestore-native --project "$PROJET"; fi
for c in comptes codes mondes etats sacs; do gcloud firestore indexes fields update z --collection-group="$c" --disable-indexes --async --quiet --project "$PROJET" >/dev/null 2>&1 || true; done
echo "3/5 Droits"
SA="$NOM@$PROJET.iam.gserviceaccount.com"; NUM="$(gcloud projects describe "$PROJET" --format='value(projectNumber)')"
gcloud iam service-accounts describe "$SA" --project "$PROJET" >/dev/null 2>&1 || { gcloud iam service-accounts create "$NOM" --display-name="Serveur Alize" --project "$PROJET"; sleep 15; }
gcloud projects add-iam-policy-binding "$PROJET" --member="serviceAccount:$SA" --role=roles/datastore.user --condition=None --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJET" --member="serviceAccount:$NUM-compute@developer.gserviceaccount.com" --role=roles/run.builder --condition=None --quiet >/dev/null
echo "4/5 Mise en ligne (quelques minutes)"
# une seule instance : tous les joueurs d'un monde doivent etre au meme endroit ; zero quand personne ne joue
deployer() { gcloud run deploy "$NOM" --source . --project "$PROJET" --region "$REGION" --service-account "$SA" --allow-unauthenticated --min-instances 0 --max-instances 1 --concurrency 500 --cpu 1 --memory 512Mi --timeout 3600 --no-cpu-throttling --set-env-vars "STOCK=firestore,FIN=$(fin)" --quiet; }
deployer || { echo "Les droits mettent parfois deux minutes a arriver. Nouvel essai..."; sleep 120; deployer; }
# l'installation prend du temps : le compte a rebours repart de maintenant
F="$(fin)"; gcloud run services update "$NOM" --project "$PROJET" --region "$REGION" --update-env-vars "FIN=$F" --quiet >/dev/null
echo "5/5 Verification"
URL="$(gcloud run services describe "$NOM" --project "$PROJET" --region "$REGION" --format='value(status.url)')"
curl -fsS --retry 5 --retry-all-errors "$URL/" && echo
echo; echo "C'est en ligne. Adresse a donner a Claude : $URL"
[ "$F" = 0 ] || echo "Fermeture automatique : $(TZ=Europe/Paris date -d "@$F" '+%d/%m a %H:%M') (heure de Paris)"
