// Lien avec le dépôt privé des voix. Le Studio y dépose les voix et les corrections, l'app les reprend.
// La clé d'accès reste dans ce navigateur : elle n'est ni dans le code, ni dans la sauvegarde exportée.
import { voix, versTexte, versTampon } from './stockage.js';
const DEPOT = 'https://api.github.com/repos/Jeremie843/arabe-voix', CLE = 'arabe:lien', CORR = 'corrections.json';
const lire = () => { let l; try { l = JSON.parse(localStorage.getItem(CLE)); } catch {} return { cle: '', shas: {}, file: {}, corrections: {}, corrAEnvoyer: false, le: 0, ...l }; };
const changer = f => { const l = lire(); f(l); localStorage.setItem(CLE, JSON.stringify(l)); return l; };
export const etatLien = lire;
export const reliee = () => !!lire().cle;
export const extraireCle = t => t.match(/github_pat_\w{20,}|ghp_\w{20,}/)?.[0] || '';
export const poserCle = cle => changer(l => { l.cle = cle; });
export const oublier = () => localStorage.removeItem(CLE);
export const aEnvoyer = () => { const l = lire(); return Object.keys(l.file).length + (l.corrAEnvoyer ? 1 : 0); };
export const deposer = (cles, maj) => changer(l => { for (const k of cles) l.file[k] = maj; });
export const deposerCorrections = c => changer(l => { Object.assign(l.corrections, c); l.corrAEnvoyer = true; });

const chemin = cle => `voix/${cle.replace('>', '~')}.json`, cleDe = c => c.slice(5, -5).replace('~', '>');
const enBase64 = t => versTexte(new TextEncoder().encode(t));
const panne = (code, message) => Object.assign(new Error(message), { code });
async function appel(route, options = {}) {
  let r;
  try { r = await fetch(DEPOT + route, { cache: 'no-store', ...options, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + lire().cle, ...options.headers } }); }
  catch { throw panne('reseau', 'Pas de connexion. Ça repartira tout seul.'); }
  if (r.ok) return r;
  if (r.status === 401) throw panne('cle', 'La clé n’est plus valable. Il en faut une nouvelle.');
  if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after')))) throw panne('attente', 'GitHub demande de patienter. Réessaie dans une heure.');
  if (r.status === 403 || (r.status === 404 && !options.method)) throw panne('cle', 'La clé n’ouvre pas le dépôt des voix. Vérifie qu’elle vise arabe-voix, avec « Contents » en lecture et écriture.');
  if (r.status === 409 || r.status === 422) throw panne('conflit', 'Le dépôt a changé entre-temps.');
  throw panne('autre', `GitHub a répondu ${r.status}. Réessaie plus tard.`);
}
const distant = async () => new Map((await (await appel('/git/trees/main?recursive=1')).json()).tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
const contenu = async sha => (await appel('/git/blobs/' + sha, { headers: { Accept: 'application/vnd.github.raw+json' } })).json();
async function pousser(c, texte, sha, message) {
  const r = await (await appel('/contents/' + encodeURI(c), { method: 'PUT', body: JSON.stringify({ message, content: enBase64(texte), branch: 'main', ...(sha && { sha }) }) })).json();
  changer(l => { l.shas[c] = r.content.sha; }); return r.content.sha;
}
const fondre = (l, c) => { for (const [id, x] of Object.entries(c)) if (x && (x.maj || 0) > (l.corrections[id]?.maj || 0)) l.corrections[id] = x; };

async function envoyer(la, dire) {
  for (const [cle, maj] of Object.entries(lire().file)) {
    const v = await voix.lire(cle);
    if (v) {
      const texte = JSON.stringify({ type: v.type, maj: v.maj, t: versTexte(v.tampon) }), c = chemin(cle);
      for (let essai = 0; ; essai++) {
        try { la.set(c, await pousser(c, texte, la.get(c), `Voix : ${cle}`)); break; }
        catch (e) { if (e.code !== 'conflit' || essai === 2) throw e; la = await distant(); }
      }
    }
    changer(l => { if (l.file[cle] === maj) delete l.file[cle]; }); dire?.(); // refaite pendant l'envoi : elle repartira
  }
  for (let essai = 0; lire().corrAEnvoyer; essai++) {
    try {
      if (la.has(CORR)) { const c = await contenu(la.get(CORR)); changer(l => fondre(l, c)); }
      const texte = JSON.stringify(lire().corrections, null, 1); la.set(CORR, await pousser(CORR, texte, la.get(CORR), 'Corrections'));
      changer(l => { if (JSON.stringify(l.corrections, null, 1) === texte) l.corrAEnvoyer = false; }); dire?.();
    } catch (e) { if (e.code !== 'conflit' || essai >= 2) throw e; la = await distant(); }
  }
  return la;
}
async function recevoir(la) {
  const recues = [], shas = lire().shas;
  const reste = [...la].filter(([c, sha]) => /^voix\/.+\.json$/.test(c) && shas[c] !== sha);
  const un = async () => {
    for (let x; (x = reste.shift());) {
      const [c, sha] = x, cle = cleDe(c), v = await contenu(sha);
      if (lire().file[cle]) continue; // une prise plus récente attend de partir d'ici
      await voix.ecrire(cle, { tampon: versTampon(v.t), type: v.type, maj: v.maj }); changer(l => { l.shas[c] = sha; }); recues.push(cle);
    }
  };
  const fins = await Promise.allSettled([un(), un(), un(), un()]);
  if (la.has(CORR) && shas[CORR] !== la.get(CORR)) { const c = await contenu(la.get(CORR)); changer(l => { fondre(l, c); l.shas[CORR] = la.get(CORR); }); }
  return { recues, erreur: fins.find(f => f.status === 'rejected')?.reason };
}
let enCours = null, encore = false;
// Envoie ce qui attend, puis reprend ce qui est nouveau. Renvoie { recues, erreur } ; ce qui est reçu avant une coupure est gardé.
export function synchroniser(dire) {
  if (enCours) { encore = true; return enCours; }
  return enCours = (async () => {
    const recues = []; let erreur;
    try {
      do { encore = false; const r = await recevoir(await envoyer(await distant(), dire)); recues.push(...r.recues); erreur = r.erreur; } while (encore && !erreur);
      if (!erreur) changer(l => { l.le = Date.now(); });
    } catch (e) { erreur = e; }
    return { recues, erreur };
  })().finally(() => { enCours = null; });
}
