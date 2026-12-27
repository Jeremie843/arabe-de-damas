import * as M from './moteur.js';
import { lireEtat, ecrireEtat, voix, versTexte, versTampon } from './stockage.js';
import * as lien from './lien.js';
import { enregistrer, microPossible, panneMicro, PRESQUE_MUET } from './micro.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const app = $('#app'), feuille = $('#feuille');
let etat = lireEtat(), origine, C, parId, voixLa = new Set();

const sauver = () => { if (!ecrireEtat(etat)) annoncer('Sauvegarde impossible : la mémoire du navigateur est pleine ou bloquée.'); };
function annoncer(t) { const a = $('#annonce'); a.textContent = t; if (a.showPopover) { if (a.matches(':popover-open')) a.hidePopover(); a.showPopover(); } a.classList.add('la'); clearTimeout(annoncer.t); annoncer.t = setTimeout(() => a.classList.remove('la'), 3500); }
function preparer() { C = M.appliquerCorrections(origine, etat.corrections); parId = Object.fromEntries([...C.dialogues.flatMap(d => d.lignes), ...C.expressions].map(i => [i.id, i])); }

/* ---------- Morceaux d'affichage ---------- */
const P = {
  menu: '<path d="M4 21V11a8 8 0 0 1 16 0v10M9 21v-9a3 3 0 0 1 6 0v9"/>', prog: '<path d="M4 6h2M4 12h2M4 18h2M10 6h10M10 12h10M10 18h10"/>',
  dial: '<path d="M4 5h11v8H9l-5 4zM18 9h2v11l-4-3h-5"/>', lex: '<circle cx="11" cy="11" r="6"/><path d="m16 16 5 5"/>',
  joue: '<path d="M7 4v16l13-8z" fill="currentColor"/>', micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  coeur: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>', ferme: '<path d="M5 5l14 14M19 5 5 19"/>', regl: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const ar = t => t ? `<span class="ar" lang="ar" dir="rtl">${esc(t)}</span>` : '';
const feminin = x => x.fComplet ? `<span class="fem">${x.fQui ? esc(x.fQui.charAt(0).toUpperCase() + x.fQui.slice(1)) : 'À une femme'} : <b>${esc(x.fComplet)}</b></span>` : '';
const syrien = (x, taille = '') => `<span class="pr ${taille}">${esc(x.pr)}</span>${ar(x.ar)}`;
const gras = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function sons(cle) {
  return voixLa.has(cle)
    ? `<span class="sons"><button data-a="jouer" data-k="${esc(cle)}">${ic('joue')}Écouter</button><button data-a="jouer" data-k="${esc(cle)}" data-lent="1">Ralenti</button><button data-a="voix" data-k="${esc(cle)}" aria-label="Changer la voix">${ic('micro')}</button></span>`
    : `<span class="sons"><button class="discret" data-a="voix" data-k="${esc(cle)}">${ic('micro')}Ajouter la voix d’un proche</button></span>`;
}
const reponses = it => it.rep?.length ? `<div class="reps"><h3>On répond</h3>${it.rep.map((r, i) => `<div class="rep">${syrien(r, 'moyen')}${feminin(r)}${r.fr ? `<span class="fr">${esc(r.fr)}</span>` : ''}${sons(it.id + '>' + i)}</div>`).join('')}</div>` : '';
const situation = it => it.quand && it.quand !== it.fr ? `<p class="quand">${esc(it.quand)}</p>` : '';
const exemple = it => it.ex ? `<p class="ex"><b>${esc(it.ex.pr)}</b><br>${esc(it.ex.fr)}</p>` : '';
const complet = it => `${syrien(it, 'grand')}${feminin(it)}<p class="fr">${esc(it.fr)}</p>${it.mot ? `<p class="quand">Mot à mot : ${esc(it.mot)}</p>` : ''}${situation(it)}${exemple(it)}${sons(it.id)}${reponses(it)}`;
const outils = () => `<button class="rond aide" data-a="aide" aria-label="Comment ça se prononce ?">7 3 ’</button><a class="rond" href="#reglages" aria-label="Réglages et sauvegarde">${ic('regl')}</a>`;
const ONGLETS = [['aujourdhui', 'Aujourd’hui', 'menu'], ['programme', 'Programme', 'prog'], ['dialogues', 'Dialogues', 'dial'], ['lexique', 'Lexique', 'lex']];
function page(onglet, titre, corps) {
  app.className = '';
  app.innerHTML = `<header class="haut">${titre ? `<h1>${titre}</h1>` : '<p class="nom">Arabe de Damas</p>'}${outils()}</header><main class="p-${onglet}">${corps}</main>
  <nav class="onglets" aria-label="Écrans">${ONGLETS.map(([id, t, i]) => `<a href="#${id}" ${id === onglet ? 'aria-current="page"' : ''}>${ic(i)}${t}</a>`).join('')}</nav>`;
}

/* ---------- L'arc : une pierre par semaine ---------- */
function arc() {
  const cx = 180, cy = 196, R = 172, r = 116, pt = (a, d) => `${(cx - Math.cos(a) * d).toFixed(1)} ${(cy - Math.sin(a) * d).toFixed(1)}`;
  const pierres = C.semaines.map((s, i) => {
    const a = i * Math.PI / 8, b = a + Math.PI / 8, m = a + Math.PI / 16, fait = etat.objectifs[s.n]?.on, ici = s.n === etat.semaine;
    return `<path class="pierre ${i % 2 ? 'claire' : 'noire'} ${fait ? 'faite' : ''} ${ici ? 'ici' : ''}" d="M${pt(a, R)}A${R} ${R} 0 0 1 ${pt(b, R)}L${pt(b, r)}A${r} ${r} 0 0 0 ${pt(a, r)}Z"/><text class="${i % 2 && !fait && !ici ? 'enc' : ''}" x="${(cx - Math.cos(m) * 144).toFixed(1)}" y="${(cy - Math.sin(m) * 144 + 6).toFixed(1)}">${s.n}</text>`;
  }).join('');
  const nf = C.semaines.filter(s => etat.objectifs[s.n]?.on).length;
  return `<svg class="arc" viewBox="0 0 360 236" role="img" aria-label="Semaine ${etat.semaine} sur 8, ${nf} objectif${nf > 1 ? 's' : ''} atteint${nf > 1 ? 's' : ''}">
  <defs><clipPath id="baie"><path d="M64 236V196a116 116 0 0 1 232 0v40z"/></clipPath><linearGradient id="ciel" x2="0" y2="1"><stop class="c1"/><stop offset="1" class="c2"/></linearGradient></defs>
  <g clip-path="url(#baie)"><path fill="url(#ciel)" d="M60 76h240v160H60z"/><circle class="astre" cx="232" cy="128" r="15"/>
  <path class="mont" d="M50 190q40-42 84-34 34-30 70-6 44-6 106 44v50H50z"/>
  <path class="ville" d="M50 236v-26h26v-10h22v8h20v-14h16a26 26 0 0 1 24-24v-8h4v8a26 26 0 0 1 24 24h14v10h16v-62l3-5v-7l5-10 5 10v7l3 5v62h18v-9h24v11h36v36z"/>
  <path class="lum" d="M146 212v-7a5 5 0 0 1 10 0v7zM164 212v-7a5 5 0 0 1 10 0v7zM84 216h6v8h-6zM250 214h6v8h-6zM272 220h6v7h-6zM112 210h5v7h-5zM222 176h4v9h-4z"/></g>
  ${[0, 1].map(k => `<path class="pierre ${k ? 'noire' : 'claire'}" d="M8 ${196 + k * 20}h56v20H8zM296 ${196 + k * 20}h56v20h-56z"/>`).join('')}${pierres}</svg>`;
}

/* ---------- Écrans ---------- */
function aujourdhui() {
  const s = C.semaines[etat.semaine - 1], a = M.apercu(C, etat, M.jour()), pr = M.progresSemaine(C, etat, s.n), sc = etat.seance;
  const faitJ = etat.historique.filter(h => h.jour === M.jour()).length, fiches = C.fiches.filter(f => f.sem === s.n);
  page('aujourdhui', '', `<section class="affiche">${arc()}<div class="mot"><p class="sem">Semaine ${s.n}</p><h1>${esc(s.objectif)}</h1>
    ${sc ? `<button class="gros" data-a="reprendre">Reprendre la séance</button><button class="lien" data-a="commencer">Recommencer une séance neuve</button>` : `<button class="gros" data-a="commencer">Commencer</button>`}
    <p class="petit">${sc ? `Arrêtée à la carte ${sc.pos + 1} sur ${sc.file.length}` : [a.dus && `${a.dus} à revoir`, a.nouveaux && `${a.nouveaux} nouveauté${a.nouveaux > 1 ? 's' : ''}`, 'environ 15 minutes'].filter(Boolean).join(', ')}</p></div></section>
    <div class="corps">
    ${pr.part >= .8 && s.n < 8 ? `<section class="propose"><h2>Prêt pour la semaine ${s.n + 1}</h2><p>${esc(C.semaines[s.n].objectif)}</p><button data-a="semaine" data-n="${s.n + 1}">Passer à la semaine ${s.n + 1}</button></section>` : ''}
    <section><h2>Cette semaine</h2>${jauge(pr)}<p>${esc(s.attente)}.</p>${faitJ ? `<p>${faitJ} séance${faitJ > 1 ? 's' : ''} terminée${faitJ > 1 ? 's' : ''} aujourd’hui.</p>` : ''}</section>
    ${fiches.length ? `<section><h2>À lire avant de parler</h2>${fiches.map(ligneFiche).join('')}</section>` : ''}
    <section><h2>Si tu bloques, demande en arabe</h2><p class="deux"><b>chou ya3ni…?</b> que veut dire… ?</p><p class="deux"><b>kîf b’oul…?</b> comment je dis… ?</p></section></div>`);
}
const jauge = p => `<div class="jauge" role="img" aria-label="${p.ok} sur ${p.total} maîtrisés, ${p.vus} déjà vus"><i class="vus" style="width:${100 * p.vus / p.total}%"></i><i style="width:${100 * p.part}%"></i></div><p class="petit">${p.vus} vus sur ${p.total}, dont ${p.ok} bien connus</p>`;
const ligneFiche = f => `<a class="ligne" href="#fiche-${f.id}">${esc(f.titre)}</a>`;

function programme() {
  const extras = C.themes.filter(t => t.sem == null);
  page('programme', 'Programme', `<p class="intro">Coche un objectif quand tu sais le faire à voix haute, sans regarder. Rien n’est bloqué.</p>
  <ol class="semaines">${C.semaines.map(s => { const ici = s.n === etat.semaine, th = C.themes.filter(t => C.expressions.some(i => i.theme === t.id && i.sem === s.n)); return `<li class="${ici ? 'ici' : ''}">
    <label class="coche"><input type="checkbox" id="obj-${s.n}" data-c="objectif" data-n="${s.n}" ${etat.objectifs[s.n]?.on ? 'checked' : ''}><span><small>Semaine ${s.n}${ici ? ', en cours' : ''}</small>${esc(s.objectif)}</span></label>
    <details ${ici ? 'open' : ''}><summary>Contenu et progression</summary>${jauge(M.progresSemaine(C, etat, s.n))}<p>${esc(s.attente)}.</p>
    <div class="puces">${th.map(t => `<a href="#theme-${t.id}">${esc(t.titre)}</a>`).join('')}</div>${C.fiches.filter(f => f.sem === s.n).map(ligneFiche).join('')}${C.dialogues.filter(d => d.sem === s.n).map(d => `<a class="ligne" href="#dialogue-${d.id}">${esc(d.titre)}</a>`).join('')}
    ${ici ? '' : `<button data-a="semaine" data-n="${s.n}">Travailler la semaine ${s.n}</button>`}</details></li>`; }).join('')}</ol>
  <section class="corps"><h2>En plus du programme</h2><p>Le guide contient deux thèmes qu’aucune semaine ne prévoit. Coche-les pour les ajouter à tes séances.</p>
  ${extras.map(t => `<label class="coche"><input type="checkbox" id="ex-${t.id}" data-c="extra" data-n="${t.id}" ${etat.extras[t.id]?.on ? 'checked' : ''}><span>${esc(t.titre)}</span></label>`).join('')}</section>`);
}

function dialogues() {
  page('dialogues', 'Dialogues', `<p class="intro">Lis d’abord, puis joue un rôle sans regarder, puis change un détail à chaque fois.</p>${C.dialogues.map(d => `<a class="ligne haute" href="#dialogue-${d.id}"><span>${esc(d.titre)}<small>Semaine ${d.sem}, ${d.lignes.length} répliques</small></span></a>`).join('')}`);
}
let jeu = {};
function dialogue(id) {
  const d = C.dialogues.find(x => x.id === id); if (!d) return aller('dialogues');
  if (jeu.id !== id) jeu = { id, role: null, pos: 0, vu: false };
  const roles = [...new Set(d.lignes.map(l => l.qui))], joue = jeu.role !== null, fini = joue && jeu.pos >= d.lignes.length;
  const lignes = joue ? d.lignes.slice(0, jeu.pos + 1) : d.lignes;
  page('dialogues', esc(d.titre), `<div class="choixrole" role="group" aria-label="Rôle"><button data-a="role" data-r="" aria-pressed="${!joue}">Tout lire</button>${roles.map(r => `<button data-a="role" data-r="${esc(r)}" aria-pressed="${jeu.role === r}">Jouer « ${esc(r)} »</button>`).join('')}</div>
  <div class="scene">${lignes.map((l, i) => { const moi = l.qui === (joue ? jeu.role : 'Lui'), cache = joue && moi && i === jeu.pos && !jeu.vu;
    return `<div class="bulle ${moi ? 'moi' : ''}"><small>${esc(l.qui)}</small>${cache ? `<span class="atoi">À toi de parler</span><details><summary>Voir ce qu’il faut dire, en français</summary><p>${esc(l.fr)}</p></details>` : `${syrien(l, 'moyen')}<span class="fr">${esc(l.fr)}</span>${sons(l.id)}`}</div>`; }).join('')}</div>
  ${!joue && d.note ? `<p class="note">${gras(d.note)}</p>` : ''}
  ${joue ? `<div class="bas">${fini ? '<p>Bravo. Recommence en changeant un détail : un lieu, un plat, une heure.</p><button class="gros" data-a="role" data-r="' + esc(jeu.role) + '">Rejouer</button>' : `<button class="gros" data-a="suite">${d.lignes[jeu.pos].qui === jeu.role && !jeu.vu ? 'Afficher ma réplique' : 'Suite'}</button>`}</div>` : ''}`);
  if (joue) $('.scene').lastElementChild.scrollIntoView({ block: 'center' });
}
function suiteDialogue() {
  const d = C.dialogues.find(x => x.id === jeu.id), l = d.lignes[jeu.pos]; if (!l) return;
  if (l.qui === jeu.role && !jeu.vu) jeu.vu = true; else {
    jeu.pos++; jeu.vu = false;
    const n = d.lignes[jeu.pos]; if (n && n.qui !== jeu.role && voixLa.has(n.id)) jouer(n.id);
  }
  dialogue(jeu.id);
}

let filtre = { q: '', f: 'tous', theme: '' };
const aVerifier = i => (i.averifier || i.corrige) && !(etat.verifies[i.id]?.on && etat.verifies[i.id].maj >= (etat.corrections[i.id]?.maj || 0));
function listeLexique() {
  const q = M.norm(filtre.q);
  const l = C.expressions.filter(i => (!filtre.theme || i.theme === filtre.theme) && (filtre.f === 'tous' || (filtre.f === 'favoris' ? etat.favoris[i.id]?.on : filtre.f === 'renforcer' ? aRenforcer(i.id) : aVerifier(i)))
    && (!q || [i.pr, i.fComplet, i.fr, i.quand, i.ar, ...(i.rep || []).flatMap(r => [r.pr, r.fComplet, r.fr])].some(t => t && M.norm(t.replace(/[()]/g, ' ')).includes(q))));
  return `<p class="petit">${l.length} résultat${l.length > 1 ? 's' : ''}</p>${l.map(i => `<button class="entree" data-a="fiche" data-id="${esc(i.id)}"><span><span class="pr">${esc(i.pr)}</span><span class="fr">${esc(i.fr)}</span></span><span class="droite">${ar(i.ar)}${etat.items[i.id] ? `<span class="niv" role="img" aria-label="Niveau ${etat.items[i.id].n} sur 5">${'●'.repeat(etat.items[i.id].n)}${'○'.repeat(5 - etat.items[i.id].n)}</span>` : ''}</span></button>`).join('')}
  ${l.length ? '' : filtre.f === 'renforcer' && !q ? '<p>Rien à renforcer pour l’instant. Les expressions sur lesquelles tu hésites apparaîtront ici.</p>' : '<p>Rien trouvé. Essaie un mot français, ou la prononciation sans accents : « kifak », « sa7ten ».</p>'}`;
}
function lexique() {
  page('lexique', 'Lexique', `<input id="q" type="search" placeholder="Français ou prononciation" aria-label="Rechercher" value="${esc(filtre.q)}" autocomplete="off" autocapitalize="off" spellcheck="false">
  <div class="choixrole">${[['tous', 'Tout'], ['favoris', 'Favoris'], ['renforcer', 'À renforcer'], ['verifier', 'À vérifier']].map(([k, t]) => `<button data-a="filtre" data-f="${k}" aria-pressed="${filtre.f === k}">${t}</button>`).join('')}
  <select id="theme" aria-label="Thème"><option value="">Tous les thèmes</option>${C.themes.map(t => `<option value="${t.id}" ${filtre.theme === t.id ? 'selected' : ''}>${esc(t.titre)}</option>`).join('')}</select></div>
  ${filtre.f === 'verifier' ? '<p class="note">Ce que l’app a ajouté ou que tu as corrigé, à faire relire par une personne qui parle syrien.</p>' : ''}<div id="liste">${listeLexique()}</div>`);
}

function fiche(id) {
  const f = C.fiches.find(x => x.id === id); if (!f) return aller('programme');
  page('programme', esc(f.titre), corpsFiche(f) + `<p><button data-a="retour">Retour</button></p>`);
}
const corpsFiche = f => `<div class="cours">${f.blocs.map(b => b.p ? `<p>${gras(b.p)}</p>` : `<div class="tab"><table><thead><tr>${b.t[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.t.slice(1).map(l => `<tr>${l.map(c => /[\u0600-\u06ff]/.test(c) && !/[a-z]/.test(c) ? `<td>${ar(c)}</td>` : `<td>${gras(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</div>`;

/* ---------- Séance ---------- */
const aRenforcer = id => M.fragilite(etat.items[id]) >= 2;
let vue = null, horloge = Date.now();
const NOMS = { revision: 'Révision', nouveautes: 'Nouveautés', oral: 'À l’oral' };
function commencer() {
  etat.seance = M.construire(C, etat, M.jour()); vue = null;
  if (!etat.seance.file.length) { etat.seance = null; sauver(); return annoncer('Tout est vu et à jour. Reviens demain, ou joue un dialogue.'); }
  sauver(); aller('seance');
}
function preparerVue() {
  const s = etat.seance, e = s.file[s.pos]; if (!e) return null;
  if (e.fin) { // finir par une réussite : l'élément réussi aujourd'hui que l'on connaît le mieux
    const id = s.sus.filter(x => parId[x] && etat.items[x]).sort((a, b) => etat.items[b].n - etat.items[a].n || etat.items[b].i - etat.items[a].i)[0];
    if (!id) return null; Object.assign(e, { id, ex: 'carte' });
  }
  const it = parId[e.id]; if (!it) return null;
  const son = voixLa.has(e.id), x = e.ex ? { ex: e.ex, nb: e.nb || 3 } : M.exercice(it, etat.items[e.id] || M.nouveauRec(M.jour()), { voix: son });
  if (e.ex === 'sens' && son && Math.random() < .5) x.ex = 'ecoute';
  const v = { pos: s.pos, e, it, ...x, montre: false, res: null, dit: [] };
  if (v.ex === 'paires') {
    const l = M.paires(C, e.ids.map(i => parId[i]).filter(Boolean)); if (l.length < 2) return null;
    const hasard = () => l.map(i => i.id).sort(() => Math.random() - .5); Object.assign(v, { gauche: hasard(), droite: hasard(), faits: [], fautes: [], choisi: null, erreur: null });
  }
  if (['choix', 'sens', 'ecoute', 'reponse'].includes(v.ex)) Object.assign(v, M.choix(C, it, v.nb, etat.semaine, { mode: v.ex === 'ecoute' ? 'sens' : v.ex, vus: etat.items }));
  if (v.ex === 'trou') v.trou = M.trou(C, it, v.nb, etat.semaine, etat.items);
  if (v.ex === 'ordre') Object.assign(v, M.jetons(C, it, etat.semaine));
  if (v.ex === 'genre') { const g = M.formesGenre(it); v.femme = Math.random() < .5; v.g = g; v.formes = Math.random() < .5 ? [g.h, g.f] : [g.f, g.h]; }
  if (v.ex === 'oral' && it.fComplet && !it.fQui) v.femme = Math.random() < .5;
  return v;
}
const syllabe = pr => { const m = M.mots(pr)[0], x = m.match(/^[^aeiouâêîô]*(?:ou|[aeiouâêîô])/i); return (x ? x[0] : m.slice(0, 2)) + '…'; };
const NOTES = `<div class="notes"><button data-a="note" data-r="revoir">À revoir</button><button data-a="note" data-r="presque">Presque</button><button class="su" data-a="note" data-r="su">Su</button></div>`;
const suivant = t => `<button class="gros" data-a="suivant">${t || 'Continuer'}</button>`;
const BRAVO = { su: 'C’est ça.', presque: 'Les bons mots, dans un autre ordre. Voici celui du guide.', revoir: 'Regarde bien, on y revient dans un instant.' };

function seance() {
  const s = etat.seance; if (!s) return aller('aujourdhui');
  while (s.pos < s.file.length && (!vue || vue.pos !== s.pos)) { vue = preparerVue(); if (!vue) s.pos++; }
  if (s.pos >= s.file.length) return finSeance();
  if (vue.ex === 'ecoute' && !vue.joue) { vue.joue = true; jouer(vue.it.id); }
  const { e, it, ex } = vue, phases = M.PHASES.filter(p => s.file.some(x => x.ph === p));
  let q = '', bas = '';
  if (ex === 'decouvrir') { q = `<p class="consigne">Nouveau. Dis-le à voix haute, puis continue.</p><div class="carte">${complet(it)}</div>`; bas = suivant(); }
  if (ex === 'carte') {
    q = `<p class="consigne">Que veut dire cette expression ?</p>` + (vue.montre ? `<div class="carte">${complet(it)}</div>` : `<button class="carte" data-a="montrer">${syrien(it, 'grand')}${it.quand && M.norm(it.quand) !== M.norm(it.fr) && !it.rang ? `<span class="quand">${esc(it.quand)}</span>` : ''}<span class="touche">Touche pour retourner la carte</span></button>${sons(it.id)}`);
    bas = vue.montre ? NOTES : `<button class="gros" data-a="montrer">Retourner</button>`;
  }
  if (ex === 'paires') {
    const col = (l, c, f) => `<div>${l.map(i => `<button data-a="paire" data-c="${c}" data-i="${esc(i)}" aria-pressed="${vue.choisi?.c === c && vue.choisi.i === i}" class="${vue.faits.includes(i) ? 'juste' : vue.erreur?.[c] === i ? 'faux' : ''}" ${vue.faits.includes(i) ? 'disabled' : ''}>${f(parId[i])}</button>`).join('')}</div>`;
    q = `<p class="consigne">Associe chaque expression à son sens.</p><div class="options paires">${col(vue.gauche, 'g', i => `<span class="pr">${esc(i.pr)}</span>`)}${col(vue.droite, 'd', i => esc(i.fr))}</div>`;
    bas = vue.faits.length === vue.gauche.length ? `<p class="retour su" role="status">${vue.fautes.length ? 'Tout est associé. Les paires hésitantes reviendront.' : 'Tout juste du premier coup.'}</p>${suivant()}` : '';
  }
  if (ex === 'choix' || ex === 'reponse' || ex === 'sens' || ex === 'ecoute') {
    const versFr = ex === 'sens' || ex === 'ecoute', indice = vue.reponse ? `Sens de la formule : ${it.fr}` : versFr ? it.quand && M.norm(it.quand) !== M.norm(it.fr) ? it.quand : '' : `Ça commence par « ${syllabe(it.pr)} »`;
    q = `<p class="consigne">${{ choix: 'Comment le dit-on ?', reponse: 'On te dit cela. Que réponds-tu ?', sens: 'Que veut dire cette expression ?', ecoute: 'Écoute. Qu’est-ce que cela veut dire ?' }[ex]}</p><div class="question">${ex === 'choix' ? `<span class="grand">${esc(it.fr)}</span>${situation(it)}` : ex === 'ecoute' && !vue.res ? `<span class="sons"><button data-a="jouer" data-k="${esc(it.id)}">${ic('joue')}Réécouter</button><button data-a="jouer" data-k="${esc(it.id)}" data-lent="1">Ralenti</button></span>` : syrien(it, 'grand')}</div>
    <div class="options">${vue.options.map((o, i) => `<button data-a="option" data-i="${i}" ${vue.res ? 'disabled' : ''} class="${vue.res ? o.juste ? 'juste' : i === vue.pris ? 'faux' : '' : ''}">${versFr ? esc(o.fr) : syrien(o)}${vue.res && (o.juste || i === vue.pris) ? versFr ? o.juste ? '' : `<span class="pr">${esc(o.pr)}</span>` : ex === 'choix' && o.juste ? '' : `<span class="fr">${esc(o.fr || '')}</span>` : ''}</button>`).join('')}</div>
    ${vue.res ? sons(vue.reponse ? it.id + '>0' : it.id) : !indice ? '' : vue.indice ? `<p class="indice">${esc(indice)}</p>` : '<button class="lien" data-a="indice">Un indice</button>'}`;
    bas = vue.res ? retour() + suivant() : '';
  }
  if (ex === 'trou') {
    const t = vue.trou;
    q = `<p class="consigne">Quel mot manque ?</p><div class="question"><span class="petit">${esc(it.fr)}</span><span class="grand">${esc(t.avant)}<span class="vide">${vue.res ? esc(t.bon) : '<span class="cache">mot manquant</span>'}</span>${esc(t.apres)}</span></div>
    <div class="options">${t.options.map((o, i) => `<button data-a="option" data-i="${i}" ${vue.res ? 'disabled' : ''} class="${vue.res ? o.juste ? 'juste' : i === vue.pris ? 'faux' : '' : ''}"><span class="pr">${esc(o.pr)}</span></button>`).join('')}</div>${vue.res ? sons(it.id) : ''}`;
    bas = vue.res ? retour() + suivant() : '';
  }
  if (ex === 'genre') {
    const r = it.rep?.[0];
    q = `<p class="consigne">Tu parles à ${vue.femme ? '<b>une femme</b>' : '<b>un homme</b>'}. Quelle forme choisis-tu ?</p><div class="question">${vue.g.reponse ? `<span class="petit">On te dit « ${esc(it.pr)} ». Tu réponds :</span><span class="grand">${esc(r.fr)}</span>` : `<span class="grand">${esc(it.fr)}</span>${situation(it)}`}</div>
    <div class="options">${vue.formes.map((f, i) => `<button data-a="forme" data-i="${i}" ${vue.res ? 'disabled' : ''} class="${vue.res ? f === (vue.femme ? vue.g.f : vue.g.h) ? 'juste' : i === vue.pris ? 'faux' : '' : ''}"><span class="pr">${esc(f)}</span></button>`).join('')}</div>`;
    bas = vue.res ? retour() + suivant() : '';
  }
  if (ex === 'ordre') {
    q = `<p class="consigne">Remets les mots dans l’ordre. ${vue.tous.length - vue.bons.length > 1 ? 'Deux mots sont' : 'Un mot est'} en trop.</p><div class="question"><span class="grand">${esc(it.fr)}</span></div>
    <div class="phrase" aria-label="Ta phrase">${vue.dit.map((k, i) => `<button data-a="oter" data-i="${i}" ${vue.res ? 'disabled' : ''}>${esc(vue.tous[k])}</button>`).join('') || '<span class="petit">Touche les mots ci-dessous</span>'}</div>
    ${vue.res ? `<div class="solution">${syrien(it, 'moyen')}</div>${sons(it.id)}` : `<div class="jetons">${vue.tous.map((m, k) => `<button data-a="jeton" data-i="${k}" ${vue.dit.includes(k) ? 'disabled' : ''}>${esc(m)}</button>`).join('')}</div>`}`;
    bas = vue.res ? retour() + suivant() : `<button class="gros" data-a="valider" ${vue.dit.length ? '' : 'disabled'}>Vérifier</button>`;
  }
  if (ex === 'oral' || ex === 'dialogue') {
    let avant = '';
    if (ex === 'dialogue') { const [d, n] = it.id.split('.'), l = parId[`${d}.${n - 1}`]; avant = l ? `<div class="bulle"><small>${esc(l.qui)}</small>${syrien(l, 'moyen')}</div>` : ''; }
    const aqui = 'femme' in vue ? ` à ${vue.femme ? 'une femme' : 'un homme'}` : '';
    q = `<p class="consigne">${ex === 'dialogue' ? 'À toi de répondre dans le dialogue.' : `Dis-le à voix haute${aqui}.`}</p>${avant}<div class="question"><span class="grand">${esc(it.fr)}</span>${situation(it)}</div>
    ${vue.montre ? `<div class="carte">${syrien(it, 'grand')}${feminin(it)}${sons(it.id)}${reponses(it)}</div>${ex === 'dialogue' ? '<p class="note">Redis-la en changeant un détail.</p>' : ''}` : ex === 'dialogue' ? '' : vue.indice ? `<p class="indice">${esc(syllabe(vue.femme ? it.fComplet : it.pr))}</p>` : '<button class="lien" data-a="indice">La première syllabe</button>'}`;
    bas = vue.montre ? NOTES : `<button class="gros" data-a="montrer">Afficher la réponse</button>`;
  }
  app.className = 'enseance';
  app.innerHTML = `<header class="haut"><button class="rond" data-a="pause" aria-label="Arrêter, je reprendrai plus tard">${ic('ferme')}</button><div class="etapes">${phases.map(p => { const l = s.file.filter(x => x.ph === p).length, f = s.file.slice(0, s.pos).filter(x => x.ph === p).length; return `<span class="${p === e.ph ? 'ici' : ''}">${NOMS[p]}<i><b style="width:${100 * f / l}%"></b></i></span>`; }).join('')}</div>${outils().split('<a')[0]}</header><main>${q}</main><footer class="bas">${bas}</footer>`;
}
const retour = () => `<p class="retour ${vue.res}" role="status">${BRAVO[vue.res]}</p>`;
function repondre(res) {
  const s = etat.seance, { e, it } = vue; if (vue.note) return; vue.note = true;
  const l = parId[e.id];
  if (e.note) {
    etat.items[e.id] = { ...M.noter(etat.items[e.id] || M.nouveauRec(M.jour()), l, res, s.id, M.jour()), dx: vue.ex };
    if (!e.retour) { s.total++; if (res === 'su') s.justes++; }
  } else if (etat.items[e.id] && !e.fin) etat.items[e.id] = M.marquer(etat.items[e.id], res);
  if (res === 'su' && !s.sus.includes(it.id)) s.sus.push(it.id);
  if (res === 'revoir' && !e.fin) M.repasser(s, e);
  sauver();
}
function avancer() {
  const s = etat.seance, e = s.file[s.pos];
  s.temps[e.ph] += Math.min(60, (Date.now() - horloge) / 1000); horloge = Date.now();
  if (vue.ex === 'decouvrir' && !etat.items[e.id]) etat.items[e.id] = M.nouveauRec(M.jour());
  s.pos++; M.couperPhase(s, etat); vue = null; sauver(); seance(); scrollTo(0, 0);
}
function finSeance() {
  const s = etat.seance;
  etat.historique.push({ id: s.id, jour: M.jour(), justes: s.justes, total: s.total }); etat.historique = etat.historique.slice(-400);
  etat.seance = null; vue = null; sauver();
  const neufs = [...new Set(s.file.filter(x => x.ex === 'decouvrir').map(x => x.id))].filter(i => etat.items[i]).map(i => parId[i]);
  const durs = [...new Set(s.file.map(x => x.id))].filter(i => parId[i] && aRenforcer(i)).map(i => parId[i]);
  app.className = 'enseance';
  app.innerHTML = `<header class="haut"><span></span></header><main class="finie"><h1>Séance terminée</h1><p>${s.total ? `${s.justes} réponse${s.justes > 1 ? 's' : ''} juste${s.justes > 1 ? 's' : ''} sur ${s.total}.` : ''} Les cartes reviendront le bon jour.</p>
  ${neufs.length ? `<h2>À placer aujourd’hui dans une vraie conversation</h2><ul class="neufs">${neufs.map(i => `<li><span class="pr">${esc(i.pr)}</span><span class="fr">${esc(i.fr)}</span></li>`).join('')}</ul>` : ''}${durs.length ? `<h2>Reviendront plus souvent</h2><p>${durs.map(i => esc(i.pr)).join(' · ')}</p>` : ''}</main><footer class="bas"><a class="gros" href="#aujourdhui">Terminer</a></footer>`;
}

/* ---------- Feuilles : aide, détail, voix, correction ---------- */
function ouvrir(html) { feuille.innerHTML = `<button class="rond fermer" data-a="fermer" aria-label="Fermer">${ic('ferme')}</button>${html}`; if (!feuille.open) feuille.showModal(); feuille.scrollTop = 0; }
function rafraichir() { if (location.hash === '#seance') { if (etat.seance) seance(); } else if (location.hash === '#lexique') { $('#liste').innerHTML = listeLexique(); } else router(); }
const aide = () => { const f = C.fiches.find(x => x.id === 'prononcer'); ouvrir(`<h2>${esc(f.titre)}</h2>${corpsFiche(f)}`); };
function detail(id) {
  const i = parId[id], r = etat.items[id], v = aVerifier(i), t = C.themes.find(t => t.id === i.theme);
  ouvrir(`<div class="carte">${complet(i)}</div><p class="petit">${esc(t?.titre)}${i.sem ? `, semaine ${i.sem}` : ''}. ${r ? `Niveau ${r.n}, revient le ${r.du.split('-').reverse().join('/')}.` : 'Pas encore étudié.'}</p>
  ${i.corrige ? '<p class="note">Corrigé dans l’app.</p>' : ''}${i.averifier ? `<p class="note">${v ? 'À vérifier' : 'Vérifié'} : ${esc(i.averifier)}.</p>` : ''}
  <div class="actions"><button data-a="favori" data-id="${esc(id)}" aria-pressed="${!!etat.favoris[id]?.on}">${ic('coeur')}Favori</button><button data-a="corriger" data-id="${esc(id)}">Corriger</button>${i.averifier || i.corrige ? `<button data-a="verifie" data-id="${esc(id)}">${v ? 'Marquer vérifié' : 'À revérifier'}</button>` : ''}</div>`);
}
const CHAMPS = [['pr', 'Prononciation'], ['ar', 'Arabe'], ['fComplet', 'Forme pour une femme'], ['fr', 'Français']];
function corriger(id) {
  const i = parId[id], r = i.rep?.[0], ch = (o, p) => CHAMPS.map(([k, t]) => `<label>${t}<input id="${p}${k}" name="${p}${k}" value="${esc(o[k])}" ${k === 'ar' ? 'dir="rtl" lang="ar"' : 'autocapitalize="off" spellcheck="false"'}></label>`).join('');
  ouvrir(`<h2>Corriger</h2><form data-f="corriger" data-id="${esc(id)}">${ch(i, '')}${r ? `<h3>Réponse</h3>${ch(r, 'r-')}` : ''}<p id="err" class="retour revoir" hidden></p><div class="actions"><button class="su">Enregistrer</button>${etat.corrections[id]?.champs ? `<button type="button" data-a="original" data-id="${esc(id)}">Revenir au guide</button>` : ''}</div></form>`);
}
function enregistrerCorrection(form) {
  const id = form.dataset.id, o = origine.expressions.find(x => x.id === id), d = new FormData(form), lire = (p, b) => { const c = {}; for (const [k] of CHAMPS) { const v = (d.get(p + k) || '').trim(); if (v !== (b[k] || '')) c[k] = v; } return c; };
  if (!d.get('pr').trim() || !d.get('fr').trim() || (o.rep && !d.get('r-pr').trim())) { const e = $('#err'); e.hidden = false; e.textContent = 'La prononciation et le français sont nécessaires.'; return; }
  const champs = lire('', o); if (o.rep) { const r = lire('r-', o.rep[0]); if (Object.keys(r).length) champs.rep = r; } const reps = etat.corrections[id]?.champs?.reps; if (reps) champs.reps = reps;
  etat.corrections[id] = { champs: Object.keys(champs).length ? champs : null, maj: Date.now() }; sauver(); preparer(); vue = null; rafraichir(); detail(id); annoncer('Correction enregistrée');
}

let lecteur, url;
async function jouer(cle, lent) {
  try {
    const v = await voix.lire(cle); if (!v) return;
    lecteur?.pause(); if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([v.tampon], { type: v.type })); lecteur = new Audio(url);
    lecteur.preservesPitch = true; lecteur.webkitPreservesPitch = true; lecteur.defaultPlaybackRate = lecteur.playbackRate = lent ? .65 : 1; await lecteur.play();
  } catch { annoncer('Lecture impossible sur cet appareil.'); }
}
let magneto = null;
function arreterMicro() { const m = magneto; magneto = null; m?.r?.annuler(); }
function feuilleVoix(cle) {
  arreterMicro();
  const [id, n] = cle.split('>'), x = n === undefined ? parId[id] : parId[id].rep[n];
  ouvrir(`<h2>La voix d’un proche</h2><p>C’est le modèle que tu réécouteras : fais-le enregistrer par quelqu’un qui parle syrien. Toi, tu n’as pas besoin de t’enregistrer.</p><div class="carte">${syrien(x, 'grand')}${feminin(x)}${voixLa.has(cle) ? sons(cle).replace(/<button data-a="voix".*?<\/button>/, '') : ''}</div>
  ${microPossible ? `<button class="gros enreg" data-a="micro" data-k="${esc(cle)}">${ic('micro')}<span>Enregistrer</span></button><div class="niveau" id="niveau" hidden><i></i></div><p class="note" id="etatmicro" role="status" hidden></p>` : '<p class="note">Le micro n’est pas disponible ici. Ajoute un fichier enregistré avec le téléphone.</p>'}
  <label class="fichier">Choisir un fichier audio<input type="file" id="audio" accept="audio/*,.m4a,.mp3,.wav,.ogg,.aac" data-c="audio" data-k="${esc(cle)}"></label>
  ${voixLa.has(cle) ? `<button class="lien" data-a="oterVoix" data-k="${esc(cle)}">Supprimer cette voix</button>` : ''}<p class="petit">La voix reste sur cet appareil. Elle est incluse dans la sauvegarde.</p>`);
}
async function garderVoix(cle, blob) {
  if (!blob.size) return annoncer('Enregistrement vide. Touche Enregistrer, parle, puis touche « Arrêter et garder ».');
  try { await voix.ecrire(cle, { tampon: await blob.arrayBuffer(), type: blob.type || 'audio/mp4', maj: Date.now() }); voixLa.add(cle); navigator.storage?.persist?.(); rafraichir(); feuilleVoix(cle); annoncer('Voix gardée'); }
  catch { annoncer('Pas assez de place pour garder cette voix.'); }
}
const direMicro = t => { const p = $('#etatmicro'); if (p) { p.hidden = !t; p.textContent = t; } };
async function micro(cle, bouton) {
  if (magneto) return magneto.r?.arreter();
  const m = magneto = {}; direMicro('Si le navigateur le demande, autorise le micro.');
  try { m.r = await enregistrer($('#niveau')); } catch (e) { if (magneto === m) { magneto = null; direMicro(panneMicro(e)); } return; }
  if (magneto !== m || !feuille.open) { m.r.annuler(); if (magneto === m) magneto = null; return; }
  direMicro('J’enregistre. Parle, puis touche « Arrêter et garder ».'); bouton.classList.add('actif'); $('span', bouton).textContent = 'Arrêter et garder';
  const f = await m.r.fini; if (magneto === m) magneto = null; if (!f) return;
  await garderVoix(cle, f.blob); if (f.muet) direMicro(PRESQUE_MUET);
}

/* ---------- Voix du Studio ---------- */
let panneLien = null;
async function recevoir(dire) {
  if (!lien.reliee()) return;
  const { recues, erreur } = await lien.synchroniser(); panneLien = erreur || null;
  if (!lien.reliee()) return; // tout effacé entre-temps
  recues.forEach(k => voixLa.add(k)); let cor = 0;
  for (const [id, c] of Object.entries(lien.etatLien().corrections)) if ((c.maj || 0) > (etat.corrections[id]?.maj || 0)) { etat.corrections[id] = c; etat.verifies[id] = { on: true, maj: c.maj }; cor++; }
  if (cor) { sauver(); preparer(); }
  if (location.hash === '#reglages') { if (!document.activeElement?.matches('input')) reglages(); } else if ((recues.length || cor) && !feuille.open) rafraichir();
  const t = [recues.length && `${recues.length} nouvelle${recues.length > 1 ? 's' : ''} voix`, cor && `${cor} correction${cor > 1 ? 's' : ''}`].filter(Boolean).join(' et ');
  if (t) annoncer(`Reçu du Studio : ${t}`); else if (dire) annoncer(erreur ? erreur.message : 'Rien de nouveau pour l’instant'); else if (erreur?.code === 'cle') annoncer('Les voix n’arrivent plus : regarde dans Réglages.');
}
const lienStudio = () => new URL('studio/', location.href.split('#')[0]).href;
const sectionStudio = () => {
  const l = lien.etatLien(), champ = `<form data-f="cle"><label>Clé du dépôt des voix<input name="cle" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p id="errcle" class="retour revoir" hidden></p><button class="su">Relier</button></form>`;
  return `<section><h2>Voix du Studio</h2>${l.cle ? `<p>${panneLien ? esc(panneLien.message) : l.le ? `Relié. Dernière vérification le ${new Date(l.le).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })}.` : 'Relié.'} Les nouvelles voix arrivent à l’ouverture de l’app.</p>
  <div class="actions"><button class="su" data-a="recevoir">Chercher les nouvelles voix</button><button data-a="inviter">Envoyer le lien du Studio</button></div><p class="petit">Ce lien contient la clé : envoie-le seulement à la personne qui enregistre.</p>${panneLien?.code === 'cle' ? champ : '<button class="lien" data-a="delier">Oublier la clé</button>'}` : `<p>Une personne enregistre les expressions dans le Studio, sur son téléphone, et elles arrivent ici toutes seules.</p>${champ}`}</section>`;
};
async function inviter() {
  const url = `${lienStudio()}#cle=${lien.etatLien().cle}`;
  if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { return await navigator.share({ title: 'Studio, Arabe de Damas', url }); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); annoncer('Lien copié'); } catch { annoncer('Le lien n’a pas pu être copié.'); }
}

/* ---------- Réglages et sauvegarde ---------- */
function reglages() {
  const cor = Object.entries(etat.corrections).filter(([, c]) => c.champs).length, installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  page('', 'Réglages', `<div class="corps"><section><h2>Sauvegarde</h2><p>Ta progression, tes corrections (${cor}) et les voix (${voixLa.size}) sont gardées sur cet appareil seulement. Pour les emporter sur un autre appareil, exporte ici puis importe là-bas.</p>
  <label class="coche"><input type="checkbox" id="avecvoix" checked><span>Inclure les voix</span></label><div class="actions"><button class="su" data-a="exporter">Exporter</button><label class="fichier">Importer<input type="file" id="import" accept=".json,application/json" data-c="import"></label></div>
  <p class="petit">L’import complète ce qui est déjà là : pour chaque carte, la version la plus récente est gardée.</p></section>
  ${sectionStudio()}
  <section><h2>Affichage</h2><div class="choixrole">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => `<button data-a="theme" data-t="${k}" aria-pressed="${etat.reglages.theme === k}">${t}</button>`).join('')}</div></section>
  ${installee ? '' : `<section><h2>Installer sur le téléphone</h2><p><b>iPhone</b> : dans Safari, bouton Partager, puis « Sur l’écran d’accueil ».</p><p><b>Android</b> : dans Chrome, menu ⋮, puis « Installer l’application ».</p><p class="petit">Installe-la avant de commencer : sur iPhone, l’app installée ne reprend pas la progression faite dans Safari.</p></section>`}
  <section><h2>Tout effacer</h2><p>Efface la progression, les corrections, les favoris, les voix et la clé du Studio sur cet appareil. Exporte d’abord si tu veux les garder.</p><button data-a="effacer">Tout effacer</button></section></div>`);
}
async function exporter() {
  const e = { ...etat, seance: null }, sons_ = {};
  if ($('#avecvoix').checked) for (const k of voixLa) { const v = await voix.lire(k); if (v) sons_[k] = { type: v.type, maj: v.maj, t: versTexte(v.tampon) }; }
  const f = new File([JSON.stringify({ app: 'arabe-de-damas', v: 1, le: new Date().toISOString(), etat: e, voix: sons_ })], `arabe-sauvegarde-${M.jour()}.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (x) { if (x.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); annoncer('Sauvegarde téléchargée');
}
async function importer(f) {
  let d; try { d = JSON.parse(await f.text()); if (d.app !== 'arabe-de-damas' || d.v !== 1 || typeof d.etat?.items !== 'object') throw 0; } catch { return annoncer('Ce fichier n’est pas une sauvegarde de cette app.'); }
  etat = M.fusionner(etat, d.etat); let n = 0;
  try { for (const [k, v] of Object.entries(d.voix || {})) { const a = await voix.lire(k); if (!a || v.maj > a.maj) { await voix.ecrire(k, { tampon: versTampon(v.t), type: v.type, maj: v.maj }); voixLa.add(k); n++; } } }
  catch { annoncer('Progression importée, mais certaines voix n’ont pas pu l’être.'); sauver(); preparer(); return reglages(); }
  sauver(); preparer(); vue = null; reglages(); annoncer(`Sauvegarde importée${n ? `, ${n} voix ajoutée${n > 1 ? 's' : ''}` : ''}.`);
}

/* ---------- Actions ---------- */
const montrer = () => { vue.montre = true; seance(); };
const auto = (res, i) => { vue.res = res; vue.pris = i; repondre(res); seance(); };
const A = {
  commencer, reprendre: () => aller('seance'), pause: () => { sauver(); aller('aujourdhui'); }, montrer, suivant: avancer, aide, exporter, suite: suiteDialogue,
  note: d => { repondre(d.r); avancer(); }, indice: () => { vue.indice = true; seance(); },
  option: d => auto((vue.trou || vue).options[d.i].juste ? 'su' : 'revoir', +d.i),
  paire: ({ c, i }) => {
    const p = vue.choisi; vue.erreur = null;
    if (!p || p.c === c) vue.choisi = p?.i === i ? null : { c, i };
    else {
      vue.choisi = null;
      if (p.i === i) { vue.faits.push(i); if (etat.items[i] && !vue.fautes.includes(i)) { etat.items[i] = M.marquer(etat.items[i], 'su'); sauver(); } }
      else { vue.erreur = { [p.c]: p.i, [c]: i }; for (const k of [p.i, i]) if (!vue.fautes.includes(k)) { vue.fautes.push(k); if (etat.items[k]) etat.items[k] = M.marquer(etat.items[k], 'presque'); } sauver(); }
    }
    seance();
  },
  forme: d => auto(vue.formes[d.i] === (vue.femme ? vue.g.f : vue.g.h) ? 'su' : 'revoir', +d.i),
  jeton: d => { vue.dit.push(+d.i); seance(); }, oter: d => { vue.dit.splice(+d.i, 1); seance(); },
  valider: () => auto(M.verdictOrdre(vue.bons, vue.dit.map(k => vue.tous[k]))),
  semaine: d => { etat.semaine = +d.n; etat.majSemaine = Date.now(); sauver(); router(); scrollTo(0, 0); annoncer(`Semaine ${d.n} en cours`); },
  role: d => { jeu = { id: jeu.id, role: d.r || null, pos: 0, vu: false }; dialogue(jeu.id); },
  filtre: d => { filtre.f = d.f; lexique(); }, fiche: d => detail(d.id), retour: () => history.length > 1 ? history.back() : aller('aujourdhui'),
  fermer: () => feuille.close(), voix: d => feuilleVoix(d.k), jouer: d => jouer(d.k, d.lent), micro: (d, b) => micro(d.k, b),
  oterVoix: async d => { await voix.effacer(d.k); voixLa.delete(d.k); rafraichir(); feuilleVoix(d.k); },
  favori: d => { etat.favoris[d.id] = { on: !etat.favoris[d.id]?.on, maj: Date.now() }; sauver(); detail(d.id); rafraichir(); },
  verifie: d => { etat.verifies[d.id] = { on: aVerifier(parId[d.id]), maj: Date.now() }; sauver(); detail(d.id); rafraichir(); },
  recevoir: () => recevoir(true), inviter, delier: () => { lien.poserCle(''); reglages(); },
  corriger: d => corriger(d.id), original: d => { etat.corrections[d.id] = { champs: null, maj: Date.now() }; sauver(); preparer(); vue = null; rafraichir(); detail(d.id); },
  theme: d => { etat.reglages.theme = d.t; sauver(); if (d.t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = d.t; reglages(); },
  effacer: async (d, b) => { if (!b.dataset.sur) { b.dataset.sur = 1; b.classList.add('danger'); b.textContent = 'Toucher encore pour tout effacer'; return; } for (const k of voixLa) await voix.effacer(k); voixLa.clear(); lien.oublier(); panneLien = null; etat = M.etatVide(); sauver(); delete document.documentElement.dataset.theme; preparer(); vue = null; reglages(); annoncer('Tout est effacé'); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset, b); else if (e.target === feuille) feuille.close(); });
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.c === 'objectif') { etat.objectifs[d.n] = { on: t.checked, maj: Date.now() }; sauver(); }
  if (d.c === 'extra') { etat.extras[d.n] = { on: t.checked, maj: Date.now() }; sauver(); }
  if (d.c === 'audio' && t.files[0]) garderVoix(d.k, t.files[0]);
  if (d.c === 'import' && t.files[0]) importer(t.files[0]);
  if (t.id === 'theme') { filtre.theme = t.value; $('#liste').innerHTML = listeLexique(); }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { filtre.q = e.target.value; $('#liste').innerHTML = listeLexique(); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.f === 'corriger') enregistrerCorrection(e.target); if (e.target.dataset.f === 'cle') { const c = lien.extraireCle(new FormData(e.target).get('cle')); if (!c) { const p = $('#errcle'); p.hidden = false; p.textContent = 'Ce n’est pas une clé GitHub : elle commence par github_pat_.'; return; } lien.poserCle(c); panneLien = null; reglages(); recevoir(true); } });
feuille.addEventListener('close', arreterMicro);
document.addEventListener('keydown', e => { // clavier du PC
  if (location.hash !== '#seance' || feuille.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest('button,a,summary')) { const b = $('.bas .gros') || $('.notes .su'); if (b) { e.preventDefault(); b.click(); } }
  if (/^[1-4]$/.test(e.key)) document.querySelectorAll('.notes button, .options button:not(:disabled)')[e.key - 1]?.click();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { horloge = Date.now(); if (origine && Date.now() - lien.etatLien().le > 3e5) recevoir(); } });

/* ---------- Navigation ---------- */
function aller(h) { if (location.hash === '#' + h) router(); else location.hash = h; }
function router() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'aujourdhui';
  if (h === 'seance') { horloge = Date.now(); return seance(); }
  if (h.startsWith('fiche-')) return fiche(h.slice(6));
  if (h.startsWith('dialogue-')) return dialogue(h.slice(9));
  if (h.startsWith('theme-')) { filtre = { q: '', f: 'tous', theme: h.slice(6) }; history.replaceState(null, '', '#lexique'); return lexique(); }
  ({ programme, dialogues, lexique, reglages }[h] || aujourdhui)();
}
addEventListener('hashchange', () => { if (feuille.open) feuille.close(); if (!location.hash.startsWith('#dialogue-')) jeu = {}; router(); if (!location.hash.startsWith('#dialogue-')) scrollTo(0, 0); });
try {
  const r = await fetch('contenu.json'); if (!r.ok) throw Error(r.status);
  origine = await r.json(); try { voixLa = new Set(await voix.cles()); } catch {}
  preparer(); router(); recevoir(); navigator.storage?.persist?.();
} catch (e) { console.error(e); app.innerHTML = '<p class="attente">Le contenu n’a pas pu être chargé. Vérifie la connexion, puis rouvre l’app.</p>'; }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
