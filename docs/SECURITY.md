# Socle de sécurité KALAN

## Données et confidentialité

KALAN traite des données concernant des élèves mineurs, leurs responsables, des employés et des informations salariales. Le principe de minimisation des données s'applique : ne collecter que les informations nécessaires.

## Authentification et rôles

- Authentification via Supabase Auth.
- Rôles et appartenances stockés dans des tables contrôlées par le serveur.
- Ne jamais utiliser les métadonnées de profil modifiables par l'utilisateur pour accorder des droits.
- Prévoir les rôles : administrateur plateforme, administrateur établissement, direction, secrétariat, éducateur, enseignant, trésorier, RH, parent et élève selon les besoins.
- Les permissions sont définies par action et périmètre d'établissement.

## PostgreSQL et RLS

- Activer RLS sur chaque table du schéma exposé.
- Refuser par défaut tout accès non explicitement autorisé.
- Vérifier les opérations SELECT, INSERT, UPDATE et DELETE séparément.
- Pour UPDATE, contrôler USING et WITH CHECK.
- Tester systématiquement l'étanchéité entre deux établissements.
- Protéger les vues et fonctions qui pourraient contourner RLS.

## Storage

- Buckets privés uniquement pour les documents personnels.
- Politiques de stockage vérifiant le rôle, l'établissement et le dossier.
- Taille et types MIME limités.
- Noms de fichiers aléatoires ou identifiants non prédictibles.
- Téléchargements via URL signées de courte durée ou serveur autorisé.

## Secrets

- Ne jamais committer les mots de passe, tokens, clés secrètes ou clés de service.
- La clé Supabase publishable peut être utilisée côté client avec RLS correctement configuré.
- La clé Supabase secret/service-role reste exclusivement côté serveur.
- Les secrets Cloudflare sont configurés dans les paramètres sécurisés du Worker.

## Finance et paie

- Accès restreint aux données de rémunération.
- Historique des modifications des montants et statuts.
- Transactions idempotentes et journalisées.
- Les confirmations de paiement proviennent d'une vérification serveur, jamais d'un formulaire navigateur seul.

## Mise en production

Avant ouverture aux établissements : tests automatisés RLS, audit des politiques Storage, contrôle des dépendances, sauvegarde et restauration testée, vérification des journaux et procédure de gestion des incidents.
