// À lancer avant chaque publication : change la version du cache pour que les téléphones reçoivent la mise à jour.
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const h = createHash('sha256'); JSON.parse(fs.readFileSync('contenu.json'));
for (const f of ['index.html', 'style.css', 'app.js', 'moteur.js', 'stockage.js', 'lien.js', 'micro.js', 'studio.js', 'studio/index.html', 'studio/studio.webmanifest', 'contenu.json', 'manifest.webmanifest']) h.update(fs.readFileSync(f, 'utf8').replace(/\r/g, ''));
const v = 'arabe-' + h.digest('hex').slice(0, 10);
fs.writeFileSync('sw.js', fs.readFileSync('sw.js', 'utf8').replace(/VERSION = '.*?'/, `VERSION = '${v}'`)); console.log(v);
