// Vérifie que chaque prononciation, arabe et réponse de contenu.json existe tel quel dans le guide.
import fs from 'node:fs';
const g = fs.readFileSync(process.argv[2], 'utf8').replace(/\s+/g, ' ');
const c = JSON.parse(fs.readFileSync('contenu.json', 'utf8'));
let n = 0, bad = 0; const frHors = [];
const voir = (o, id) => { for (const k of ['pr', 'ar', 'f']) if (o[k]) { n++; if (!g.includes(o[k])) { bad++; console.log('ABSENT', id, k, o[k]); } } if (o.fr && !g.toLowerCase().includes(o.fr.toLowerCase())) frHors.push(o.fr); };
for (const i of c.expressions) { voir(i, i.id); (i.rep || []).forEach(r => voir(r, i.id)); if (i.ex) voir(i.ex, i.id); }
for (const d of c.dialogues) d.lignes.forEach(l => voir(l, l.id));
console.log(n, 'textes syriens vérifiés,', bad, 'absents du guide');
if (process.argv[3]) { console.log('FR reformulés :', frHors.join(' | ')); }
process.exitCode = bad ? 1 : 0;
