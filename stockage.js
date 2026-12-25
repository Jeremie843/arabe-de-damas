// Tout reste sur l'appareil : progression dans localStorage, voix dans IndexedDB.
import { etatVide } from './moteur.js';
const CLE = 'arabe:etat';
export function lireEtat() {
  try { const e = JSON.parse(localStorage.getItem(CLE)); if (e?.v === 1) return { ...etatVide(), ...e }; } catch {}
  return etatVide();
}
export function ecrireEtat(e) { try { localStorage.setItem(CLE, JSON.stringify(e)); return true; } catch { return false; } }

let bd;
const base = () => bd ??= new Promise((ok, ko) => {
  const d = indexedDB.open('arabe', 1);
  d.onupgradeneeded = () => d.result.createObjectStore('voix');
  d.onsuccess = () => ok(d.result); d.onerror = () => ko(d.error);
});
async function op(mode, f) {
  const b = await base();
  return new Promise((ok, ko) => { const t = b.transaction('voix', mode), r = f(t.objectStore('voix')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ko(t.error); });
}
// Une voix = { tampon, type, maj } (tampon plutôt que Blob : plus fiable sur iPhone)
export const voix = {
  cles: () => op('readonly', s => s.getAllKeys()),
  lire: k => op('readonly', s => s.get(k)),
  ecrire: (k, v) => op('readwrite', s => s.put(v, k)),
  effacer: k => op('readwrite', s => s.delete(k)),
};
export const versTexte = tampon => { const o = new Uint8Array(tampon); let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s); };
export const versTampon = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer;
