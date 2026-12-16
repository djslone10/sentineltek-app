# SentinelTek — Portail Web PC + APK Android NFC & GPS

Projet complet inspiré de **GuardTek (Post + mPost)** permettant :
- **Sur PC (Portail Web)** : carte GPS temps réel OpenStreetMap, création de sites/pointeaux NFC/parcours programmés, gestion des comptes utilisateurs, main courante, alertes SOS et export CSV.
- **Sur téléphone Android (APK natif)** : lecture matérielle des badges/pointeaux NFC (`@capgo/capacitor-nfc`), géolocalisation GPS continue (`@capacitor/geolocation`), déclaration d'incidents avec appareil photo, bouton SOS/PTI et file hors-ligne.

---

## 1. Obtenir le fichier `.apk` Android sans installer Android Studio (via GitHub Actions)

1. Créez un compte gratuit sur https://github.com et créez un nouveau dépôt (ex. `sentineltek-app`).
2. Décompressez ce fichier ZIP et téléversez tous les fichiers à la racine du dépôt GitHub (y compris le dossier caché `.github/workflows/build-apk.yml`).
3. Sur GitHub, ouvrez l'onglet **Actions** &rarr; cliquez sur **Build Android APK (SentinelTek mPost)**.
4. Une fois le voyant vert apparu (2 à 3 minutes), cliquez sur l'exécution puis téléchargez **SentinelTek-mPost-APK** en bas de la page.
5. Transférez le fichier `.apk` sur votre téléphone Android, ouvrez-le et autorisez l'installation depuis des sources inconnues.

---

## 2. Afficher le portail sur une page Web depuis un PC (via Vercel, gratuit)

1. Créez un compte gratuit sur https://vercel.com avec votre compte GitHub.
2. Cliquez sur **Add New... &rarr; Project** et importez votre dépôt `sentineltek-app`.
3. Cliquez sur **Deploy** (Framework Vite détecté automatiquement).
4. En 1 minute, vous obtenez une adresse HTTPS (ex. `https://sentineltek-app.vercel.app`) accessible depuis n'importe quel PC.

---

## 3. Relier le téléphone Android et la page Web PC en temps réel (Supabase, gratuit)

1. Créez un projet gratuit sur https://supabase.com.
2. Dans Supabase, ouvrez **SQL Editor &rarr; New Query**, collez le contenu du fichier `supabase/schema.sql`, puis cliquez sur **Run**.
3. Allez dans **Project Settings &rarr; API** et copiez votre **Project URL** ainsi que la clé **anon / public**.
4. Cliquez sur le bouton **Configurer Cloud** en haut à droite de la page Web PC ET dans l'application Android, puis collez ces deux informations.

Vos scans NFC, positions GPS, incidents avec photos et alertes SOS apparaissent désormais instantanément sur le PC !
