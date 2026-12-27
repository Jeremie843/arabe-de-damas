import fs from 'node:fs'; import assert from 'node:assert/strict'; import test from 'node:test';
import * as M from '../moteur.js';
const C = JSON.parse(fs.readFileSync(new URL('../contenu.json', import.meta.url)));
const it = pr => C.expressions.find(i => i.pr === pr);
test('révision espacée 1, 3, 7, 14, 30', () => {
  let r = M.nouveauRec('2026-01-01'), j = '2026-01-01'; const ecarts = [];
  for (let k = 0; k < 6; k++) { r = M.noter(r, it('kîfak'), 'su', 's' + k, j); ecarts.push((Date.parse(r.du) - Date.parse(j)) / 864e5); j = r.du; }
  assert.deepEqual(ecarts, [1, 3, 7, 14, 30, 30]);
});
test('monter après 2 réussites dans deux séances différentes', () => {
  let r = M.nouveauRec('2026-01-01'); r = M.noter(r, it('kîfak'), 'su', 'a', '2026-01-01'); r = M.noter(r, it('kîfak'), 'su', 'a', '2026-01-01');
  assert.equal(r.n, 1); const du = r.du; r = M.noter(r, it('kîfak'), 'su', 'b', '2026-01-01'); assert.equal(r.n, 2); assert.equal(r.du, du);
});
test('descendre après 2 erreurs, presque = demain, mot seul saute le 3', () => {
  let r = { ...M.nouveauRec('2026-01-01'), n: 4 };
  r = M.noter(M.noter(r, it('khibz'), 'revoir', 'a', '2026-01-01'), it('khibz'), 'revoir', 'a', '2026-01-01'); assert.equal(r.n, 2); assert.equal(r.i, -1);
  assert.equal(M.noter(r, it('khibz'), 'presque', 'a', '2026-02-28').du, '2026-03-01');
  assert.deepEqual(M.niveaux(it('khibz')), [1, 2, 4]); assert.deepEqual(M.niveaux(it('kîfak')), [1, 2, 3, 4]);
  assert.equal(M.niveaux(C.expressions.find(i => i.type === 'replique')).at(-1), 5);
});
test('3, 5 ou 7 nouveautés', () => { const n = (j, t) => M.nbNouveautes([{ justes: j, total: t }]); assert.deepEqual([M.nbNouveautes([]), n(5, 10), n(6, 10), n(9, 10), n(10, 10)], [5, 3, 5, 5, 7]); });
test('choix : une seule bonne réponse, options distinctes', () => {
  for (const i of C.expressions) for (const nb of [2, 4]) for (let k = 0; k < 5; k++) {
    const q = M.choix(C, i, nb, i.sem || 1); assert.equal(q.options.length, nb, i.id); assert.equal(q.options.filter(o => o.juste).length, 1);
    assert.equal(new Set(q.options.map(o => M.norm(o.pr))).size, nb, i.id);
    if (!q.reponse) assert.equal(q.options.filter(o => M.norm(o.fr) === M.norm(i.fr)).length, 1, i.id);
  }
});
test('phrases : remettre dans l’ordre', () => {
  for (const i of C.expressions.filter(M.peutAssembler)) { const q = M.jetons(C, i, i.sem || 1); const plus = q.tous.length - q.bons.length; assert.ok(plus === 1 || plus === 2, i.id); assert.equal(M.verdictOrdre(q.bons, q.bons), 'su'); }
  assert.equal(M.verdictOrdre(['a', 'b'], ['b', 'a']), 'presque'); assert.equal(M.verdictOrdre(['a', 'b'], ['a', 'c']), 'revoir');
});
test('correction appliquée sans toucher à l’original', () => { const id = it('kîfak').id; const c = M.appliquerCorrections(C, { [id]: { champs: { pr: 'x', rep: { pr: 'y' } } } }); const i = c.expressions.find(x => x.id === id); assert.equal(i.pr + i.rep[0].pr, 'xy'); assert.ok(it('kîfak')); });
test('fusion : le plus récent gagne, rien ne se perd', () => {
  const a = M.etatVide(), b = M.etatVide(); a.items = { x: { n: 1, maj: 1 }, z: { n: 4, maj: 9 } }; b.items = { x: { n: 3, maj: 2 }, y: { n: 2, maj: 1 }, z: { n: 1, maj: 1 } };
  const f = M.fusionner(a, b); assert.deepEqual([f.items.x.n, f.items.y.n, f.items.z.n], [3, 2, 4]);
});
test('8 semaines simulées, une séance par jour, 85 % de réussite', () => {
  let g = 7; const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const e = M.etatVide(); let j = '2026-01-01'; const passages = [];
  for (let d = 0; d < 120 && e.semaine < 9; d++, j = M.plusJours(j, 1)) {
    const s = M.construire(C, e, j, r, d); assert.ok(s.file.length > 0);
    while (s.pos < s.file.length) {
      const q = s.file[s.pos];
      if (q.ex === 'decouvrir') { assert.ok(!e.items[q.id]); e.items[q.id] = M.nouveauRec(j, d); }
      else if (!q.fin) { assert.ok(e.items[q.id], 'jamais testé avant d’être présenté'); const x = C.expressions.find(i => i.id === q.id); assert.ok(M.exercice(x, e.items[q.id], r).ex);
        const res = r() < .85 ? 'su' : 'revoir'; if (q.note) { e.items[q.id] = M.noter(e.items[q.id], x, res, s.id, j, d); if (!q.retour) { s.total++; if (res === 'su') s.justes++; } } if (res === 'revoir') M.repasser(s, q); }
      s.pos++;
    }
    e.historique.push({ id: s.id, justes: s.justes, total: s.total });
    if (M.progresSemaine(C, e, e.semaine).part >= .8) { passages.push(d + 1); e.semaine++; }
  }
  console.log('Semaine suivante proposée aux jours :', passages.join(', ')); assert.ok(passages.length >= 6);
});
test('studio : chaque carte a sa piste, une seule fois', () => {
  const cles = [...C.expressions.flatMap(e => [e.id, ...(e.rep || []).map((r, i) => e.id + '>' + i)]), ...C.dialogues.flatMap(d => d.lignes.map(l => l.id))], p = M.pistes(C).flatMap(s => s.pistes);
  assert.deepEqual(p.flatMap(x => x.cles).sort(), cles.sort()); assert.equal(new Set(p.map(x => x.x.pr + '|' + (x.x.ar || ''))).size, p.length);
});
test('studio : une correction touche toutes les cartes identiques, puis s’annule', () => {
  for (const p of M.pistes(C).flatMap(s => s.pistes)) {
    const v = { pr: p.x.pr + 'z', ar: (p.x.ar || '') + 'ز', fr: p.x.fr + ' !' }, c = M.corrigerPiste(C, {}, p.cles, p.x, v, 1), q = M.pistes(M.appliquerCorrections(C, c)).flatMap(s => s.pistes).filter(x => x.cles.some(k => p.cles.includes(k)));
    assert.equal(q.length, 1, p.cles[0]); assert.deepEqual([...q[0].cles].sort(), [...p.cles].sort()); assert.equal(q[0].x.fr, v.fr);
    const r = M.corrigerPiste(C, c, p.cles, q[0].x, { pr: p.x.pr, ar: p.x.ar || '', fr: p.x.fr }, 2); assert.ok(Object.values(r).every(x => !x.champs), p.cles[0]);
  }
});
