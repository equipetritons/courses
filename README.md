# Le panier — listes de courses locales

Une petite application de courses en français, sans dépendance à installer. Créez plusieurs listes, ajoutez et modifiez des articles, indiquez une quantité et cochez ce que vous avez acheté. Les données sont conservées dans un fichier sur votre ordinateur — pas dans le stockage du navigateur et aucun compte ou service externe n’est utilisé.

## Prérequis

- Node.js **20 ou plus récent** (version LTS conseillée)
- Git, uniquement pour publier le projet sur GitHub

## Démarrer l’application

1. Clonez ou téléchargez le dépôt, puis ouvrez un terminal dans le dossier.
2. Vérifiez Node.js : `node --version`
3. Lancez le serveur :

   ```bash
   node server.js
   ```

4. Ouvrez http://127.0.0.1:3000 dans votre navigateur.
5. Pour arrêter le serveur, faites `Ctrl+C` dans le terminal.

Aucune commande `npm install` n’est nécessaire. Le serveur est limité à cet ordinateur par défaut. Ne l’exposez pas directement sur Internet.

## Données et confidentialité

Au premier démarrage, le serveur crée `data/lists.json`. Vos listes y sont enregistrées, pas dans le navigateur. Ce fichier est exclu de Git par `.gitignore`. Ne le publiez jamais sur GitHub : le dépôt peut être public. `data/lists.example.json` est un exemple vide.

Pour sauvegarder les listes, arrêtez le serveur et faites une copie de `data/lists.json`. Pour restaurer, serveur arrêté, remettez la copie à cet emplacement. Toute personne ayant accès à votre ordinateur peut lire le fichier.

## Fonctionnalités

- Créer, sélectionner, renommer et supprimer plusieurs listes.
- Ajouter, modifier et supprimer des articles.
- Indiquer les quantités et cocher les articles achetés.
- Interface adaptée aux écrans mobiles.

Les noms de listes sont limités à 60 caractères, les articles à 100 caractères. Les quantités acceptent un nombre et une unité simple, par exemple `2` ou `500 g`.

## Structure

```text
.
├── data/
│   └── lists.example.json
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── server.js
└── .gitignore
```
