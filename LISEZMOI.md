# Arabe de Damas

Application web pour apprendre à parler l’arabe syrien, 15 minutes par jour. Elle fonctionne sur téléphone et ordinateur, sans compte, et hors connexion une fois ouverte.

- **Corriger le contenu** : tout est dans `contenu.json`, une expression par ligne. `pr` prononciation, `ar` arabe, `f` forme féminine comme dans le guide, `fComplet` forme féminine entière, `fr` sens, `rep` réponses, `sem` semaine, `averifier` ce qui doit être relu. Ne pas changer les `id` : la progression y est attachée.
- **Essayer sur le PC** : `node outils/serveur.mjs`, puis http://localhost:4317
- **Tester** : `npm test`
- **Avant chaque publication** : `node outils/publier.mjs`, sinon les téléphones gardent l’ancienne version.

## Le Studio

`studio/` est une seconde app, qui sert seulement à enregistrer les voix. Elle les envoie, avec les corrections, dans le dépôt privé `arabe-voix` ; l’app les reprend à l’ouverture (`lien.js`). Il faut une clé GitHub limitée à ce dépôt (Contents : lecture et écriture), collée dans Réglages. Elle reste sur l’appareil : elle n’est ni dans ce code, ni dans la sauvegarde exportée.

La progression reste sur l’appareil. Sans clé, rien n’est envoyé.
