# KALAN — Base de données initiale

Projet Supabase : `aajrtgrobfkcmnmgdple`  
Région : `eu-west-3` (Paris)  
Devise par défaut : XOF  
Fuseau par défaut : Africa/Abidjan

## Modules déjà structurés

- Établissements, profils et affectations utilisateurs par rôle.
- Années scolaires, classes et inscriptions.
- Élèves, responsables légaux et personnel.
- Matières, évaluations, notes et présences.
- Factures et paiements (espèces, virement, Orange Money, MTN MoMo, Moov Money, Wave).
- Périodes de paie et bulletins de salaire.
- Métadonnées des documents.

## Sécurité

- Row Level Security activée sur toutes les tables du schéma public.
- Isolation des données par `school_id`.
- Fonction de contrôle des rôles placée dans le schéma privé.
- Documents stockés dans trois buckets privés distincts : élèves, personnel et paie.
- Aucun bucket public.
- Les clés secrètes de service ne sont pas intégrées au code client.

## Migrations appliquées

1. `20261230192437_initial_school_management_schema`
2. `20261230192506_private_storage_and_role_policy_hardening`
3. `20261230192550_policy_and_foreign_key_index_hardening`
4. `20261230192609_remaining_tenant_indexes`

## À faire avant ouverture aux établissements

- Provisionner le premier compte administrateur et le premier établissement par une procédure serveur contrôlée.
- Tester les politiques RLS avec plusieurs établissements et plusieurs rôles.
- Configurer les variables d’environnement de production dans Cloudflare.
- Déployer et tester l’application sur l’URL workers.dev.
- Ajouter les tests automatisés, sauvegardes et procédures de restauration.
