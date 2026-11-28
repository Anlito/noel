# Déployer les listes de cadeaux multiples

L’application multi-familles doit être active. Ce déploiement contient une nouvelle migration SQL et une mise à jour de GitHub Pages. Les fonctions Edge d’authentification et de compte peuvent continuer à servir la même version.

## 1. Vérifier le projet Supabase

Ouvre le projet Supabase de Lé Kdo 2 Noyel, puis **SQL Editor → New query**. Exécute :

```sql
select public.mf_status();
```

Le résultat doit contenir `"enabled": true` et `"version": 2`. Si `"multiple_lists": true` est déjà présent, passe à la vérification SQL de l’étape 2.

Si tu disposes d’un environnement de test ou d’une copie de la base, tu peux y appliquer d’abord la migration. En production, choisis un moment calme si tu souhaites comparer les totaux avant et après.

```sql
select
  (select count(*) from noel_private.lists) as listes,
  (select count(*) from noel_private.gifts) as cadeaux,
  (select count(*) from noel_private.reservations) as reservations,
  (select count(*) from noel_private.publications) as partages,
  (select count(*) from noel_private.managers) as gestionnaires;
```

## 2. Installer la migration

1. Depuis la branche de la pull request, ouvre [2026112801_multiple_lists.sql](supabase/migrations/2026112801_multiple_lists.sql).
2. Copie le fichier entier dans une nouvelle requête du **SQL Editor**, puis clique sur **Run**. Ce projet a été activé via le tableau de bord. Exécute uniquement ce nouveau fichier.
3. Relance `select public.mf_status();` et vérifie la présence de `"multiple_lists": true`. Si tu as relevé les totaux à l’étape 1, compare-les. Ils doivent être identiques en l’absence d’activité pendant le déploiement.
4. Si Supabase signale une erreur, relève le premier message. La migration est transactionnelle. Corrige l’écart de schéma avant de publier la partie web.

Les listes existantes deviennent « Liste principale ». Leurs identifiants restent les mêmes, ainsi que ceux des cadeaux, des réservations, des partages et des délégations.

## 3. Publier l’interface

Dans la pull request, clique sur **Ready for review**, puis fusionne-la dans `main`. Dans GitHub, ouvre **Actions** et attends la fin du déploiement GitHub Pages. Recharge ensuite [Lé Kdo 2 Noyel](https://anlito.github.io/noel/) et ouvre **Menu → Mes listes**. Si l’application a été installée sur ton téléphone, ferme-la et ouvre-la de nouveau.

## 4. Vérifier avec des comptes de test

1. Ouvre une liste principale et vérifie la présence des anciennes idées et des familles déjà sélectionnées.
2. Crée une liste, renomme-la et duplique-la. La copie démarre en privé, avec des idées indépendantes disponibles à la réservation.
3. Copie une idée, puis déplace-en une autre vers une seconde liste du même destinataire. L’idée déplacée garde son identifiant et sa réservation éventuelle.
4. Publie une liste dans deux familles. Avec un compte dans chaque famille, vérifie que les deux voient la même réservation et que le destinataire adulte ne la voit pas. Retire ensuite une famille et vérifie la disparition de la liste pour ses membres.
5. Dans **Mes enfants**, crée une seconde liste pour un enfant. Publie-la et, si nécessaire, délègue sa gestion depuis la liste. Vérifie que le compte délégué peut gérer les idées de cette liste.
6. Supprime une liste de test. La suppression efface ses idées et réservations après confirmation. Pour supprimer la dernière liste d’un destinataire, crée d’abord une autre liste. Si tu supprimes la liste principale, une des listes restantes devient principale.

Le transfert d’idées est limité aux listes d’un même destinataire pour conserver les droits de gestion et la confidentialité des réservations. Les droits de réservation déjà en vigueur pour les adultes et les gestionnaires d’enfants sont conservés.
