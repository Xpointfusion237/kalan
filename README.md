# KALAN

Plateforme de gestion scolaire multi-établissements, du préscolaire au secondaire.

## Architecture retenue

- **Frontend** : Next.js, React et TypeScript.
- **Backend managé** : Supabase (PostgreSQL, Auth, Storage et Edge Functions).
- **Hébergement applicatif et protection** : Cloudflare Workers.
- **Sécurité des données** : Row Level Security (RLS), contrôle d'accès par rôle et isolation par établissement.
- **Langues** : français, anglais et arabe (RTL).

## Modules prévus

- Administration des établissements, utilisateurs et rôles.
- Dossiers des élèves : photos, pièces administratives, inscriptions et historique.
- Dossiers du personnel : photos, contrats, qualifications et historique.
- Gestion pédagogique : classes, matières, emplois du temps, absences, notes et bulletins.
- Gestion financière : frais scolaires, paiements, reçus, impayés et rapports.
- Ressources humaines : contrats, congés, salaires, primes, retenues et bulletins de paie.
- Services : cantine, transport, bibliothèque et communication avec les familles.

## Principes de sécurité

- Chaque donnée métier est rattachée à un établissement.
- RLS est activé sur toutes les tables exposées.
- Les documents et photos sont stockés dans des espaces privés.
- Aucune clé secrète ou clé de service n'est enregistrée dans le dépôt.
- Les opérations financières sensibles sont validées côté serveur.
- Les données de démonstration sont séparées des données réelles.

## État du projet

Initialisation du dépôt et documentation d'architecture. Les environnements Supabase et Cloudflare ne sont pas encore configurés et aucune donnée réelle ne doit être ajoutée à ce stade.

## Développement

Le développement et les changements d'infrastructure seront réalisés après validation des comptes et environnements associés. Voir `docs/ARCHITECTURE.md` et `docs/SECURITY.md`.
