// Règles d'apprentissage : niveaux, révision espacée, composition des séances. Aucun affichage ici.
export const INTERVALLES = [1, 3, 7, 14, 30];
export const PHASES = ['revision', 'nouveautes', 'oral'];
export const DUREE_PHASE = 5 * 60;

export const jour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function plusJours(j, n) { const [a, m, d] = j.split('-').map(Number); return jour(new Date(a, m - 1, d + n)); }
export const etatVide = () => ({ v: 1, semaine: 1, majSemaine: 0, objectifs: {}, extras: {}, items: {}, historique: [], corrections: {}, favoris: {}, verifies: {}, seance: null, reglages: { theme: 'auto' } });

export const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'ʼ`]/g, '').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();
export const mots = pr => pr.split(/\s+/).map(m => m.replace(/[?!,;….]+/g, '')).filter(Boolean);
const melange = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Les deux formes à opposer dans « Homme ou femme » : l'expression elle-même, sinon sa réponse
export function formesGenre(it) {
  if (it.fComplet && !it.fQui) return { h: it.pr, f: it.fComplet };
  const r = it.rep?.[0];
  return r?.fComplet && !r.fQui ? { h: r.pr, f: r.fComplet, reponse: true } : null;
}
export const peutAssembler = it => mots(it.pr).length >= 3;
export function niveaux(it) {
  return [1, 2, ...(formesGenre(it) || peutAssembler(it) ? [3] : []), 4, ...(it.type === 'replique' ? [5] : [])];
}
export function exercice(it, rec, r = Math.random) {
  switch (rec.n) {
    case 1: return { ex: 'carte' };
    case 2: return { ex: 'choix', nb: rec.ok ? 4 : 2 };
    case 3: { const g = formesGenre(it), a = peutAssembler(it); return { ex: g && (!a || r() < .5) ? 'genre' : 'ordre' }; }
    case 4: return { ex: 'oral' };
    default: return { ex: 'dialogue' };
  }
}
export const nouveauRec = (auj, t = Date.now()) => ({ n: 1, ok: 0, okS: null, err: 0, i: -1, du: auj, vu: auj, maj: t });

// res : 'su' | 'presque' | 'revoir'
export function noter(rec, it, res, seanceId, auj, t = Date.now()) {
  const o = { ...rec, maj: t }, nv = niveaux(it);
  const place = Math.max(0, nv.indexOf(o.n));
  const enAvance = o.du > auj; // exercice en plus, avant la date prévue : la date ne bouge pas
  if (res === 'su') {
    o.err = 0;
    if (!enAvance) { o.i = Math.min(o.i + 1, INTERVALLES.length - 1); o.du = plusJours(auj, INTERVALLES[o.i]); }
    if (o.okS !== seanceId) { o.ok++; o.okS = seanceId; }
    if (o.ok >= 2) { o.ok = 0; o.n = nv[Math.min(place + 1, nv.length - 1)]; }
  } else if (res === 'presque') {
    o.err = 0; o.du = plusJours(auj, 1);
  } else {
    o.i = -1; o.du = auj; o.err++;
    if (o.err >= 2) { o.err = 0; o.ok = 0; o.n = nv[Math.max(place - 1, 0)]; }
  }
  return o;
}

export function nbNouveautes(historique) {
  const d = historique.at(-1);
  if (!d || !d.total) return 5;
  const p = d.justes / d.total;
  return p < .6 ? 3 : p > .9 ? 7 : 5;
}
export function progresSemaine(contenu, etat, n) {
  const l = contenu.expressions.filter(i => i.sem === n);
  const ok = l.filter(i => (etat.items[i.id]?.n || 0) >= 3).length;
  return { total: l.length, vus: l.filter(i => etat.items[i.id]).length, ok, part: l.length ? ok / l.length : 0 };
}
function aApprendre(contenu, etat) {
  const pasVu = contenu.expressions.filter(i => !etat.items[i.id]), s = etat.semaine;
  return [
    ...pasVu.filter(i => i.sem === s),
    ...pasVu.filter(i => i.sem == null && etat.extras[i.theme]?.on),
    ...pasVu.filter(i => i.sem != null && i.sem < s).sort((a, b) => b.sem - a.sem),
  ];
}
// Facile au début, difficile au milieu, facile pour finir
export function enCloche(l, facilite) {
  const t = [...l].sort((a, b) => facilite(b) - facilite(a));
  if (t.length < 4) return t;
  const fin = t.splice(1, 1); return [...t, ...fin];
}
export function apercu(contenu, etat, auj) {
  const connus = contenu.expressions.filter(i => etat.items[i.id]);
  return { dus: connus.filter(i => etat.items[i.id].du <= auj).length, nouveaux: Math.min(nbNouveautes(etat.historique), aApprendre(contenu, etat).length) };
}
export function construire(contenu, etat, auj, r = Math.random, t = Date.now()) {
  const rec = i => etat.items[i.id], facilite = i => rec(i).n * 2 + rec(i).i - rec(i).err * 3;
  const connus = contenu.expressions.filter(rec);
  const dus = connus.filter(i => rec(i).du <= auj).sort((a, b) => rec(a).du < rec(b).du ? -1 : 1);
  const parle = dus.filter(i => rec(i).n >= 4).slice(0, 10);
  let revision = dus.filter(i => rec(i).n < 4).slice(0, 20);
  if (revision.length < 12) { // renforcement : fait monter les niveaux sans toucher aux dates
    const plus = connus.filter(i => rec(i).du > auj && rec(i).n < 4).sort((a, b) => rec(a).maj - rec(b).maj);
    revision = revision.concat(plus.slice(0, 12 - revision.length));
  }
  const file = [];
  for (const i of enCloche(revision, facilite)) file.push({ ph: 'revision', id: i.id, note: true });

  const neufs = aApprendre(contenu, etat).slice(0, nbNouveautes(etat.historique));
  for (let k = 0; k < neufs.length; k += 2) {
    const duo = neufs.slice(k, k + 2);
    for (const i of duo) file.push({ ph: 'nouveautes', id: i.id, ex: 'decouvrir' });
    for (const i of melange(duo, r)) file.push({ ph: 'nouveautes', id: i.id, note: true });
  }
  for (const i of melange(neufs, r)) file.push({ ph: 'nouveautes', id: i.id, ex: 'choix', nb: 2 });

  const oral = enCloche(parle, facilite).map(i => ({ ph: 'oral', id: i.id, note: true }));
  const deja = new Set(parle.map(i => i.id));
  const extra = [...neufs, ...melange(revision.filter(i => rec(i).n > 1), r), ...melange(revision, r)]
    .filter(i => !deja.has(i.id) && deja.add(i.id)).slice(0, Math.max(0, 8 - oral.length));
  // les expressions connues ouvrent et ferment ce moment ; les nouvelles sont au milieu
  const doux = extra.filter(i => !neufs.includes(i)), neuf = extra.filter(i => neufs.includes(i));
  const ex = i => ({ ph: 'oral', id: i.id, ex: 'oral' });
  file.push(...doux.slice(0, 1).map(ex), ...oral, ...neuf.map(ex), ...doux.slice(1).map(ex));
  if (file.length) file.push({ ph: 'oral', fin: true });
  return { id: 's' + t, jour: auj, file, pos: 0, temps: { revision: 0, nouveautes: 0, oral: 0 }, justes: 0, total: 0, sus: [], rates: {} };
}
// Après 5 minutes, on passe au moment suivant sans abandonner ce qui est en cours d'apprentissage
export function couperPhase(s, etat) {
  const ph = s.file[s.pos]?.ph; if (!ph || s.temps[ph] < DUREE_PHASE) return;
  const suite = s.file.slice(s.pos).filter(e => e.ph !== ph || e.fin || e.retour || (ph === 'nouveautes' && e.note && etat.items[e.id]));
  s.file = [...s.file.slice(0, s.pos), ...suite];
}
export function repasser(s, e) { // « à revoir » : revient un peu plus loin, dans le même moment
  if ((s.rates[e.id] = (s.rates[e.id] || 0) + 1) > 3) return;
  let p = s.pos + 1; while (p < s.file.length && p < s.pos + 4 && s.file[p].ph === e.ph && !s.file[p].fin) p++;
  s.file.splice(p, 0, { ...e, retour: true });
}

const cles = x => [x.pr, x.fComplet].filter(Boolean).map(norm);
export function choix(contenu, it, nb, semaine, r = Math.random) {
  const rep = it.rep?.[0];
  const memes = new Set(contenu.groupes.filter(g => g.includes(it.id)).flat());
  const prises = new Set([...cles(it), ...(it.rep || []).flatMap(cles)]);
  const partout = new Set(contenu.reponsesPartout.map(norm));
  const proche = i => (i.theme === it.theme ? 0 : 2) + (i.sem != null && i.sem <= semaine ? 0 : 4) + r() * 3;
  const autres = contenu.expressions.filter(i => i.id !== it.id);
  let cand;
  if (rep) cand = autres.filter(i => i.rep && !memes.has(i.id)).flatMap(i => i.rep.slice(0, 1).map(x => ({ o: x, s: proche(i) }))).filter(c => !partout.has(norm(c.o.pr)) && !/…/.test(c.o.pr));
  else {
    const sens = norm(it.fr);
    cand = autres.filter(i => i.type === it.type && norm(i.fr) !== sens && !memes.has(i.id)).map(i => ({ o: i, s: proche(i) }));
  }
  const options = [{ ...(rep || it), juste: true }];
  for (const c of cand.sort((a, b) => a.s - b.s)) {
    if (options.length >= nb) break;
    if (cles(c.o).some(k => prises.has(k))) continue;
    cles(c.o).forEach(k => prises.add(k)); options.push({ ...c.o, juste: false });
  }
  return { reponse: !!rep, options: melange(options, r) };
}
export function jetons(contenu, it, semaine, r = Math.random) {
  const bons = mots(it.pr), pris = new Set(bons.map(norm));
  const reserve = contenu.expressions.filter(i => i.type === 'phrase' && i.id !== it.id && i.sem <= Math.max(semaine, 3)).flatMap(i => mots(i.pr)).filter(m => !pris.has(norm(m)));
  const plus = [...new Set(melange(reserve, r))].slice(0, bons.length > 3 ? 2 : 1);
  return { bons, tous: melange([...bons, ...plus], r) };
}
export function verdictOrdre(bons, dits) {
  const a = bons.map(norm), b = dits.map(norm);
  if (a.join(' ') === b.join(' ')) return 'su';
  return [...a].sort().join(' ') === [...b].sort().join(' ') ? 'presque' : 'revoir';
}
export function appliquerCorrections(contenu, corrections) {
  const c = structuredClone(contenu);
  for (const i of [...c.expressions, ...c.dialogues.flatMap(d => d.lignes)]) {
    const k = corrections[i.id]; if (!k?.champs) continue;
    const { rep, reps, ...reste } = k.champs;
    Object.assign(i, reste, { corrige: true });
    if (rep && i.rep) Object.assign(i.rep[0], rep);
    for (const [n, x] of Object.entries(reps || {})) if (i.rep?.[n]) Object.assign(i.rep[n], x);
  }
  return c;
}
// Import : pour chaque élément, la version la plus récente gagne ; rien n'est effacé
export function fusionner(ici, la) {
  const o = structuredClone(ici);
  for (const k of ['items', 'corrections', 'favoris', 'verifies', 'objectifs', 'extras'])
    for (const [id, x] of Object.entries(la[k] || {})) if (!o[k][id] || (x.maj || 0) > (o[k][id].maj || 0)) o[k][id] = x;
  if ((la.majSemaine || 0) > (o.majSemaine || 0)) { o.semaine = la.semaine; o.majSemaine = la.majSemaine; }
  const vus = new Set(o.historique.map(h => h.id));
  o.historique = [...o.historique, ...(la.historique || []).filter(h => !vus.has(h.id))].sort((a, b) => a.id < b.id ? -1 : 1);
  return o;
}

/* ---------- Studio ---------- */
// Tout ce qui se dit, semaine par semaine. Deux textes identiques ne s'enregistrent qu'une fois : `cles` liste toutes leurs cartes.
export function pistes(contenu) {
  const vues = new Map(), parSem = new Map(), noms = contenu.semaines.map(s => s.n);
  for (const n of [...noms, null]) parSem.set(n, []);
  const ajouter = (sem, cle, x, plus) => {
    const t = `${x.pr}|${x.ar || ''}`, deja = vues.get(t); if (deja) return deja.cles.push(cle);
    const p = { cles: [cle], x, ...plus }; vues.set(t, p); parSem.get(parSem.has(sem) ? sem : null).push(p);
  };
  for (const n of [...noms, null]) {
    for (const e of contenu.expressions) if ((e.sem ?? null) === n) { ajouter(n, e.id, e, { quand: e.quand }); e.rep?.forEach((r, i) => ajouter(n, `${e.id}>${i}`, r, { avant: `On te dit « ${e.pr} ». Tu réponds :` })); }
    for (const d of contenu.dialogues) if ((d.sem ?? null) === n) for (const l of d.lignes) ajouter(n, l.id, l, { avant: `Dialogue « ${d.titre} », ${l.qui} :` });
  }
  return [...parSem].map(([sem, l]) => ({ sem, pistes: l })).filter(s => s.pistes.length);
}
// Correction faite au Studio : le texte syrien vaut pour toutes les cartes de la piste, le français pour la première.
export function corrigerPiste(origine, corrections, cles, avant, v, maj) {
  const o = {}, tous = Object.fromEntries([...origine.expressions, ...origine.dialogues.flatMap(d => d.lignes)].map(i => [i.id, i]));
  cles.forEach((cle, k) => {
    const [id, n] = cle.split('>'), champs = structuredClone((o[id] || corrections[id])?.champs || {}), base = n === undefined ? tous[id] : tous[id].rep[n];
    const cible = n === undefined ? champs : n === '0' ? champs.rep ||= {} : (champs.reps ||= {})[n] ||= {};
    for (const c of k ? ['pr', 'ar'] : ['pr', 'ar', 'fr']) if (v[c] !== (avant[c] || '')) { if (v[c] === (base[c] || '')) delete cible[c]; else cible[c] = v[c]; }
    for (const i of Object.keys(champs.reps || {})) if (!Object.keys(champs.reps[i]).length) delete champs.reps[i];
    for (const c of ['rep', 'reps']) if (champs[c] && !Object.keys(champs[c]).length) delete champs[c];
    o[id] = { champs: Object.keys(champs).length ? champs : null, maj };
  });
  return o;
}
