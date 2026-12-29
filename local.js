// Bibliothèque locale du téléphone : tout reste dans l'appareil (IndexedDB), rien n'est envoyé.
{
const ouvre = new Promise((ok, ko) => { const r = indexedDB.open('bolus', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('sons'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const tx = async (s, mode, f) => { const b = await ouvre; return new Promise((ok, ko) => { const t = b.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = () => ko(t.error); }); };
const suivi = new Set(), dire = () => suivi.forEach(f => f());
const snap = (p, v) => ({ id: p.split('/').pop(), exists: v !== undefined, data: () => v, metadata: { fromCache: false } });
const doc = p => ({ get: async () => snap(p, await tx('docs', 'readonly', s => s.get(p))), set: async v => { await tx('docs', 'readwrite', s => s.put(JSON.parse(JSON.stringify(v)), p)); dire(); }, delete: async () => { await tx('docs', 'readwrite', s => s.delete(p)); dire(); } });
const collection = c => {
  const get = async () => { const r = IDBKeyRange.bound(c + '/', c + '/\uffff'), b = await ouvre; const [K, V] = await new Promise((ok, ko) => { const s = b.transaction('docs').objectStore('docs'), k = s.getAllKeys(r), v = s.getAll(r); v.onsuccess = () => ok([k.result, v.result]); v.onerror = () => ko(v.error); }); const d = K.map((k, i) => [k, V[i]]).filter(([k]) => !k.slice(c.length + 1).includes('/')).map(([k, v]) => snap(k, v)); return { docs: d, empty: !d.length, size: d.length, metadata: { fromCache: false } }; };
  return { get, onSnapshot: (f, ko) => { const g = () => get().then(f, ko); suivi.add(g); g(); return () => suivi.delete(g); } };
};
const caps = { db: { doc, collection }, user: { id: async () => 'moi' } };
window.claude = { use: async n => caps[n] || null };

// Le script voyage dans une boîte « uuid » à la fin du fichier audio, que les autres lecteurs ignorent.
const MARQUE = 'BOLUSPODCASTv001';
async function extraire(f) {
  const lire = async (a, n) => new DataView(await f.slice(a, a + n).arrayBuffer());
  const txt = (d, o, n) => String.fromCharCode(...new Uint8Array(d.buffer, o, n));
  for (let o = 0; o + 8 <= f.size;) { const d = await lire(o, 32); let n = d.getUint32(0); const ty = txt(d, 4, 4); if (n === 1) n = Number(d.getBigUint64(8)); if (n === 0) n = f.size - o; if (n < 8) break; if (ty === 'uuid' && txt(d, 8, 16) === MARQUE) return JSON.parse(await f.slice(o + 24, o + n).text()); o += n; }
  throw { m: `« ${f.name} » n'a pas été créé par Bolus.` };
}
const urls = new Map();
window.BolusLocal = {
  async importer(f) {
    const x = await extraire(f); if (!/^[a-z0-9-]{1,60}$/i.test(x.id) || !Array.isArray(x.episode?.chapitres) || !Array.isArray(x.parts)) throw { m: `« ${f.name} » est incomplet.` };
    navigator.storage?.persist?.().catch(() => {});
    try { const son = new Blob([await f.arrayBuffer()], { type: 'audio/mp4' }); await tx('sons', 'readwrite', s => s.put(son, x.id)); } catch { throw { m: "Il n'y a plus assez de place dans le téléphone pour ce podcast." }; }
    this.liberer(x.id); for (const [i, p] of x.parts.entries()) await doc(`episodes/${x.id}/parts/${String(i).padStart(2, '0')}`).set(p);
    await doc('episodes/' + x.id).set({ ...x.episode, octets: f.size, sources: false, cree: new Date().toISOString() });
  },
  async url(id) { if (!urls.has(id)) { const b = await tx('sons', 'readonly', s => s.get(id)); if (!b) return ''; urls.set(id, URL.createObjectURL(b)); } return urls.get(id); },
  liberer(id) { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } },
  async oublier(id) { this.liberer(id); await tx('sons', 'readwrite', s => s.delete(id)); this.place().then(p => { document.getElementById('place').textContent = p; }); },
  async place() { const c = await tx('sons', 'readonly', s => s.getAll()); const o = c.reduce((a, b) => a + b.size, 0); return c.length ? `${c.length} podcast${c.length > 1 ? 's' : ''}, ${(o / 1e6).toFixed(1).replace('.', ',')} Mo dans ce téléphone.` : 'Aucun podcast dans ce téléphone.'; }
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
