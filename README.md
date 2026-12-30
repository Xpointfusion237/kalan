# KALAN

Plateforme de gestion scolaire multi-établissements, du préscolaire au secondaire.

## Architecture retenue

- **Application** : Next.js 16, React 19 et TypeScript.
- **Authentification et données** : Supabase Auth et PostgreSQL.
- **Stockage** : Supabase Storage, buckets privés.
- **Hébergement cible** : Cloudflare Workers via OpenNext.
- **Sécurité** : RLS, rôles par établissement et séparation stricte des documents sensibles.
- **Langues prévues** : français, anglais et arabe (RTL).

## Environnements

- Dépôt GitHub : https://github.com/Xpointfusion237/kalan
- Projet Supabase : `KALAN` — région `eu-west-3` (Paris).
- Projet Supabase précédent `weli` : mis en pause.
- Cloudflare : liaison GitHub Workers Builds enregistrée pour le Worker `kalan-app` ; le premier build est en attente, donc aucune URL publique n'est encore confirmée.

## Base de données initialisée

Les tables de base couvrent :
- établissements, profils et rôles ;
- années scolaires, classes et inscriptions ;
- élèves, responsables légaux et personnel ;
- matières, évaluations, notes et présences ;
- factures, paiements et moyens de paiement ivoiriens ;
- périodes de paie, bulletins de salaire et documents.

RLS est activé sur les 20 tables publiques. Les analyses de sécurité Supabase ne remontent actuellement aucune alerte. Les documents sont séparés dans trois buckets privés : `kalan-student-files`, `kalan-staff-private` et `kalan-payroll-private`.

Voir `docs/DATABASE.md` pour les détails de la base et les migrations appliquées.

## Application

Le dépôt contient le premier socle Next.js :
- écran de connexion par e-mail/mot de passe ;
- client Supabase navigateur et serveur ;
- actualisation des sessions ;
- page d'accueil protégée du tableau de bord ;
- configuration OpenNext et Wrangler pour Cloudflare Workers.

Les identifiants publics Supabase sont à renseigner dans les variables d'environnement de déploiement. Aucune clé secrète n'est versionnée dans Git.

## Étapes restantes avant mise en service

1. Créer le compte propriétaire initial et rattacher le premier établissement via une procédure serveur sécurisée.
2. Connecter le dépôt à Cloudflare Workers Builds et déployer le Worker `kalan-app`.
3. Configurer les variables de production et vérifier l'authentification de bout en bout.
4. Ajouter les modules métier, tests automatisés, sauvegardes et procédures de restauration.

Aucune donnée réelle d'élève ou de personnel ne doit être importée avant les tests d'accès et de confidentialité.
