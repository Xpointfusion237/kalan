# Déploiement KALAN

## Cible

- Worker Cloudflare : `kalan-app`
- Dépôt : `Xpointfusion237/kalan`
- Branche de production : `main`
- Construction : `npm run build`
- Déploiement : `npm run deploy`
- Framework : Next.js avec l'adaptateur OpenNext pour Cloudflare Workers.

## Variables de construction

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NODE_ENV=production`

La clé publishable Supabase est conçue pour être utilisée côté navigateur. Aucune clé secrète de service n'est injectée dans le bundle public.

## État

La liaison GitHub/Cloudflare Workers Builds est enregistrée et un premier build a été demandé. Le Worker n'est pas considéré comme déployé tant que le build ne passe pas à l'état `success` et qu'un script `kalan-app` n'apparaît pas dans la liste des Workers.

## Vérification après build

1. Confirmer le résultat du build dans Cloudflare Workers Builds.
2. Vérifier que le Worker `kalan-app` est créé.
3. Vérifier son URL `workers.dev`.
4. Tester l'écran de connexion et la session Supabase.
5. Ne pas importer de données réelles avant les tests RLS et Storage.
