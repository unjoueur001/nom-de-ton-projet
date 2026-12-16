# Gérer les publications

Les publications affichées sur le site sont définies dans `publications.json`.
Pour en ajouter ou en modifier une, éditez ce fichier dans GitHub et enregistrez
les changements sur la branche `master`. Le site sera ensuite redéployé par
GitHub Actions.

Le fichier contient une liste JSON. Chaque publication utilise ces champs :

- `author`, `title`, `description` et `date` sont obligatoires.
- `date` doit être au format `AAAA-MM-JJ`.
- `images` est une liste facultative d’images avec un chemin `src` et un texte
  alternatif `alt`. Placez les images dans `V°6/` ou utilisez une adresse HTTPS.
- `files` et `links` sont des listes facultatives d’éléments contenant un
  `label` et une adresse `url` en HTTPS.

Exemple à copier dans la liste de `publications.json` :

```json
{
  "author": "Unjoueur001",
  "title": "Titre de la publication",
  "description": "Présentez votre projet ici.",
  "date": "2026-12-16",
  "images": [
    {
      "src": "2026-12-08_18.03.08.png",
      "alt": "Description de l’image"
    }
  ],
  "files": [],
  "links": [
    {
      "label": "Dépôt GitHub",
      "url": "https://github.com/unjoueur001/nom-de-ton-projet"
    }
  ]
}
```

Pour ajouter plusieurs publications, séparez les objets par une virgule. Ne
laissez pas de virgule après le dernier objet. Le JSON doit rester valide.
