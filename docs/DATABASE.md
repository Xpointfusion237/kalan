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

- Row Level Security activée sur les 20 tables du schéma public.
- Isolation des données par `school_id`.
- Fonction de contrôle des rôles placée dans le schéma privé.
- Trois buckets privés : `kalan-student-files`, `kalan-staff-private` et `kalan-payroll-private`.
- Aucun bucket public.
- Les clés secrètes de service ne sont pas intégrées au code client.
- Les vérifications Supabase Security Advisors ne signalent aucune alerte au dernier contrôle.

## Migrations appliquées dans Supabase

1. `20261230192437_initial_school_management_schema`
2. `20261230192506_private_storage_and_role_policy_hardening`
3. `20261230192550_policy_and_foreign_key_index_hardening`
4. `20261230192609_remaining_tenant_indexes`
5. `20261230192828_fix_nullable_teacher_assignment` — correction de la suppression d'une affectation d'enseignant sans toucher à l'identifiant de l'établissement.
6. `20261230193000_restrict_financial_and_payroll_client_writes` — les paiements sont créés en attente et leur confirmation, ainsi que les écritures de paie, sont réservées au backend.

## Contrôles de performance

Les clés étrangères principales sont indexées. Deux alertes informatives d'indexation de `school_id` restent à traiter lors du prochain passage d'optimisation. Les alertes d'index inutilisés sont normales tant que la base ne contient pas encore de trafic métier.

## À faire avant ouverture aux établissements

- Provisionner le premier compte administrateur et le premier établissement par une procédure serveur contrôlée.
- Tester les politiques RLS avec plusieurs établissements et plusieurs rôles.
- Tester les politiques Storage avec plusieurs rôles.
- Déployer et tester l'application sur l'URL workers.dev.
- Ajouter les tests automatisés, sauvegardes et procédures de restauration.
