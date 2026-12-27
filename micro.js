// Enregistrement au micro, partagé par l'app et le Studio.
export const microPossible = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export const PRESQUE_MUET = 'Je n’ai entendu presque aucun son. Écoute le résultat ; s’il est vide, vérifie quel micro est choisi, puis réenregistre.';
const PANNES = {
  NotAllowedError: /Android/.test(navigator.userAgent)
    ? `Le micro est bloqué. 1) Ouvre Chrome, menu ⋮, Paramètres, Paramètres des sites, Micro : active-le, et si ${location.hostname} est dans les sites bloqués, autorise-le. 2) Dans les paramètres du téléphone : Applications, Chrome, Autorisations, Micro : autorise-le. 3) Ferme cette app, rouvre-la et réessaie.`
    : 'Le micro est bloqué. Sur ordinateur : clique sur l’icône à gauche de l’adresse, autorise le micro, puis recharge la page. Sur iPhone : Réglages, Apps, Safari, Micro.',
  NotFoundError: 'Aucun micro trouvé sur cet appareil. Branche-en un, ou ajoute un fichier audio.',
  NotReadableError: 'Le micro ne répond pas. Une autre application l’utilise peut-être : ferme-la, puis réessaie.',
};
export const panneMicro = e => PANNES[e.name] || `Le micro n’a pas pu démarrer (${e.name}).`;
// Renvoie { arreter, annuler, fini } ; fini donne { blob, muet }, ou null si annulé. S'arrête seul après 20 s.
export async function enregistrer(barre) {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: true }), couper = () => flux.getTracks().forEach(t => t.stop());
  try {
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t)), morceaux = [];
    const rec = new MediaRecorder(flux, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000 });
    let garder = false, max = 0, vues = 0, ctx, minuterie;
    const fini = new Promise(ok => { rec.onstop = () => {
      couper(); clearTimeout(minuterie); if (ctx && ctx.state !== 'closed') ctx.close();
      ok(garder ? { blob: new Blob(morceaux, { type: rec.mimeType || type }), muet: vues > 20 && max < .02 } : null);
    }; });
    const stop = g => { if (rec.state === 'recording') { garder = g; rec.stop(); } };
    rec.ondataavailable = e => e.data.size && morceaux.push(e.data);
    rec.start(); minuterie = setTimeout(() => stop(true), 20000);
    try { // barre de niveau : montre que le micro entend quelque chose
      ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.();
      const an = ctx.createAnalyser(), d = new Uint8Array(an.fftSize); ctx.createMediaStreamSource(flux).connect(an); barre.hidden = false;
      const voir = () => {
        if (rec.state !== 'recording') return;
        if (ctx.state === 'running') { an.getByteTimeDomainData(d); const n = Math.max(...d.map(x => Math.abs(x - 128))) / 128; max = Math.max(max, n); vues++; barre.firstElementChild.style.width = Math.min(100, n * 160) + '%'; }
        requestAnimationFrame(voir);
      }; voir();
    } catch {}
    return { arreter: () => stop(true), annuler: () => stop(false), fini };
  } catch (e) { couper(); throw e; }
}
