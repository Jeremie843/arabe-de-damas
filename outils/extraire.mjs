// Extrait le contenu du guide (Markdown) vers contenu.json. Usage : node outils/extraire.mjs guide.md
// N'a servi qu'à la création : ensuite, contenu.json se corrige directement.
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2], 'utf8').replace(/\r/g, '').replace(/\u00a0/g, ' ');
const lignes = src.split('\n');
const AR = /[\u0600-\u06ff]/;
const propre = s => s.trim().replace(/\s+/g, ' ');
const norm = s => propre(s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[?!.…«»,;:]/g, ''));
const maj = s => s.charAt(0).toUpperCase() + s.slice(1);

function section(titre, partie = 0) {
  let i = lignes.findIndex((l, n) => n >= partie && /^#+ /.test(l) && l.replace(/^#+ /, '').startsWith(titre));
  if (i < 0) throw Error('Section absente : ' + titre);
  const out = [];
  for (i++; i < lignes.length && !/^#+ /.test(lignes[i]); i++) out.push(lignes[i]);
  return out;
}
const cellules = l => l.trim().replace(/^\||\|$/g, '').split('|').map(propre);
function tables(ls) {
  const ts = []; let t = null;
  for (const l of ls) {
    if (l.startsWith('|')) { if (!t) ts.push(t = []); if (!/^\|[-|]+\|$/.test(l.trim())) t.push(cellules(l)); }
    else t = null;
  }
  return ts;
}
const p3 = lignes.findIndex(l => l.startsWith('# Partie 3'));
const p2 = lignes.findIndex(l => l.startsWith('# Partie 2'));
const table = (titre, p = p2, n = 0) => tables(section(titre, p))[n].slice(1);

// Remet la forme « f. » (souvent un seul mot) à sa place dans l'expression entière.
function feminin(base, frag) {
  const mots = base.split(' ');
  for (const f of frag.split(', ')) {
    const fs_ = f.split(' '); let best = -1, pos = 0;
    for (let i = 0; i + fs_.length <= mots.length; i++) {
      let s = 0;
      fs_.forEach((w, k) => { const b = mots[i + k]; let c = 0; while (c < w.length && w[c] === b[c]) c++; s += c / Math.max(w.length, 1); });
      if (s > best) { best = s; pos = i; }
    }
    fs_.forEach((w, k) => { const v = mots[pos + k].match(/[,;]$/); mots[pos + k] = w + (v ? v[0] : ''); });
  }
  return mots.join(' ');
}
// « **pr** ar (f. x) : sens » , éventuellement plusieurs par cellule
function formes(cell) {
  const out = [];
  const re = /\*\*(.+?)\*\*\s*([\u0600-\u06ff][\u0600-\u06ff\s]*)?(?:\(([^)]*)\))?/g;
  for (const m of cell.matchAll(re)) {
    const o = { pr: m[1] }; if (m[2]) o.ar = propre(m[2]).replace(/،$/, '');
    let g = m[3];
    if (g) {
      const x = g.match(/^(f\.|une femme dit|défunte :)\s*(.+)$/);
      if (!x) throw Error('Parenthèse inconnue : ' + cell);
      o.f = x[2]; o.fComplet = feminin(o.pr, x[2]);
      if (x[1] !== 'f.') o.fQui = x[1] === 'défunte :' ? 'pour une défunte' : 'si c’est une femme qui parle';
    }
    out.push(o);
  }
  const sens = cell.match(/ : ([^*]+)$/);
  if (sens && out.length) out[0].fr = maj(sens[1]);
  return out;
}

const items = [], ids = new Set();
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, 'q').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function ajoute(o) {
  if (items.some(i => i.pr === o.pr && norm(i.fr) === norm(o.fr) && i.type !== 'replique' && o.type !== 'replique')) return;
  let id = o.theme + '.' + slug(o.pr), k = 2; const b = id;
  while (ids.has(id)) id = b + '-' + k++;
  ids.add(id);
  for (const x of Object.keys(o)) if (o[x] === undefined || o[x] === '') delete o[x];
  items.push({ id, ...o });
}
const FR_AJOUTE = new Set(['avoir', 'vouloir', 'verbes', 'verbes-2', 'passe', 'aller-present', 'aller-futur', 'aller-passe']);
const themes = [
  ['indispensables', 'Les 12 indispensables', 1], ['saluer', 'Saluer et prendre des nouvelles', 1], ['au-revoir', 'Dire au revoir', 1],
  ['pronoms', 'Je, tu, il', 2], ['possessifs', 'Mon, ton, son', 2], ['merci', 'Merci, s’il te plaît, pardon', 2],
  ['avoir', 'Avoir', 3], ['vouloir', 'Vouloir', 3], ['non', 'Dire non', 3], ['famille', 'La famille', 3], ['chiffres', 'Les chiffres', 3],
  ['table', 'À table et en visite', 4], ['mots-table', 'Les mots de la table', 4],
  ['verbes', 'Les verbes au présent', 5], ['aller-present', 'Aller, au présent', 5], ['decrire', 'Décrire', 5],
  ['aller-futur', 'Le futur avec ra7', 6], ['debuts', 'Six débuts de phrase', 6], ['temps', 'Le temps', 6],
  ['passe', 'Les verbes au passé', 7], ['aller-passe', 'Aller, au passé', 7], ['verbes-2', 'Huit autres verbes', 7], ['moments', 'Une formule pour chaque moment', 7],
  ['fetes', 'Fêtes et félicitations', 8], ['doux', 'Mots doux et affection', 8], ['dieu', 'Dieu dans la conversation', 8], ['proverbes', 'Expressions imagées et proverbes', 8],
  ['phrases', 'Phrases à construire', 0], ['dialogues', 'Mes répliques des dialogues', 0],
  ['debrouiller', 'Se débrouiller dans une conversation', null], ['petits-mots', 'Petits mots qu’on entend partout', null],
].map(([id, titre, sem]) => ({ id, titre, sem }));
const sem = t => themes.find(x => x.id === t).sem;

function repliquesDe(cell, sens) {
  const r = formes(cell);
  if (sens) { const s = r.length === 2 && /;/.test(sens) ? sens.split(/\s*;\s*/).map(maj) : null; r.forEach((x, i) => { x.fr = s ? s[i] : sens; }); }
  return r;
}
function formules(titre, theme, cols) {
  for (const l of table(titre)) {
    const dit = formes(l[cols.dit]);
    for (const [k, d] of dit.entries()) {
      const rep = cols.rep === undefined ? [] : repliquesDe(l[cols.rep], cols.repSens === undefined ? '' : l[cols.repSens]);
      const frs = dit.length > 1 ? l[cols.fr].split(', ') : [l[cols.fr]];
      ajoute({ theme, sem: sem(theme), type: 'formule', ...d, fr: maj(frs[k]), mot: cols.mot === undefined ? undefined : l[cols.mot], quand: cols.quand === undefined ? undefined : l[cols.quand], rep: rep.length ? rep : undefined });
    }
  }
}
const Q = { dit: 0, fr: 1, rep: 2, repSens: 3 };
formules('Saluer et prendre', 'saluer', Q);
formules('Dire au revoir', 'au-revoir', Q);
formules('Merci, s’il te plaît', 'merci', Q);
formules('À table et en visite', 'table', Q);
formules('Fêtes et félicitations', 'fetes', { quand: 0, dit: 1, fr: 2, rep: 3 });
formules('Une formule pour chaque', 'moments', { quand: 0, dit: 1, fr: 2, rep: 3 });
formules('Mots doux', 'doux', Q);
formules('Dieu dans la', 'dieu', { dit: 0, fr: 1, quand: 2 });
formules('Se débrouiller', 'debrouiller', Q);
formules('Expressions imagées', 'proverbes', { dit: 0, mot: 1, fr: 2 });

// Les 12 indispensables : on réutilise les fiches complètes (arabe compris), sans doublon.
const connu = {}; for (const i of items) for (const x of [i, ...(i.rep || [])]) { connu[x.pr] ??= {}; connu[x.pr].ar ??= x.ar; if (x !== i) connu[x.pr].fr ??= x.fr; }
connu.choukran.fr ??= 'Merci';
const f12 = c => { const m = c.match(/^(.*?)(?: \(f\. (.+)\))?$/); const o = { pr: m[1] }; if (m[2]) { o.f = m[2]; o.fComplet = feminin(m[1], m[2]); } return o; };
table('Les 12 indispensables').forEach(([quand, dit, rep], n) => {
  const d = f12(dit), r = f12(rep);
  Object.assign(r, { ar: connu[r.pr]?.ar, fr: connu[r.pr]?.fr });
  let it = items.find(i => i.pr === d.pr || (d.pr === 'yislamou idêki' && i.pr === 'yislamou idêk'));
  if (!it) { // « mabrouk » : l'arabe vient de « alf mabrouk » dans le guide
    ajoute({ theme: 'indispensables', sem: 1, type: 'formule', ...d, ar: 'مبروك', fr: quand, rep: [r], averifier: 'Arabe repris de « alf mabrouk »' });
    it = items.at(-1);
  }
  it.sem = 1; it.rang = n + 1; it.quand ??= quand;
  it.rep = [r, ...(it.rep || []).filter(x => x.pr !== r.pr)];
});
// sens manquant d'une réponse : repris d'une autre ligne du guide
for (const i of items) for (const r of i.rep || []) if (!r.fr && connu[r.pr]?.fr) r.fr = connu[r.pr].fr;

const mot = (theme, pr, ar, fr, plus = {}) => ajoute({ theme, sem: sem(theme), type: 'mot', pr, ar, fr, ...plus });
for (const [pr, ar, fr, ex, exFr] of table('Je, tu, il', p3)) mot('pronoms', pr, ar, fr, { ex: { pr: ex, fr: exFr } });
for (const [pr, ar, fr] of tables(section('Je, tu, il', p3))[1].slice(1)) {
  if (pr === 'bêtak, bêtik') mot('possessifs', 'bêtak', ar, 'Ta maison', { f: 'bêtik', fComplet: 'bêtik' });
  else if (pr === 'bêto, bêta') { const a = ar.split('، '); mot('possessifs', 'bêto', a[0], 'Sa maison (à lui)'); mot('possessifs', 'bêta', a[1], 'Sa maison (à elle)'); }
  else mot('possessifs', pr, ar, fr);
}
const qui = ['Je', 'Tu (homme)', 'Tu (femme)', 'Il', 'Elle', 'Nous', 'Vous', 'Ils, elles'];
const conj = (theme, lignes_, col, frs, ar0) => lignes_.forEach((l, i) => { if (l[0] !== qui[i]) throw Error(l[0]); mot(theme, l[col], i ? undefined : ar0, frs[i], { conj: true }); });
const av = table('Avoir et vouloir', p3);
conj('avoir', av, 1, ['J’ai', 'Tu as (à un homme)', 'Tu as (à une femme)', 'Il a', 'Elle a', 'Nous avons', 'Vous avez', 'Ils ont, elles ont'], 'عندي');
conj('vouloir', av, 2, ['Je veux', 'Tu veux (à un homme)', 'Tu veux (à une femme)', 'Il veut', 'Elle veut', 'Nous voulons', 'Vous voulez', 'Ils veulent, elles veulent'], 'بدي');
mot('non', 'fî', 'في', 'Il y a', { ex: { pr: 'fî khibz ?', fr: 'Il y a du pain ?' } });
const non = table('Dire non', p3);
non[0][2].split(', ').forEach((pr, i) => mot('non', pr, undefined, maj(non[0][3].split(', ')[i])));
mot('non', non[2][2], undefined, non[2][3]);
mot('non', 'mou', 'مو', 'Ne… pas (devant un adjectif, un nom, un lieu)', { ex: { pr: non[1][2], fr: non[1][3] } });

// Lignes à plusieurs mots : une carte par mot
function paires(theme, rows, s = sem(theme)) {
  for (const [pr, ar, fr] of rows) {
    const p = pr.split(', '), a = ar.split('، '), par = fr.match(/ \(.*\)$/)?.[0] || '';
    const f = (p.length > 1 ? fr.replace(par, '') : fr).split(p.length > 1 ? ', ' : '\u0000');
    if (p.length !== a.length || p.length !== f.length) throw Error('Découpage : ' + pr);
    p.forEach((x, i) => ajoute({ theme, sem: s, type: 'mot', pr: x, ar: a[i], fr: maj(f[i]) + (p.length > 1 ? par : '') }));
  }
}
const fam = table('Parler de la famille');
paires('famille', table('La famille', p3)); paires('famille', fam.slice(0, 6));
{ const n = fam[6][2].match(/: (.*)$/)[1]; const a = fam[6][1].split('، ');
  mot('famille', '3ammo', a[0], '« Tonton »', { quand: maj(n) }); mot('famille', 'khâlto', a[1], '« Tata »', { quand: maj(n) }); }
{ const c = table('Les chiffres', p3); for (const d of [0, 3]) for (const l of c) mot('chiffres', l[d + 1], l[d + 2], l[d]); }
paires('mots-table', table('La table', p3)); paires('decrire', table('Décrire', p3)); paires('temps', table('Le temps', p3));
paires('petits-mots', table('Petits mots'));

const v = table('16 verbes', p3);
const P = ['Je mange', 'Je bois', 'Je dors', 'Je viens', 'Je vois', 'J’entends', 'Je parle', 'Je dis', 'Je fais', 'Je travaille', 'Je sais', 'Je comprends', 'J’apprends', 'J’aime', 'J’achète', 'Je prends'];
const PP = ['J’ai mangé', 'J’ai bu', 'J’ai dormi', 'Je suis venu', 'J’ai vu', 'J’ai entendu', 'J’ai parlé', 'J’ai dit', 'J’ai fait', 'J’ai travaillé', 'J’ai su', 'J’ai compris', 'J’ai appris', 'J’ai aimé', 'J’ai acheté', 'J’ai pris'];
v.slice(0, 8).forEach((l, i) => mot('verbes', l[1], l[2], P[i]));
mot('verbes', '3am bâkol', undefined, 'Je suis en train de manger');
const al = table('Les verbes : présent', p3);
conj('aller-present', al, 1, ['Je vais', 'Tu vas (à un homme)', 'Tu vas (à une femme)', 'Il va', 'Elle va', 'Nous allons', 'Vous allez', 'Ils vont, elles vont']);
conj('aller-futur', al, 2, ['Je vais aller', 'Tu vas aller (à un homme)', 'Tu vas aller (à une femme)', 'Il va aller', 'Elle va aller', 'Nous allons aller', 'Vous allez aller', 'Ils vont aller, elles vont aller']);
conj('aller-passe', al, 3, ['Je suis allé', 'Tu es allé (à un homme)', 'Tu es allée (à une femme)', 'Il est allé', 'Elle est allée', 'Nous sommes allés', 'Vous êtes allés', 'Ils sont allés, elles sont allées']);
for (const [pr, ar, fr, ex, exFr] of table('Six débuts', p3)) {
  const e = { ex: { pr: ex, fr: exFr } };
  if (pr === 'biddi') { items.find(i => i.pr === 'biddi').ex = e.ex; continue; }
  if (pr.startsWith('fîni')) { mot('debuts', 'fîni', ar, fr, e); mot('debuts', 'fîk', undefined, 'Tu peux', { f: 'fîki', fComplet: 'fîki' }); }
  else mot('debuts', pr, ar, pr === 'ra7' ? 'Je vais (futur, devant un verbe)' : fr, e);
}
v.forEach((l, i) => mot('passe', l[3], undefined, PP[i]));
v.slice(8).forEach((l, i) => mot('verbes-2', l[1], l[2], P[i + 8]));

for (const [s, fr, pr, ar] of table('Phrases à construire', p3)) ajoute({ theme: 'phrases', sem: +s, type: 'phrase', pr, ar, fr });

const dialogues = [[1, 'Se présenter', 2], [2, 'À table', 4], [3, 'Au téléphone avec la famille', 6], [4, 'Le matin, à deux', 5]].map(([n, titre, s]) => ({
  id: 'd' + n, titre: 'Dialogue ' + n + ' : ' + titre.toLowerCase(), sem: s,
  lignes: table('Dialogue ' + n, p3).map(([q, pr, ar, fr], i) => ({ id: `d${n}.${i + 1}`, qui: q, pr, ar, fr })),
}));
dialogues[2].note = section('Dialogue 3', p3).find(l => l.startsWith('Ici'));
for (const d of dialogues) for (const l of d.lignes) if (l.qui === 'Lui') { ids.add(l.id); items.push({ id: l.id, theme: 'dialogues', sem: d.sem, type: 'replique', pr: l.pr, ar: l.ar, fr: l.fr }); }

// Fiches de cours : texte et tableaux du guide, tels quels
function fiche(id, titre, s, ls) {
  const blocs = []; let t = null;
  for (const l of ls) {
    if (l.startsWith('|')) { if (!t) blocs.push({ t: t = [] }); if (!/^\|[-|]+\|$/.test(l.trim())) t.push(cellules(l)); }
    else { t = null; if (l.trim()) blocs.push({ p: propre(l) }); }
  }
  return { id, titre, sem: s, blocs };
}
const fiches = [
  fiche('prononcer', 'Comment ça se prononce ?', 1, section('Lire et prononcer', p2)),
  fiche('etre', 'Je, tu, il : pas de verbe « être »', 2, section('Je, tu, il', p3)),
  fiche('avoir-vouloir', 'Avoir et vouloir', 3, section('Avoir et vouloir', p3)),
  fiche('dire-non', 'Dire non', 3, section('Dire non', p3)),
  fiche('compter', 'Les chiffres devant un nom', 3, section('Phrases à construire', p3).filter(l => l.startsWith('Devant un nom'))),
  fiche('visite', 'Chez les gens', 4, section('À table et en visite', p2).filter(l => l.startsWith('L’hôte'))),
  fiche('verbes', 'Présent, futur, passé', 5, section('Les verbes : présent', p3)),
  fiche('seize-verbes', 'Les 16 verbes', 5, section('16 verbes', p3)),
  fiche('debuts', 'Six débuts de phrase', 6, section('Six débuts', p3)),
  fiche('doux', 'À qui dire les mots doux', 8, section('Mots doux', p2).filter(l => l.startsWith('Ces mots'))),
];
const semaines = table('Ce que contient chaque semaine', 0).map(([n, objectif, contenu]) => ({ n: +n, objectif, contenu }));
const attentes = table('Une difficulté progressive', 0, 0) && tables(section('Une difficulté progressive', 0))[1].slice(1);
semaines.forEach((s, i) => { s.attente = attentes[i >> 1][1]; });

// Formules dont les réponses sont interchangeables : jamais proposées comme mauvaise réponse l'une de l'autre
const g = l => l.map(p => { const i = items.find(x => x.pr === p && x.type === 'formule'); if (!i) throw Error('Groupe : ' + p); return i.id; });
const groupes = [
  g(['kîfak', 'chlônak', 'chou akhbârak', 'kîf el-3êle', 'chou sâr']),
  g(['mar7aba', 'es-salâmou 3alaykoum', 'ahla w sahla', 'sabâ7 el-khêr', 'masa l-khêr', 'tcharrafna', 'nawwart']),
  g(['choukran', 'yislamou', 'yislamou idêk', 'kattir khêrak', 'iza bitrîd', 'allah ykhallîk', 'ghallabnâk', 'min 3youni', '3ala râsi', 'âsef', 'la twâkhizni', 'tfaddal']),
  g(['sa7tên', 'sa7a w hana', 'el-akl ktîr tayyib', 'soufra dâyme', 'dâyme', 'kâsak', 'yislamou idêk', 'tfaddalou 3al-akl', 'el-bêt bêtak', 'kôl kamân']),
  g(['b-khâtrak', 'ma3 es-salâme', 'tisba7 3ala khêr', 'sallimli 3a ahlak', 'bchoufak boukra', 'dîr bâlak 3a 7âlak', 'khallîna nchoufak', 'trou7 w tirja3 bis-salâme']),
  g(['chta’tillak', 'b7ibbak', '7abîbi', 'rou7i', '’albi', '7ayâti', 'to’borni', 'allah ykhallîli yâk']),
  items.filter(i => i.theme === 'fetes' || i.pr === 'mabrouk').map(i => i.id),
  items.filter(i => i.theme === 'moments').map(i => i.id),
];
const partout = ['allah ysallmak', 'allah ybârek fîk', 'allah ykhallîk', 'yislamou', 'choukran', 'nchallah', 'tislam', 'w inta kamân'];

// Ordre d'apprentissage dans la semaine : les 12 d'abord, puis un thème après l'autre en alternance
const ordre = [];
for (let s = 1; s <= 8; s++) {
  const l = items.filter(i => i.sem === s), t12 = l.filter(i => i.rang).sort((a, b) => a.rang - b.rang);
  ordre.push(...t12);
  const files = {}; for (const i of l) if (!i.rang) (files[i.theme] ??= []).push(i);
  const total = Object.values(files).flatMap(f => f.map((x, k) => ({ x, r: (k + 1) / (f.length + 1) + (['phrase', 'replique'].includes(x.type) ? 0.15 : 0) })));
  ordre.push(...total.sort((a, b) => a.r - b.r).map(o => o.x));
}
ordre.push(...items.filter(i => i.sem == null));
// Tout ce qui ne vient pas mot pour mot du guide est signalé
for (const i of ordre) {
  for (const r of i.rep || []) if (r.pr.startsWith('mnî7,')) r.fQui = 'si c’est une femme qui parle';
  const notes = [i.averifier];
  if (FR_AJOUTE.has(i.theme) || i.pr === 'fîk') notes.push('Traduction française ajoutée, déduite des tableaux du guide');
  if ([i, ...(i.rep || [])].some(x => x.f && x.f !== x.fComplet)) notes.push('Forme pour une femme recomposée : le guide ne donne que le mot qui change');
  const t = notes.filter(Boolean).join('. '); if (t) i.averifier = t;
}
const un = o => JSON.stringify(o);
const bloc = a => '[\n' + a.map(x => '    ' + un(x)).join(',\n') + '\n  ]';
fs.writeFileSync('contenu.json', `{\n  "semaines": ${bloc(semaines)},\n  "themes": ${bloc(themes)},\n  "expressions": ${bloc(ordre)},\n  "dialogues": ${bloc(dialogues)},\n  "fiches": ${bloc(fiches)},\n  "groupes": ${bloc(groupes)},\n  "reponsesPartout": ${un(partout)}\n}\n`);
console.log(ordre.length, 'éléments', Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, null].map(s => [s, ordre.filter(i => (i.sem ?? null) === s).length])));
