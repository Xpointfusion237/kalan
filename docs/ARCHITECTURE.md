# Architecture technique de KALAN

## 1. Vue d'ensemble

Navigateur -> Cloudflare DNS/TLS/WAF -> Cloudflare Workers (application Next.js) -> Supabase.

Supabase fournit PostgreSQL, Auth, Storage privé et Edge Functions. Cloudflare héberge l'application et protège son exposition publique. PostgreSQL reste la source de vérité des données métier.

## 2. Frontend

- Next.js + React + TypeScript.
- Interface responsive, accessible et adaptée aux ordinateurs, tablettes et téléphones.
- Tailwind CSS et composants accessibles.
- Internationalisation : français, anglais et arabe avec prise en charge RTL.
- Graphiques : Apache ECharts.
- Client Supabase officiel et gestion des sessions SSR avec les bibliothèques officielles adaptées à Next.js.

## 3. Backend Supabase

- PostgreSQL pour les données relationnelles.
- Supabase Auth pour l'identité et les sessions.
- Row Level Security pour les autorisations au niveau des lignes.
- Storage privé pour photos, pièces, contrats, bulletins scolaires et bulletins de paie.
- Edge Functions pour les opérations serveur et intégrations externes.

Les règles métier sensibles ne doivent pas dépendre uniquement du masquage des composants de l'interface.

## 4. Hébergement Cloudflare

- Cloudflare Workers pour exécuter l'application web.
- DNS et TLS pour le domaine.
- WAF et règles de sécurité adaptées.
- Observabilité activée pour les déploiements de production.
- Les secrets sont configurés dans l'environnement Cloudflare, jamais dans Git.

La méthode de déploiement Next.js sera fixée après validation du compte Cloudflare et vérification de compatibilité du framework choisi.

## 5. Isolation multi-établissements

Les tables métier portent un school_id non nul lorsque leur portée est un établissement. Les appartenances et rôles sont stockés côté serveur dans des tables protégées. Les politiques RLS contrôlent l'accès à chaque ligne.

Les métadonnées modifiables par l'utilisateur ne sont jamais utilisées comme source d'autorisation. Les accès transversaux de l'administration centrale sont explicites, limités et journalisés.

## 6. Documents

Les photos et documents sont stockés dans des buckets privés Supabase Storage. Les chemins incluent l'identifiant de l'établissement et du dossier concerné. Les politiques Storage vérifient l'appartenance et le rôle avant lecture, ajout ou suppression.

Les documents confidentiels, notamment les bulletins de paie, ne sont jamais exposés par URL publique permanente.

## 7. Modules métier

- Référentiel des établissements et années scolaires.
- Comptes, rôles et affectations.
- Élèves, responsables légaux et dossiers.
- Personnel, contrats et dossiers RH.
- Classes, matières, inscriptions et emplois du temps.
- Présences, évaluations et bulletins.
- Frais, paiements, reçus et rapprochements.
- Paie, bulletins de salaire et historique.
- Cantine, transport, bibliothèque et communication.

## 8. Paiements

Les fournisseurs Mobile Money sont intégrés via des adaptateurs séparés. Une transaction n'est considérée comme payée qu'après vérification serveur auprès du prestataire ou d'un agrégateur. Les notifications entrantes sont authentifiées et dédupliquées.

## 9. Environnements

Séparer développement, préproduction et production. Ne jamais tester les migrations ou politiques de sécurité directement sur une base contenant des données réelles sans sauvegarde et procédure de retour arrière.
