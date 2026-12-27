// Studio : enregistrer les voix, rien d'autre. Ouvert par studio/index.html.
import * as M from './moteur.js';
import * as lien from './lien.js';
import { voix } from './stockage.js';
import { enregistrer, microPossible, panneMicro, PRESQUE_MUET } from './micro.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const app = $('#app'), feuille = $('#feuille'), POS = 'arabe:studio';
let origine, semaines, faites = new Set(), pos = { s: 0, i: 0 }, prise = null, demarre = false, message = '', panne = null, partir;
try { pos = { ...pos, ...JSON.parse(localStorage.getItem(POS)) }; } catch {}

const preparer = () => { semaines = M.pistes(M.appliquerCorrections(origine, lien.etatLien().corrections)); };
const nomSemaine = s => s.sem ? `Semaine ${s.sem}` : 'En plus';
const estFaite = p => p.cles.every(k => faites.has(k));
const nbFaites = s => s.pistes.filter(estFaite).length;
const garderPos = () => { try { localStorage.setItem(POS, JSON.stringify(pos)); } catch {} };
function annoncer(t) { const a = $('#annonce'); a.textContent = t; if (a.showPopover) { if (a.matches(':popover-open')) a.hidePopover(); a.showPopover(); } a.classList.add('la'); clearTimeout(annoncer.t); annoncer.t = setTimeout(() => a.classList.remove('la'), 3500); }

function etatEnvoi() {
  const n = lien.aEnvoyer();
  if (!lien.reliee()) return `Pas encore relié${n ? ` : ${n} à envoyer` : ''}. <button class="lien" data-a="relier">Relier</button>`;
  if (panne?.code === 'cle') return `${esc(panne.message)} <button class="lien" data-a="relier">Changer la clé</button>`;
  if (panne && n) return `${n} à envoyer. ${esc(panne.message)}`;
  return n ? `Envoi… encore ${n}` : 'Tout est envoyé';
}
const direEnvoi = () => { const p = $('#envoi'); if (p) p.innerHTML = etatEnvoi(); };

function afficher() {
  const s = semaines[pos.s], fait = nbFaites(s), p = s.pistes[pos.i], ok = p && estFaite(p);
  garderPos();
  const haut = `<header class="haut"><h1>Studio</h1><p class="petit" id="envoi" role="status">${etatEnvoi()}</p></header>
  <label class="petit" for="sem">Que veux-tu enregistrer ?</label><select id="sem" ${prise ? 'disabled' : ''}>${semaines.map((x, i) => `<option value="${i}" ${i === pos.s ? 'selected' : ''}>${nomSemaine(x)} : ${nbFaites(x)} sur ${x.pistes.length}</option>`).join('')}</select>
  <div class="jauge" role="img" aria-label="${fait} sur ${s.pistes.length}"><i style="width:${100 * fait / s.pistes.length}%"></i></div>`;
  if (!p) {
    const suite = semaines.findIndex((x, i) => i > pos.s && nbFaites(x) < x.pistes.length), manque = s.pistes.length - fait;
    app.innerHTML = `${haut}<main><h2>${manque ? `Il en reste ${manque} dans cette partie` : `${nomSemaine(s)} : tout est enregistré. Merci !`}</h2>${liste(s)}</main>
    <footer class="bas">${manque ? '<button class="gros" data-a="reste">Enregistrer celles qui manquent</button>' : suite > 0 ? `<button class="gros" data-a="partie" data-n="${suite}">Passer à : ${nomSemaine(semaines[suite])}</button>` : ''}</footer>`;
    return;
  }
  app.innerHTML = `${haut}<main><div class="carte"><p class="petit">${esc(p.avant || (p.quand && p.quand !== p.x.fr ? p.quand : 'Dis cette expression comme dans la vie'))}</p>
    ${p.x.ar ? `<span class="ar dit" lang="ar" dir="rtl">${esc(p.x.ar)}</span>` : ''}<span class="pr ${p.x.ar ? 'moyen' : 'grand'}">${esc(p.x.pr)}</span><span class="fr">${esc(p.x.fr)}</span></div>
    ${microPossible ? '' : '<p class="note">Le micro n’est pas disponible dans ce navigateur. Ouvre ce lien dans Chrome ou Safari.</p>'}
    <div class="niveau" id="niveau" ${prise ? '' : 'hidden'}><i></i></div><p class="note" id="mot" role="status" ${message ? '' : 'hidden'}>${esc(message)}</p>
    ${ok && !prise ? '<div class="actions"><button data-a="ecouter">Réécouter</button><button data-a="micro">Refaire</button></div>' : ''}
    ${prise ? '' : `<div class="actions"><button class="lien" data-a="aller" data-n="${pos.i - 1}" ${pos.i ? '' : 'disabled'}>Précédente</button>${ok ? '' : `<button class="lien" data-a="aller" data-n="${pos.i + 1}">Passer</button>`}<button class="lien" data-a="corriger">Corriger le texte</button></div>
    <details><summary>Toute la liste</summary>${liste(s)}</details>`}</main>
  <footer class="bas">${prise ? '<button class="gros enreg actif" data-a="micro">Arrêter</button>' : ok ? '<button class="gros" data-a="suivante">Suivante</button>' : `<button class="gros enreg" data-a="micro" ${microPossible ? '' : 'disabled'}>Enregistrer</button>`}</footer>`;
}
const liste = s => `<div class="liste">${s.pistes.map((p, i) => `<button class="entree" data-a="aller" data-n="${i}"><span><span class="pr">${esc(p.x.pr)}</span><span class="petit">${esc(p.x.fr)}</span></span><span class="droite">${estFaite(p) ? 'Fait' : ''}</span></button>`).join('')}</div>`;
const piste = () => semaines[pos.s].pistes[pos.i];
const manquante = (s, apres) => { const l = semaines[s].pistes, i = l.findIndex((p, k) => k >= apres && !estFaite(p)); return i < 0 ? l.length : i; };
function aller(s, i) { if (prise) return; lecteur?.pause(); pos = { s, i }; message = ''; afficher(); scrollTo(0, 0); }

async function micro() {
  if (prise) return prise.arreter();
  if (demarre) return; demarre = true; lecteur?.pause();
  const p = piste(), dire = t => { message = t; const m = $('#mot'); if (m) { m.hidden = !t; m.textContent = t; } };
  dire('Si on te le demande, autorise le micro.');
  try { const barre = $('#niveau'); prise = await enregistrer(barre); } catch (e) { demarre = false; return dire(panneMicro(e)); }
  demarre = false; if (document.hidden) prise.annuler();
  // la barre suit le micro : on ne redessine que ce qui change
  message = 'J’enregistre. Parle, puis touche « Arrêter ».'; const barre = $('#niveau'); afficher(); $('#niveau').replaceWith(barre); barre.hidden = false;
  const r = await prise.fini; prise = null; message = '';
  if (r?.blob.size) {
    try {
      const v = { tampon: await r.blob.arrayBuffer(), type: r.blob.type || 'audio/mp4', maj: Date.now() };
      for (const k of p.cles) await voix.ecrire(k, v);
      lien.deposer(p.cles, v.maj); p.cles.forEach(k => faites.add(k)); navigator.storage?.persist?.();
      if (r.muet) message = PRESQUE_MUET; bientot();
    } catch { message = 'Pas assez de place sur ce téléphone pour garder cette voix.'; }
  } else if (r) message = 'Enregistrement vide. Réessaie.';
  afficher();
}
let lecteur, url;
async function ecouter() {
  try {
    const v = await voix.lire(piste().cles[0]); lecteur?.pause(); if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(new Blob([v.tampon], { type: v.type })); lecteur = new Audio(url); await lecteur.play();
  } catch { annoncer('Lecture impossible sur cet appareil.'); }
}

/* ---------- Envoi ---------- */
const bientot = (d = 4000) => { clearTimeout(partir); partir = setTimeout(envoyer, d); direEnvoi(); };
async function envoyer() {
  clearTimeout(partir); if (!lien.reliee()) return direEnvoi();
  const { recues, erreur } = await lien.synchroniser(direEnvoi);
  panne = erreur || null; recues.forEach(k => faites.add(k)); preparer();
  if (recues.length && !prise && !demarre && !feuille.open) afficher(); else direEnvoi();
  if (erreur && erreur.code !== 'cle' && lien.aEnvoyer()) partir = setTimeout(envoyer, 60000);
}

/* ---------- Fenêtres ---------- */
function ouvrir(html) { feuille.innerHTML = `<button class="rond fermer" data-a="fermer" aria-label="Fermer">✕</button>${html}`; if (!feuille.open) feuille.showModal(); }
const relier = () => ouvrir(`<h2>Relier ce téléphone</h2><p>Colle ici le lien reçu ou la clé. Tes enregistrements partiront ensuite tout seuls.</p><form data-f="relier"><label>Lien ou clé<input name="cle" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p id="err" class="retour revoir" hidden></p><button class="su">Relier</button></form>`);
const CHAMPS = [['pr', 'Prononciation'], ['ar', 'Arabe'], ['fr', 'Français']];
const corriger = () => { const x = piste().x; ouvrir(`<h2>Corriger le texte</h2><p>La correction arrivera aussi dans son app.</p><form data-f="corriger">${CHAMPS.map(([k, t]) => `<label>${t}<input name="${k}" value="${esc(x[k])}" ${k === 'ar' ? 'dir="rtl" lang="ar"' : 'autocapitalize="off" spellcheck="false"'}></label>`).join('')}<p id="err" class="retour revoir" hidden></p><button class="su">Enregistrer</button></form>`); };
const erreur = t => { const e = $('#err'); e.hidden = false; e.textContent = t; };
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, d = new FormData(f);
  if (f.dataset.f === 'relier') { const c = lien.extraireCle(d.get('cle')); if (!c) return erreur('Je ne trouve pas de clé dans ce texte. Copie le lien entier.'); lien.poserCle(c); panne = null; feuille.close(); afficher(); return envoyer(); }
  const v = Object.fromEntries(CHAMPS.map(([k]) => [k, (d.get(k) || '').trim()])), p = piste();
  if (!v.pr || !v.fr) return erreur('La prononciation et le français sont nécessaires.');
  lien.deposerCorrections(M.corrigerPiste(origine, lien.etatLien().corrections, p.cles, p.x, v, Date.now()));
  const cle = p.cles[0]; preparer(); pos.i = Math.max(0, semaines[pos.s].pistes.findIndex(q => q.cles.includes(cle))); feuille.close(); afficher(); annoncer('Correction gardée'); bientot(500);
});
const A = {
  micro, ecouter, relier, corriger, fermer: () => feuille.close(), aller: d => aller(pos.s, +d.n), reste: () => aller(pos.s, manquante(pos.s, 0)),
  suivante: () => { aller(pos.s, manquante(pos.s, pos.i + 1)); }, partie: d => aller(+d.n, manquante(+d.n, 0)),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset); else if (e.target === feuille) feuille.close(); });
document.addEventListener('change', e => { if (e.target.id === 'sem') { const s = +e.target.value; aller(s, manquante(s, 0)); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { prise?.annuler(); } else if (origine) envoyer(); });
addEventListener('online', () => { if (origine) envoyer(); });

/* ---------- Départ ---------- */
const recue = lien.extraireCle(location.hash); if (recue) { lien.poserCle(recue); history.replaceState(null, '', location.pathname); }
try { const t = JSON.parse(localStorage.getItem('arabe:etat'))?.reglages?.theme; if (t && t !== 'auto') document.documentElement.dataset.theme = t; } catch {}
try {
  const r = await fetch('../contenu.json'); if (!r.ok) throw Error(r.status);
  origine = await r.json(); try { faites = new Set(await voix.cles()); } catch {}
  preparer(); if (!semaines[pos.s]) pos = { s: 0, i: 0 }; pos.i = manquante(pos.s, 0); afficher(); envoyer(); navigator.storage?.persist?.();
} catch (e) { console.error(e); app.innerHTML = '<p class="attente">Le contenu n’a pas pu être chargé. Vérifie la connexion, puis rouvre le Studio.</p>'; }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
