{
const E = Ecriture, $ = id => document.getElementById(id);
const LOCAL = window.BolusLocal || null; // lecteur hors ligne du téléphone
const MAC = window.BolusMac || { actif: false }; // application installée sur le Mac
const nn = i => String(i).padStart(2, '0');
const clone = o => JSON.parse(JSON.stringify(o));
const MOTS_MIN = 150; // débit de référence, en mots par minute

/* ---------- petites briques d'interface ---------- */
function h(tag, a, ...k) {
  const e = document.createElement(tag);
  for (const [n, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (n.startsWith('on')) e.addEventListener(n.slice(2), v);
    else if (n === 'class') e.className = v;
    else if (n in e && n !== 'list' && typeof v !== 'string') e[n] = v;
    else e.setAttribute(n, v === true ? '' : v);
  }
  e.append(...k.flat(9).filter(x => x != null && x !== false));
  return e;
}
const TRACES = {
  poub: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zM10 11v8h1.6v-8zM12.6 11v8h1.6v-8z', play: 'M7 4v16l13-8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', av: 'M5 5v14l9-7zM15 5h3v14h-3z', re: 'M19 5v14l-9-7zM6 5h3v14H6z',
  p15: 'M12 5V1l6 5-6 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z', m15: 'M12 5V1L6 6l6 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z', bas: 'M12 16 4 8l1.6-1.6L12 12.8l6.4-6.4L20 8z', ret: 'M15 4 7 12l8 8 1.6-1.6L10.2 12l6.4-6.4z', x: 'M5 6.4 6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12z'
};
const ico = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', TRACES[n]); s.append(p); return s; };
const duree = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), H = Math.floor(m / 60); return H ? `${H} h ${nn(m % 60)}` : m ? `${m} min` : `${s} s`; };
const horloge = s => { s = Math.max(0, Math.round(s)); const H = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (H ? H + ':' + nn(m) : m) + ':' + nn(s % 60); };
const pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
const theme = ep => 't-' + (E.THEMES[ep?.theme] ? ep.theme : 'autre');
let avisT; function avis(t, ms = 6000) { const a = $('avis'); const d = document.querySelector('dialog[open]'); (d || document.body).append(a); a.textContent = t; a.hidden = false; clearTimeout(avisT); avisT = setTimeout(() => a.hidden = true, ms); }
function demander(titre, texte, oui) {
  return new Promise(res => {
    const d = $('question'); let r = false;
    $('question-corps').replaceChildren(h('h2', {}, titre), h('p', {}, texte), h('div', { class: 'pied' }, h('button', { type: 'button', onclick: () => d.close() }, 'Annuler'), h('button', { type: 'button', class: 'plein', onclick: () => { r = true; d.close(); } }, oui)));
    d.addEventListener('close', () => res(r), { once: true }); d.showModal();
  });
}
function seringue(ep, { fin, glisser } = {}) {
  const corps = h('div', { class: 'corps' }, h('i', { class: 'vol' }), h('i', { class: 'tige' }), h('i', { class: 'piston' }));
  const s = h('div', { class: 'ser' + (fin ? ' fin' : ''), 'aria-hidden': glisser ? null : 'true' }, h('i', { class: 'pouce' }), corps, h('i', { class: 'cone' }), h('i', { class: 'aig' }));
  s.graduer = f => { corps.querySelectorAll('.grad').forEach(g => g.remove()); f.forEach(x => { const g = h('i', { class: 'grad' }); g.style.left = x * 100 + '%'; corps.append(g); }); };
  s.mettre = f => s.style.setProperty('--p', Math.min(100, Math.max(0, f * 100)).toFixed(2) + '%');
  if (glisser) {
    s.setAttribute('role', 'slider'); s.tabIndex = 0; s.setAttribute('aria-label', "Position dans l'épisode"); s.setAttribute('aria-valuemin', 0); s.setAttribute('aria-valuemax', 100);
    const f = e => { const r = corps.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
    let g = false;
    s.addEventListener('pointerdown', e => { g = true; s.setPointerCapture(e.pointerId); s.mettre(f(e)); });
    s.addEventListener('pointermove', e => g && s.mettre(f(e)));
    s.addEventListener('pointerup', e => { if (g) { g = false; glisser(f(e)); } });
    s.addEventListener('pointercancel', () => { g = false; });
    s.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); saut(d); } });
    s.enCours = () => g;
  }
  return s;
}

/* ---------- état ---------- */
const S = { eps: new Map(), prog: new Map(), pret: false, erreur: '', filtre: 'tous', q: '', vue: '' };
let db, sample, tts, downloads, uid = null, job = null, vox = null;
const regl = Object.assign({ vit: 1, source: 'auto', voix: '', menage: false }, (() => { try { return JSON.parse(localStorage.getItem('bolus.reglages')) || {}; } catch { return {}; } })());
const garderRegl = () => { try { localStorage.setItem('bolus.reglages', JSON.stringify(regl)); } catch {} };

const total = ep => ep.audio?.duree || (ep.chapitres || []).reduce((s, c) => s + (c.mots || 0), 0) / MOTS_MIN * 60;
const avance = ep => { const p = S.prog.get(ep.id); return !p ? 0 : p.fini ? 1 : p.d ? Math.min(1, p.t / p.d) : 0; };
const ecoutable = ep => (ep.chapitres || []).some(c => c.etat === 'ok');
const alertes = ep => (ep.chapitres || []).reduce((s, c) => s + (c.alertes || 0), 0);
function etat(ep) {
  if (job?.id === ep.id) return `Écriture ${job.fait + 1} sur ${job.n}`; if (vox?.id === ep.id) return `Voix ${Math.round(vox.k / vox.n * 100)} %`;
  if (ep.statut !== 'pret') return 'Écriture à terminer';
  const p = S.prog.get(ep.id);
  if (p?.fini) return 'Écouté'; if (p?.t > 5) return `${duree((p.d || total(ep)) - p.t)} restantes`; return duree(total(ep));
}
const occupe = ep => job?.id === ep.id || vox?.id === ep.id; // écriture ou voix en cours
const tri = () => [...S.eps.values()].sort((a, b) => String(b.cree).localeCompare(String(a.cree)));

/* ---------- bibliothèque ---------- */
function dessiner() {
  const ep = S.eps.get(S.vue);
  $('biblio').hidden = !!ep; $('fiche').hidden = !ep;
  if (ep) fiche(ep); else { une(); liste(); }
  mini();
}
function une() {
  const u = $('une');
  if (S.erreur) return u.replaceChildren(h('div', { class: 'bande' }, h('div', { class: 'large' }, h('h1', {}, 'Bibliothèque injoignable'), h('p', {}, S.erreur))));
  if (!S.pret) return;
  const L = tri();
  if (!L.length && LOCAL) return u.replaceChildren(h('div', { class: 'bande' }, h('div', { class: 'large' }, h('h1', {}, 'Tes podcasts, sans réseau'), h('p', {}, "Ajoute un fichier audio créé par Bolus. Il est copié dans ce téléphone et se lit hors ligne, écran verrouillé."), h('div', { class: 'rang' }, h('button', { class: 'plein', type: 'button', onclick: () => ajouter() }, 'Ajouter un podcast')))));
  if (!L.length) return u.replaceChildren(h('div', { class: 'bande' }, h('div', { class: 'large' }, h('h1', {}, 'Dépose un cours, écoute-le en chemin'), h('p', {}, "Choisis un PDF : cours, recommandation ou article. Claude en écrit une version à écouter, chapitre par chapitre, puis l'application la lit."), h('div', { class: 'rang' }, h('button', { class: 'plein', type: 'button', onclick: () => ajouter() }, 'Choisir un PDF')))));
  const cours = L.filter(e => ecoutable(e) && avance(e) > 0 && avance(e) < 1).sort((a, b) => String(S.prog.get(b.id)?.le).localeCompare(String(S.prog.get(a.id)?.le)))[0];
  const ep = cours || L.find(e => ecoutable(e) && !avance(e)) || L[0], pr = S.prog.get(ep.id), s = seringue(ep);
  s.mettre(avance(ep)); s.graduer(bornes(ep));
  u.replaceChildren(h('div', { class: 'bande ' + theme(ep) }, h('div', { class: 'large' },
    h('p', { class: 'meta' }, [cours ? 'En cours' : 'À écouter', E.THEMES[ep.theme], ep.origine].filter(Boolean).join(' · ')),
    h('h1', {}, h('a', { href: '#e-' + ep.id, style: 'text-decoration:none' }, ep.titre)),
    h('p', {}, cours && pr ? `Chapitre ${pr.c + 1} : ${ep.chapitres[pr.c]?.titre || ''}` : ep.accroche || ''), s,
    h('div', { class: 'rang' }, h('button', { class: 'plein', type: 'button', disabled: !ecoutable(ep), onclick: () => lancer(ep.id) }, ico('play'), cours ? 'Reprendre' : 'Écouter'), h('span', { class: 'meta' }, etat(ep))))));
}
const bornes = ep => { const t = ep.chapitres.reduce((s, c) => s + (c.mots || 0), 0) || 1; let a = 0; return ep.chapitres.slice(0, -1).map(c => (a += c.mots || 0) / t).filter(x => x > 0 && x < 1); };
const plat = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function liste() {
  const ty = [['tous', 'Tous'], ...Object.entries(E.TYPES).map(([k, v]) => [k, k === 'article' ? 'Articles' : v])];
  if (!$('filtres').children.length) $('filtres').append(...ty.map(([k, v]) => h('button', { type: 'button', id: 'f-' + k, onclick: () => { S.filtre = k; liste(); } }, v)));
  ty.forEach(([k]) => $('f-' + k).setAttribute('aria-pressed', S.filtre === k));
  $('rayon').hidden = !S.pret || !S.eps.size;
  const q = plat(S.q).trim();
  const L = tri().filter(e => (S.filtre === 'tous' || e.type === S.filtre) && (!q || plat([e.titre, e.accroche, e.origine, E.THEMES[e.theme], ...e.chapitres.map(c => c.titre)].join(' ')).includes(q)));
  $('liste').replaceChildren(...(L.length ? L.map(ep => {
    const s = seringue(ep, { fin: true }); s.mettre(avance(ep));
    return h('article', { class: 'etiq ' + theme(ep) }, h('div', { class: 'haut' }, h('span', {}, E.THEMES[ep.theme] || 'Autre'), h('span', {}, E.TYPES[ep.type] || '')),
      h('h3', {}, h('a', { href: '#e-' + ep.id }, ep.titre)), s,
      h('div', { class: 'bas' }, h('span', {}, etat(ep)), h('button', { class: 'oter', type: 'button', disabled: occupe(ep), 'aria-label': 'Supprimer ' + ep.titre, title: 'Supprimer', onclick: () => supprimer(ep) }, ico('poub')), h('button', { class: 'joue', type: 'button', disabled: !ecoutable(ep), 'aria-label': 'Écouter ' + ep.titre, onclick: () => lancer(ep.id) }, ico('play'))));
  }) : [h('p', { class: 'vide' }, 'Aucun épisode ne correspond.')]));
}

/* ---------- fiche d'un épisode ---------- */
function fiche(ep) {
  const s = seringue(ep), al = alertes(ep), ecrit = job?.id === ep.id; s.mettre(avance(ep)); s.graduer(bornes(ep));
  const foc = document.activeElement?.id;
  $('fiche').replaceChildren(
    h('div', { class: 'bande ' + theme(ep) }, h('div', { class: 'large' },
      h('div', { class: 'rang' }, h('button', { class: 'sans', type: 'button', id: 'retour', style: 'margin-left:-12px', onclick: () => { location.hash = ''; } }, ico('ret'), 'Bibliothèque')),
      h('p', { class: 'meta' }, [E.TYPES[ep.type], ep.origine, ep.annee].filter(Boolean).join(' · ')), h('h1', {}, ep.titre), h('p', {}, ep.accroche || ''), s,
      h('div', { class: 'rang' }, h('button', { class: 'plein', type: 'button', id: 'ecouter', disabled: !ecoutable(ep), onclick: () => lancer(ep.id) }, ico('play'), avance(ep) > 0 && avance(ep) < 1 ? 'Reprendre' : 'Écouter'), h('span', { class: 'meta' }, etat(ep)), sonIci(ep) && h('span', {}, 'Voix naturelle'), h('button', { class: 'oter bout', type: 'button', disabled: occupe(ep), 'aria-label': 'Supprimer ' + ep.titre, title: 'Supprimer', onclick: () => supprimer(ep) }, ico('poub'), 'Supprimer')))),
    h('div', { class: 'large corps' },
      ecrit && h('div', { class: 'note', style: 'border-color:var(--ink)' }, h('p', { id: 'job-texte' }, texteJob()), h('button', { type: 'button', onclick: () => job?.ctl.abort() }, 'Interrompre')),
      !ecrit && ep.statut !== 'pret' && h('div', { class: 'note' }, h('p', {}, ep.erreur || "L'écriture de cet épisode n'est pas terminée. Les chapitres déjà écrits sont gardés."), h('button', { class: 'plein', type: 'button', disabled: !sample || !!job, onclick: () => ecrire(ep.id) }, "Reprendre l'écriture")),
      blocVoix(ep),
      al > 0 && h('div', { class: 'note' }, h('p', {}, h('b', {}, `${pl(al, 'chiffre')} à vérifier. `), "Ces valeurs du script ne se retrouvent pas telles quelles dans le PDF. Ouvre « Vérifier » sur le chapitre concerné pour comparer.")),
      h('section', {}, h('h2', { style: 'margin-bottom:14px' }, 'Chapitres'), h('ol', { class: 'chap' }, ep.chapitres.map((c, i) => h('li', {},
        h('button', { class: 'aller', type: 'button', disabled: c.etat !== 'ok', 'aria-current': P.id === ep.id && P.lignes[P.i]?.c === i ? 'true' : null, onclick: () => lancer(ep.id, i) }, ico('play'), h('span', {}, c.titre, h('small', {}, c.etat === 'ok' ? duree(c.mots / MOTS_MIN * 60) : ecrit && job.i === i ? 'En cours d\'écriture' : 'Pas encore écrit', c.de ? (c.a > c.de ? ` · pages ${c.de} à ${c.a}` : ` · page ${c.de}`) : '', c.alertes ? h('span', { class: 'al' }, ` · ${pl(c.alertes, 'chiffre')} à vérifier`) : ''))),
        c.etat === 'ok' && h('button', { class: 'sans', type: 'button', onclick: () => verifier(ep.id, i) }, (c.de && ep.sources !== false && !LOCAL) || c.alertes ? 'Vérifier' : 'Texte'))))),
      ep.retire?.length > 0 && h('details', {}, h('summary', {}, `Écarté de l'écoute (${ep.retire.length})`), h('ul', {}, ep.retire.map(r => h('li', {}, `${r.quoi}${r.pourquoi ? ' : ' + r.pourquoi : ''}`)))),
      h('div', { class: 'rang' }, MAC.actif && ep.audio && h('button', { type: 'button', class: 'plein', onclick: e => versIphone(ep, e.currentTarget) }, "Envoyer vers l'iPhone"), MAC.actif && ep.audio?.mac && h('button', { type: 'button', onclick: () => MAC.finder(ep).catch(e => perdu(ep, e)) }, 'Montrer dans le Finder'), !MAC.actif && !LOCAL && ep.audio?.fichier && downloads && h('button', { type: 'button', onclick: () => telecharger(ep) }, "Télécharger l'audio"), !MAC.actif && !LOCAL && !ep.audio && downloads && ep.statut === 'pret' && h('button', { type: 'button', onclick: () => exporter(ep) }, 'Exporter pour la voix'), h('button', { type: 'button', onclick: () => copier(ep) }, 'Copier le script'), !LOCAL && ep.fichier && ep.sources !== false && h('button', { type: 'button', disabled: !!job, onclick: () => effacerSources(ep) }, 'Effacer le texte du PDF')),
      h('p', { class: 'petit' }, [ep.fichier && `Source : ${ep.fichier}`, ep.pages && pl(ep.pages, 'page')].filter(Boolean).join(', ') + (LOCAL ? ep.octets ? `${ep.fichier ? ". " : ""}Dans ce téléphone : ${poids(ep.octets)}` : '' : ep.fichier ? ep.sources === false ? '. Le texte du PDF a été effacé.' : ". Le PDF n'a pas été enregistré ; seul le texte des pages retenues est gardé pour vérifier et réécrire." : ''))));
  if (foc && $(foc)) $(foc).focus();
}
async function parties(id) { const r = await db.collection(`episodes/${id}/parts`).get(); return new Map(r.docs.map(d => [+d.id, d.data()])); }
async function copier(ep) {
  try { const m = await parties(ep.id); await navigator.clipboard.writeText([ep.titre, ...ep.chapitres.map((c, i) => m.get(i) ? `${c.titre}\n\n${E.ecrit(m.get(i))}` : '')].filter(Boolean).join('\n\n\n')); avis('Script copié.'); } catch { avis("La copie n'a pas abouti. Réessaie."); }
}
const nomFichier = ep => { const n = x => x.titre.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^\.+/, '').trim().slice(0, 100) || 'Podcast'; return n(ep) + ([...S.eps.values()].some(x => x.id !== ep.id && n(x).toLowerCase() === n(ep).toLowerCase()) ? ' ' + ep.id.slice(-4) : ''); };
const sonIci = ep => !!ep.audio && (!!LOCAL || !!ep.audio.fichier || !!ep.audio.mac && MAC.actif);
const lisibleMac = e => e?.m || (String(e?.message).startsWith('EPERM') ? "Bolus n'a pas l'autorisation d'agir sur ce Mac. Accepte la demande de Claude, ou change-la dans le menu Bolus › Permissions." : "L'opération n'a pas abouti sur ce Mac. Réessaie.");
// Le script voyage dans une boîte « uuid » à la fin du fichier audio : le lecteur de téléphone y retrouve chapitres et texte.
function boite(ep, parts, audio) { const n = clone(ep); delete n.id; n.audio = audio; const j = new TextEncoder().encode(JSON.stringify({ id: ep.id, episode: n, parts })), b = new Uint8Array(24 + j.length); new DataView(b.buffer).setUint32(0, b.length); b.set(new TextEncoder().encode('uuidBOLUSPODCASTv001'), 4); b.set(j, 24); return b; }
async function sonComplet(ep) { const r = await fetch(ep.audio.fichier); if (!r.ok) throw 0; const m = await parties(ep.id), { fichier, mac, ...a } = ep.audio; return new Blob([await r.arrayBuffer(), boite(ep, ep.chapitres.map((_, i) => m.get(i)), a)], { type: 'audio/mp4' }); }

/* ---------- voix naturelle, fabriquée dans l'application Mac ---------- */
const texteVoix = () => vox.k < vox.n ? `Création de la voix : ${Math.round(vox.k / vox.n * 100)} %. Garde Bolus ouvert, tu peux continuer à t'en servir.` : 'Compression du fichier…';
function blocVoix(ep) {
  if (LOCAL || ep.statut !== 'pret') return null;
  if (vox?.id === ep.id) return h('div', { class: 'note', style: 'border-color:var(--ink)' }, h('p', { id: 'vox-texte' }, texteVoix()), h('button', { type: 'button', onclick: () => vox?.ctl.abort() }, 'Interrompre'));
  if (ep.audio?.douteux?.length && MAC.actif) return h('div', { class: 'note' }, h('p', {}, `${pl(ep.audio.douteux.length, 'passage')} à réécouter : le débit de la voix y est inhabituel. Compare avec le texte affiché.`), h('button', { type: 'button', disabled: !!vox, onclick: () => creerVoix(ep.id) }, 'Recréer la voix'));
  if (ep.audio?.mac && !ep.audio.fichier && !MAC.actif) return h('div', { class: 'note' }, h('p', {}, "La voix naturelle de cet épisode est dans l'application Bolus de ton Mac."));
  if (ep.audio || !MAC.actif) return null;
  return h('div', { class: 'note', style: 'border-color:var(--ink)' }, h('p', {}, `Donne à cet épisode une voix naturelle. Elle se crée sur ce Mac, en ${Math.max(1, Math.round(total(ep) / 60 / 4))} min environ, et pourra partir sur ton iPhone.`), h('button', { class: 'plein', type: 'button', id: 'creer-voix', disabled: !!vox || !!job, onclick: () => creerVoix(ep.id) }, 'Créer la voix naturelle'));
}
async function creerVoix(id) {
  if (vox || !MAC.actif) return; vox = { id, k: 0, n: 1, ctl: new AbortController() }; dessiner();
  try {
    const ep = S.eps.get(id), m = await parties(id), parts = ep.chapitres.map((_, i) => m.get(i)), lignes = parts.flatMap((p, c) => lignesDe(p, c)); vox.n = lignes.length;
    const audio = await MAC.fabriquer({ nom: nomFichier(ep), lignes, boite: a => boite(ep, parts, a), signal: vox.ctl.signal, avance: k => { vox.k = k; const t = $('vox-texte'); if (t) t.textContent = texteVoix(); } });
    const n = clone(S.eps.get(id)); delete n.id; n.audio = audio; await db.doc('episodes/' + id).set(n); S.eps.set(id, { ...n, id }); if (P.id === id && !P.joue) { arreter(); P.id = null; }
    avis(`« ${ep.titre} » a sa voix naturelle.`);
  } catch (e) { if (e?.code !== 'cancelled') avis(lisibleMac(e), 9000); }
  vox = null; if (!$('lecteur').open) dessiner();
}
// Son effacé dans le Finder : le script est intact, on repropose la création de la voix.
async function perdu(ep, e) {
  avis(lisibleMac(e), 9000); if (!e?.absent) return; const n = clone(S.eps.get(ep.id)); delete n.id; n.audio = null;
  S.eps.set(ep.id, { ...n, id: ep.id }); await db.doc('episodes/' + ep.id).set(n).catch(() => {}); if (S.vue === ep.id) dessiner(); else location.hash = 'e-' + ep.id;
}
async function versIphone(ep, b) {
  b.disabled = true;
  try { await MAC.versIphone(nomFichier(ep), ep, async () => new Uint8Array(await (await sonComplet(ep)).arrayBuffer())); avis("C'est dans iCloud Drive, dossier Bolus. Sur l'iPhone, ouvre Bolus puis « Ajouter un podcast ».", 9000); } catch (e) { perdu(ep, e); }
  b.disabled = false;
}
async function telecharger(ep) {
  try { await downloads.save({ filename: nomFichier(ep) + '.m4a', data: await sonComplet(ep) }); } catch (e) { if (e?.code !== 'cancelled' && e?.code !== 'declined') avis("Le fichier audio n'a pas pu être enregistré."); }
}
const poids = o => o > 1e6 ? (o / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1e3)) + ' Ko';
async function exporter(ep) {
  try { const m = await parties(ep.id), n = clone(ep); delete n.id; await downloads.save({ filename: nomFichier(ep) + '.bolus.json', data: new Blob([JSON.stringify({ id: ep.id, episode: n, parts: ep.chapitres.map((_, i) => m.get(i)) })], { type: 'application/json' }) }); } catch (e) { if (!['cancelled', 'declined'].includes(e?.code)) avis("L'export n'a pas abouti. Réessaie."); }
}
async function effacerSources(ep) {
  if (!await demander('Effacer le texte du PDF ?', "Le podcast reste écoutable. Tu ne pourras plus comparer le script au PDF ni faire réécrire un chapitre sans ajouter de nouveau le document.", 'Effacer')) return;
  try { for (const d of (await db.collection(`episodes/${ep.id}/sources`).get()).docs) await db.doc(`episodes/${ep.id}/sources/${d.id}`).delete(); const n = clone(S.eps.get(ep.id)); delete n.id; n.sources = false; await db.doc('episodes/' + ep.id).set(n); avis('Texte du PDF effacé.'); } catch { avis("L'effacement n'a pas abouti. Réessaie."); }
}
async function supprimer(ep, muet) {
  if (!muet && !await demander('Supprimer ce podcast ?', LOCAL ? `« ${ep.titre} » sera effacé de ce téléphone. Tu pourras l'ajouter de nouveau si tu as gardé son fichier.` : `« ${ep.titre} », son script et ta progression seront effacés définitivement.${MAC.actif ? " Ses fichiers audio, dans Musique et iCloud Drive, iront à la corbeille du Mac." : ''}`, 'Supprimer')) return;
  if (P.id === ep.id) fermerLecture();
  try {
    location.hash = '';
    for (const c of ['parts', 'sources']) for (const d of (await db.collection(`episodes/${ep.id}/${c}`).get()).docs) await db.doc(`episodes/${ep.id}/${c}/${d.id}`).delete();
    if (uid) await db.doc(`data/users/${uid}/${ep.id}`).delete();
    await db.doc('episodes/' + ep.id).delete(); await LOCAL?.oublier(ep.id); if (MAC.actif && !await MAC.corbeille(ep, nomFichier(ep)).then(() => true, () => false)) return avis("Podcast supprimé, mais son fichier audio est resté dans Musique › Bolus ou iCloud Drive › Bolus.", 9000); avis(muet ? 'Podcast terminé et effacé du téléphone.' : 'Podcast supprimé.');
  } catch { avis("La suppression n'a pas abouti. Réessaie."); }
}

/* ---------- vérification et correction d'un chapitre ---------- */
function surligner(t, ns) {
  const out = []; let k = 0;
  for (const m of t.matchAll(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g)) if (ns.includes(E.nombres(m[0])[0])) { out.push(t.slice(k, m.index), h('mark', {}, m[0])); k = m.index + m[0].length; }
  return [...out, t.slice(k)];
}
async function verifier(id, i) {
  const ep = S.eps.get(id), d = $('texte'), C = $('texte-corps');
  C.replaceChildren(h('p', {}, 'Ouverture…')); d.showModal();
  let part, src;
  try { part = (await db.doc(`episodes/${id}/parts/${nn(i)}`).get()).data(); src = (await db.doc(`episodes/${id}/sources/${nn(i)}`).get()).data()?.texte; } catch { C.replaceChildren(h('p', {}, "Le texte n'a pas pu être chargé."), h('button', { type: 'button', onclick: () => d.close() }, 'Fermer')); return; }
  const voir = () => {
    const al = new Map((part.alertes || []).map(a => [a.p, a.n]));
    C.replaceChildren(h('div', { class: 'tetiere' }, h('h2', {}, ep.chapitres[i].titre), h('button', { class: 'sans', type: 'button', 'aria-label': 'Fermer', onclick: () => d.close() }, ico('x'))),
      al.size > 0 && h('p', {}, 'Les nombres surlignés ne figurent pas tels quels dans le PDF. Compare avec le texte source, puis corrige ou valide.'),
      h('div', { class: src ? 'deux' : '' }, h('div', {}, h('h3', {}, 'Script lu'), h('div', { class: 'lire', tabindex: '0' }, part.paras.map((t, p) => h('p', {}, part.voix && h('b', {}, part.voix[p] === 'B' ? 'B. ' : 'A. '), surligner(t, al.get(p) || []))))), src && h('div', {}, h('h3', {}, 'Texte du PDF'), h('div', { class: 'lire src', tabindex: '0' }, src))),
      h('div', { class: 'pied' }, al.size > 0 && h('button', { type: 'button', onclick: async () => { await poser(part, true); } }, 'Tout est exact'), ep.chapitres[i].de && src && sample && h('button', { type: 'button', disabled: !!job, onclick: reecrire }, 'Faire réécrire'), h('button', { class: 'plein', type: 'button', onclick: corriger }, 'Corriger le texte')));
  };
  const poser = async ({ paras, voix }, valide) => {
    const n = clone(S.eps.get(id)); delete n.id; const change = paras.join() !== part.paras.join();
    part = { paras, alertes: valide || !src ? [] : E.controler(paras, src + ' ' + (ep.annee || '')), ...(voix ? { voix } : {}) };
    n.chapitres[i] = { ...n.chapitres[i], mots: E.mots(paras.join(' ')), alertes: part.alertes.reduce((s, a) => s + a.n.length, 0) };
    if (change) n.audio = null; // l'enregistrement ne correspond plus au texte
    try { await db.doc(`episodes/${id}/parts/${nn(i)}`).set(part); await db.doc('episodes/' + id).set(n); if (P.id === id && change) fermerLecture(); voir(); avis(change ? 'Correction enregistrée.' : 'Chapitre validé.'); } catch { avis("L'enregistrement n'a pas abouti. Réessaie."); }
  };
  const corriger = () => {
    const z = h('textarea', { id: 'correction', 'aria-label': 'Texte du chapitre' }); z.value = E.ecrit(part);
    C.replaceChildren(h('h2', {}, ep.chapitres[i].titre), h('p', { class: 'petit' }, (part.voix ? 'Chaque réplique commence par « A : » ou « B : », avec une ligne vide entre deux.' : 'Une ligne vide sépare les paragraphes.') + (S.eps.get(id).audio ? " Le fichier audio de l'épisode ne correspondra plus au texte et sera retiré." : '')), z, h('div', { class: 'pied' }, h('button', { type: 'button', onclick: voir }, 'Annuler'), h('button', { class: 'plein', type: 'button', onclick: () => { const p = E.repliques(z.value, !!part.voix); if (p.paras.length) poser(p); else avis('Le texte est vide.'); } }, 'Enregistrer')));
    z.focus();
  };
  const reecrire = async () => { if (await demander('Faire réécrire ce chapitre ?', 'Claude repart du PDF. Le texte actuel et tes corrections sur ce chapitre seront remplacés.', 'Réécrire')) { d.close(); if (P.id === id) fermerLecture(); ecrire(id, i); } };
  voir();
}

/* ---------- lecture du PDF ---------- */
let pdfP;
const pdfjs = () => pdfP ||= new Promise((ok, ko) => {
  const b = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  document.head.append(h('script', { src: b + 'pdf.min.js', onload: () => { pdfjsLib.GlobalWorkerOptions.workerSrc = b + 'pdf.worker.min.js'; ok(pdfjsLib); }, onerror: () => { pdfP = null; ko({ m: "L'outil de lecture des PDF n'a pas pu être chargé. Vérifie ta connexion." }); } }));
});
async function lirePDF(f, dire, signal) {
  const lib = await pdfjs(); let doc;
  try { doc = await lib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise; } catch (e) { throw { m: e?.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe. Enregistre une copie sans protection, puis réessaie.' : "Ce fichier n'a pas pu être lu. Est-ce bien un PDF ?" }; }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (signal.aborted) throw { code: 'cancelled' };
    const p = await doc.getPage(n), c = await p.getTextContent();
    pages.push(c.items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('').replace(/[ \t]+/g, ' ')); p.cleanup();
    dire(`Lecture de la page ${n} sur ${doc.numPages}`, n / doc.numPages);
  }
  const vides = pages.flatMap((t, i) => t.replace(/\s/g, '').length < 40 ? [i + 1] : []);
  if (vides.length > pages.length / 2) { // document numérisé : les pages sont des images, Claude les transcrit
    const lim = (await sample.limits().catch(() => null))?.images;
    if (!lim) throw { m: "Ce PDF est numérisé : ses pages sont des images, sans texte à lire. Il faut d'abord le passer dans un outil de reconnaissance de texte." };
    if (vides.length > 60) throw { m: `Ce PDF numérisé compte ${vides.length} pages. Au-delà de 60, découpe-le en plusieurs fichiers.` };
    const lot = Math.min(4, lim.maxCount);
    for (let k = 0; k < vides.length; k += lot) {
      const g = vides.slice(k, k + lot), im = [];
      dire(`Document numérisé : transcription des pages ${g[0]} à ${g.at(-1)} sur ${doc.numPages}`, k / vides.length);
      for (const n of g) {
        const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), w = p.getViewport({ scale: Math.min(3, 1500 / Math.max(v.width, v.height)) }), cv = h('canvas', { width: Math.round(w.width), height: Math.round(w.height) });
        await p.render({ canvasContext: cv.getContext('2d'), viewport: w }).promise; im.push(await new Promise(r => cv.toBlob(r, 'image/jpeg', .88))); cv.width = cv.height = 0;
      }
      const { text } = await sample(E.consigneOCR(g[0], g.at(-1)), { images: im, signal });
      const m = text.split(/\[\[PAGE\s*(\d+)\]\]/); for (let j = 1; j < m.length; j += 2) if (g.includes(+m[j])) pages[m[j] - 1] = m[j + 1].trim();
      if (m.length < 3 && g.length === 1) pages[g[0] - 1] = text.trim();
    }
  }
  doc.destroy();
  if (E.mots(pages.join(' ')) < 80) throw { m: "Ce PDF ne contient presque pas de texte. Il n'y a pas de quoi en faire un épisode." };
  return E.nettoyer(pages);
}
const ERR = {
  not_granted: "Claude n'est pas autorisé dans cette application. Accepte la demande, ou réactive-la dans les autorisations de la page.",
  rate_limited: "Ta limite d'utilisation de Claude est atteinte pour l'instant. Ce qui est écrit est gardé : reprends plus tard.",
  session_expired: 'Ta session a expiré. Reconnecte-toi à Claude, puis reprends.', sampling_disabled: "Claude n'est pas disponible sur ce compte.",
  refused: "Claude n'a pas voulu traiter ce passage.", prompt_too_large: 'Ce document est trop long. Découpe-le en plusieurs fichiers.', invalid_json: "Le plan n'a pas pu être lu. Réessaie."
};
const lisible = e => e?.m || ERR[e?.code] || "La connexion à Claude s'est interrompue. Réessaie.";

/* ---------- ajout d'un document ---------- */
const A = { type: 'auto', densite: 'normal', format: 'duo', ctl: null };
const choix = (nom, leg, opts, cle) => h('fieldset', {}, h('legend', {}, leg), h('div', { class: 'puces' }, opts.map(([k, v]) => h('button', { type: 'button', id: nom + '-' + k, 'aria-pressed': A[cle] === k ? 'true' : 'false', onclick: e => { A[cle] = k; e.target.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.target)); } }, v))));
const tetAjout = t => h('div', { class: 'tetiere' }, h('h2', { id: 'ajout-titre' }, t), h('button', { class: 'sans', type: 'button', 'aria-label': 'Fermer', onclick: () => $('ajout').close() }, ico('x')));
function ajouter(msg) {
  if (LOCAL) return $('fichier').click();
  const d = $('ajout');
  if (!db || !sample) return avis("L'ajout de PDF demande d'ouvrir cette page dans Claude, avec ton compte.");
  if (job) return avis("Un épisode est en cours d'écriture. Ajoute le suivant quand il sera terminé.");
  const z = h('button', { class: 'depot', type: 'button', id: 'depot', onclick: () => $('fichier').click() }, 'Choisir un PDF', h('span', {}, 'ou le déposer ici'));
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('sur'); }); z.addEventListener('dragleave', () => z.classList.remove('sur'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('sur'); recevoir(e.dataTransfer.files[0]); });
  $('ajout-corps').replaceChildren(...[tetAjout('Nouvel épisode'), msg && h('p', { role: 'alert', style: 'color:var(--alerte);font-weight:600' }, msg), choix('ty', 'Type de document', [['auto', 'Automatique'], ['cours', 'Cours'], ['reco', 'Recommandations'], ['article', 'Article']], 'type'), choix('de', 'Densité', [['court', "L'essentiel"], ['normal', 'Équilibré'], ['long', 'Détaillé']], 'densite'), choix('fo', 'Format', [['duo', 'Dialogue à deux voix'], ['solo', 'Voix seule']], 'format'), z, h('p', { class: 'petit' }, "Le PDF n'est pas enregistré : seul le texte des pages retenues est gardé, et tu pourras l'effacer. L'écriture utilise ton quota Claude. N'ajoute pas de document contenant des données de patients.")].filter(Boolean));
  if (!d.open) d.showModal();
}
async function recevoir(f) {
  if (!f) return; if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return ajouter("Ce fichier n'est pas un PDF.");
  A.ctl = new AbortController(); const sig = A.ctl.signal;
  const t = h('p', { role: 'status' }, 'Ouverture du PDF'), b = h('i'), j = h('div', { class: 'jauge' }, b);
  $('ajout-corps').replaceChildren(tetAjout('Lecture du document'), h('p', { class: 'petit' }, f.name), t, j, h('div', { class: 'pied' }, h('button', { type: 'button', onclick: () => $('ajout').close() }, 'Annuler')));
  const dire = (x, p) => { t.textContent = x; b.style.width = Math.round(p * 100) + '%'; };
  try {
    const pages = await lirePDF(f, dire, sig);
    dire("Claude lit le document et prépare le plan. Compte une à deux minutes.", 1);
    const plan = await sample.json(E.consignePlan(pages, A.type, f.name), { signal: sig, onText: ({ text }) => { const n = (text.match(/"de"\s*:/g) || []).length; if (n) t.textContent = `Plan en cours : ${pl(n, 'chapitre')}`; } });
    if (!sig.aborted) valider(f, pages, plan);
  } catch (e) { if (sig.aborted || e?.code === 'cancelled') return; ajouter(lisible(e)); }
}
function valider(f, pages, plan) {
  const N = pages.length, borne = (x, d) => Math.min(N, Math.max(1, parseInt(x) || d));
  const type = A.type !== 'auto' ? A.type : E.TYPES[plan.type] ? plan.type : 'cours';
  const ch = (Array.isArray(plan.chapitres) ? plan.chapitres : []).slice(0, 20).map((c, i) => { const de = borne(c.de, 1); return { titre: String(c.titre || 'Chapitre ' + (i + 1)), contenu: String(c.contenu || ''), de, a: Math.max(de, borne(c.a, N)) }; });
  if (!ch.length) return ajouter("Claude n'a pas trouvé de contenu à mettre en audio dans ce document.");
  const src = c => pages.slice(c.de - 1, c.a).join('\n\n'), garde = ch.map(() => true); let fin = ch.length > 1;
  const titre = h('input', { type: 'text', id: 'titre-ep' }); titre.value = String(plan.titre || f.name.replace(/\.pdf$/i, ''));
  const tot = h('p', { style: 'font-weight:600' }), go = h('button', { class: 'plein', type: 'button', onclick: () => creer() }, "Écrire l'épisode");
  const est = c => E.cible(src(c), type, A.densite), maj = () => { const m = ch.reduce((s, c, i) => s + (garde[i] ? est(c) : 0), fin ? 220 : 0); tot.textContent = `Environ ${duree(m / MOTS_MIN * 60)} d'écoute`; go.disabled = !garde.some(Boolean); };
  const retire = (Array.isArray(plan.retire) ? plan.retire : []).map(r => ({ quoi: String(r.quoi || ''), pourquoi: String(r.pourquoi || '') })).filter(r => r.quoi);
  $('ajout-corps').replaceChildren(...[tetAjout('Plan proposé'), h('label', { class: 'champ' }, 'Titre', titre), h('p', {}, 'Décoche ce que tu ne veux pas écouter.'),
    h('ul', { class: 'plan' }, ch.map((c, i) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', id: 'ch-' + i, checked: true, onchange: e => { garde[i] = e.target.checked; maj(); } }), h('span', {}, h('b', {}, c.titre), h('small', {}, c.contenu)), h('small', {}, duree(est(c) / MOTS_MIN * 60))))),
      h('li', {}, h('label', {}, h('input', { type: 'checkbox', id: 'ch-fin', checked: fin, onchange: e => { fin = e.target.checked; maj(); } }), h('span', {}, h('b', {}, 'À retenir'), h('small', {}, "Les messages clés de l'épisode")), h('small', {}, '1 min')))),
    retire.length && h('details', { open: true }, h('summary', {}, `Écarté (${retire.length})`), h('ul', {}, retire.map(r => h('li', {}, `${r.quoi}${r.pourquoi ? ' : ' + r.pourquoi : ''}`)))), tot,
    h('div', { class: 'pied' }, h('button', { type: 'button', onclick: () => ajouter() }, 'Autre PDF'), go)].filter(Boolean)); maj();
  const creer = async () => {
    go.disabled = true; const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), L = ch.filter((_, i) => garde[i]);
    ch.forEach((c, i) => garde[i] || retire.push({ quoi: c.titre, pourquoi: 'décoché dans le plan' }));
    const ep = { titre: titre.value.trim() || f.name, accroche: String(plan.accroche || ''), type, theme: E.THEMES[plan.theme] ? plan.theme : 'autre', origine: String(plan.origine || ''), annee: String(plan.annee || ''), fichier: f.name, pages: N, densite: A.densite, format: A.format, sources: true, cree: new Date().toISOString(), statut: 'ecriture', retire, audio: null,
      chapitres: [...L.map(c => ({ ...c, mots: 0, etat: 'attente', alertes: 0 })), ...(fin ? [{ titre: 'À retenir', contenu: 'Synthèse', fin: true, mots: 0, etat: 'attente', alertes: 0 }] : [])] };
    try {
      for (const [i, c] of L.entries()) await db.doc(`episodes/${id}/sources/${nn(i)}`).set({ texte: E.marquer(pages, c.de, c.a).slice(0, 160000) });
      await db.doc('episodes/' + id).set(ep); S.eps.set(id, { ...ep, id }); $('ajout').close(); location.hash = 'e-' + id; ecrire(id);
    } catch { go.disabled = false; avis("L'enregistrement n'a pas abouti. Réessaie."); }
  };
}

/* ---------- écriture du script par Claude ---------- */
const texteJob = () => job ? `Claude écrit le chapitre ${job.i + 1} : ${job.titre}${job.m ? ` (${job.m} mots)` : ''}. Garde la page ouverte ; tu peux déjà écouter les chapitres terminés.` : '';
async function ecrire(id, seul) {
  if (job || !sample) return;
  const ep = clone(S.eps.get(id)); delete ep.id;
  const faire = ep.chapitres.map((c, i) => i).filter(i => seul != null ? i === seul : ep.chapitres[i].etat !== 'ok');
  job = { id, ctl: new AbortController(), i: faire[0] ?? 0, fait: 0, n: faire.length, titre: '', m: 0 };
  const sauver = () => db.doc('episodes/' + id).set(clone(ep));
  try {
    ep.erreur = ''; ep.statut = 'ecriture'; if (seul != null) ep.audio = null; 
    const textes = await parties(id);
    for (const i of faire) {
      const c = ep.chapitres[i]; Object.assign(job, { i, titre: c.titre, m: 0 }); await sauver(); if (S.vue === id) dessiner();
      let q, ref;
      if (c.fin) { ref = ep.chapitres.map((x, k) => !x.fin && textes.get(k) ? x.titre + '\n' + textes.get(k).paras.join('\n') : '').join('\n\n'); q = E.consigneRetenir({ ep, textes: ref }); }
      else { ref = (await db.doc(`episodes/${id}/sources/${nn(i)}`).get()).data()?.texte; if (!ref) throw { m: 'Le texte source de ce chapitre est introuvable. Ajoute de nouveau le PDF.' }; q = E.consigneChapitre({ ep, i, source: ref, fin: textes.get(i - 1)?.paras.at(-1)?.slice(-300) }); }
      const r = await sample(q, { cache: false, signal: job.ctl.signal, onText: ({ text }) => { job.m = E.mots(text); const t = $('job-texte'); if (t) t.textContent = texteJob(); } });
      const { paras, voix } = E.repliques(r.text, ep.format === 'duo'); if (r.truncated && paras.length > 1) { paras.pop(); voix?.pop(); }
      const al = E.controler(paras, ref + ' ' + ep.annee), part = { paras, alertes: al, ...(voix ? { voix } : {}) };
      textes.set(i, part); await db.doc(`episodes/${id}/parts/${nn(i)}`).set(part);
      Object.assign(c, { etat: 'ok', mots: E.mots(paras.join(' ')), alertes: al.reduce((s, a) => s + a.n.length, 0) }); job.fait++;
      if (P.id === id) ajouterLignes(ep, i, part);
    }
    ep.statut = ep.chapitres.every(c => c.etat === 'ok') ? 'pret' : 'incomplet'; await sauver(); job = null; if (MAC.actif && ep.statut === 'pret' && !alertes(ep) && await MAC.autorise()) { S.eps.set(id, { ...clone(ep), id }); creerVoix(id); } else avis(`« ${ep.titre} » est prêt à écouter.`);
  } catch (e) {
    const coupe = e?.code === 'cancelled'; ep.statut = ep.chapitres.every(c => c.etat === 'ok') ? 'pret' : 'incomplet'; ep.erreur = coupe ? '' : lisible(e); job = null;
    if (S.eps.has(id)) await sauver().catch(() => {}); if (!coupe) avis(lisible(e), 9000);
  }
  dessiner();
}

/* ---------- lecteur ---------- */
const P = { id: null, ep: null, lignes: [], deb: [], total: 0, i: 0, dans: 0, joue: false, m: null, ui: null, dodo: 0, dodoChap: null };
const son = $('son');
const temps = () => P.lignes.length ? P.deb[P.i] + Math.min(P.dans, P.lignes[P.i].d) : 0;
function calculer() {
  const mq = P.ep.audio?.marques; let a = 0;
  P.fichierOk = !!mq && mq.length === P.lignes.length && sonIci(P.ep) && !!P.url;
  P.deb = P.lignes.map((l, k) => { if (P.fichierOk) { l.d = (mq[k + 1] ?? P.ep.audio.duree) - mq[k]; return mq[k]; } l.d = Math.max(1.5, E.mots(parler(l.t)) / MOTS_MIN * 60 + .6); const d = a; a += l.d; return d; });
  P.total = P.fichierOk ? P.ep.audio.duree : a;
}
function ajouterLignes(ep, c, part) { P.ep = { ...ep, id: P.id }; P.lignes = P.lignes.filter(l => l.c !== c).concat(lignesDe(part, c)).sort((x, y) => x.c - y.c || x.p - y.p); calculer(); if (P.ui) lecteur(); }

const lignesDe = (part, c) => (part?.paras || []).map((t, p) => ({ c, p, t, v: part.voix?.[p] || 'A' }));
const MUET = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
let ouvert = false; // iOS n'autorise le son que si la lecture part directement du doigt
function ouvrirSon() { if (ouvert) return; ouvert = true; son.src = MUET; son.play().catch(() => {}); }
async function lancer(id, chap) {
  ouvrirSon();
  if (P.id !== id) {
    const ep = S.eps.get(id); let m; arreter();
    try { m = await parties(id); } catch { return avis("L'épisode n'a pas pu être chargé. Vérifie ta connexion."); }
    P.id = id; P.ep = ep; P.lignes = ep.chapitres.flatMap((c, k) => lignesDe(m.get(k), k)); P.dans = 0; P.i = 0; P.dodo = 0; P.dodoChap = null; P.autre = false;
    if (!P.lignes.length) { P.id = null; return avis("Cet épisode n'a pas encore de chapitre écrit."); }
    try { P.url = !sonIci(ep) ? '' : LOCAL ? await LOCAL.url(id) : ep.audio.mac && MAC.actif ? await MAC.url(ep) : new URL(ep.audio.fichier, document.baseURI).href; } catch (e) { P.url = ''; if (e?.absent) { P.id = null; return perdu(ep, e); } avis(lisibleMac(e), 9000); }
    calculer(); const pr = S.prog.get(id);
    if (pr && !pr.fini) { const k = P.lignes.findIndex(l => l.c === pr.c && l.p === pr.p); if (k > 0) P.i = k; }
  }
  if (chap != null) { const k = P.lignes.findIndex(l => l.c === chap); if (k >= 0) { P.i = k; P.dans = 0; } }
  jouer(P.i, chap != null ? 0 : P.dans); lecteur(); if (!$('lecteur').open) $('lecteur').showModal(); mini();
}
const source = () => {
  // Un épisode qui a son fichier audio le lit, sauf choix contraire fait pendant cette écoute.
  if (P.fichierOk && !P.autre) return F; if (regl.source === 'claude' && tts) return C; if (regl.source === 'appareil') return D;
  return P.fichierOk ? F : tts ? C : D;
};
function jouer(i, dans = 0) { const m = source(); if (P.m && P.m !== m) P.m.stop(); P.m = m; P.i = Math.max(0, Math.min(P.lignes.length - 1, i)); P.dans = dans; P.joue = true; m.jouer(P.i, dans); medias(); maj(true); }
function basculer() { if (!P.id) return; if (P.joue) { P.joue = false; P.m?.pause(); noter(true); } else if (P.m) { P.joue = true; P.m.reprendre(); } else jouer(P.i, P.dans); maj(); }
function arreter() { if (P.id) noter(true); P.m?.stop(); P.m = null; P.joue = false; }
function fermerLecture() { arreter(); P.id = null; P.lignes = []; $('lecteur').close(); mini(); }
function saut(s) { // 15 s dans un fichier ; un paragraphe avec une voix de synthèse
  if (source() === F) return aller(temps() + s * 15);
  jouerOuPlacer(P.i + s);
}
function aller(t) { t = Math.max(0, Math.min(P.total - .5, t)); let k = P.deb.findLastIndex(d => d <= t); if (k < 0) k = 0; jouerOuPlacer(k, source() === F ? t - P.deb[k] : 0); }
function jouerOuPlacer(i, dans = 0) { i = Math.max(0, Math.min(P.lignes.length - 1, i)); if (P.joue) jouer(i, dans); else { P.m?.stop(); P.m = null; P.i = i; P.dans = dans; maj(true); noter(true); } }
function chapitre(s) { const c = P.lignes[P.i].c, d = P.lignes.findIndex(l => l.c === c); const k = s < 0 ? (P.i > d + 1 || temps() - P.deb[d] > 4 ? d : P.lignes.findIndex(l => l.c === P.lignes[Math.max(0, d - 1)].c)) : P.lignes.findIndex(l => l.c > c); if (k >= 0) jouerOuPlacer(k); }
function surLigne(i) {
  if (P.dodoChap != null && P.lignes[i].c !== P.dodoChap) { P.dodoChap = null; P.i = i; P.dans = 0; P.m.stop(); P.m = null; P.joue = false; avis('Fin du chapitre : lecture arrêtée.'); maj(true); return noter(true); }
  P.i = i; P.dans = 0; maj(true); noter();
}
function surFin() { const fini = P.ep; P.joue = false; P.m = null; P.i = 0; P.dans = 0; noter(true, true); maj(true); avis('Épisode terminé.'); if (LOCAL && regl.menage) supprimer(fini, true); }
function surArret(msg) { P.joue = false; maj(); noter(true); if (msg) avis(msg, 9000); }

// 1. Fichier audio : le seul mode qui continue écran verrouillé
const F = {
  jouer(i, dans) { const u = P.url; if (son.src !== u) son.src = u; const t = P.deb[i] + dans; const pos = () => { son.currentTime = t; }; if (son.readyState) pos(); else son.addEventListener('loadedmetadata', pos, { once: true }); son.defaultPlaybackRate = son.playbackRate = regl.vit; son.play().catch(e => { if (e.name !== 'AbortError') surArret(e.name === 'NotAllowedError' ? 'Appuie sur lecture pour démarrer.' : "Le fichier audio n'a pas pu être lu. Choisis une autre voix dans le lecteur."); }); },
  pause() { son.pause(); }, reprendre() { son.play().catch(() => surArret("Le fichier audio n'a pas pu être lu.")); }, stop() { son.pause(); }, vitesse(v) { son.playbackRate = v; }
};
son.addEventListener('timeupdate', () => { if (P.m !== F || son.seeking) return; const t = son.currentTime; let k = P.deb.findLastIndex(d => d <= t + .05); if (k < 0) k = 0; if (k !== P.i) surLigne(k); if (P.m === F) { P.dans = t - P.deb[P.i]; maj(); } });
son.addEventListener('ended', () => P.m === F && son.src === P.url && surFin());
son.addEventListener('pause', () => { if (P.m === F && P.joue && !son.ended) { P.joue = false; maj(); noter(true); } });
son.addEventListener('play', () => { if (P.m === F && !P.joue) { P.joue = true; maj(); } });

// 2. Voix Claude (navigateurs où la plateforme la propose)
const C = {
  tour: 0, pousse: 0, etat: 'idle',
  lot(a) { return P.lignes.slice(a, a + 8).map((l, k) => ({ text: parler(l.t).slice(0, 2000), language: 'fr-FR', voice: l.v === 'B' ? 'rounded' : 'buttery', id: `${this.tour}-${a + k}`, gapBeforeMs: l.p === 0 ? 1200 : 350 })); },
  jouer(i) { this.tour++; this.pousse = i + 8; const t = this.tour; tts.setRate?.(regl.vit)?.catch?.(() => {}); tts.speak(this.lot(i)).catch(e => this.rate(e, t)); },
  rate(e, t) { if (t !== this.tour || P.m !== this || (e.code === 'stopped' && ['replaced', 'stopped'].includes(e.reason))) return; surArret({ stopped: '', no_gesture: 'Appuie sur lecture pour démarrer.', rate_limited: "La voix Claude a atteint sa limite pour l'instant. Tu peux continuer avec la voix de l'appareil, dans le menu Voix.", not_granted: "La lecture à voix haute est désactivée pour cette page. Réactive-la dans ses autorisations.", busy: 'Le micro est utilisé. Réessaie dans un instant.' }[e.code] ?? "La voix Claude s'est interrompue. Appuie sur lecture pour reprendre."); this.etat = 'idle'; },
  brancher() {
    tts.onState(({ state }) => { this.etat = state; });
    tts.onLine(({ id }) => { const [t, k] = String(id).split('-').map(Number); if (t !== this.tour || P.m !== this) return; surLigne(k); if (P.m === this && this.pousse < P.lignes.length && this.pousse - k <= 4) { const a = this.pousse; this.pousse += 8; tts.add(this.lot(a)).then(() => this.bout(t, a + 8), e => this.rate(e, t)); } else if (k === P.lignes.length - 1) this.dernier = t; });
    tts.onPosition(({ ms, id }) => { if (P.m === this && String(id).startsWith(this.tour + '-')) { P.dans = ms / 1000; maj(); } });
    tts.onState(({ state, reason }) => { if (state === 'idle' && reason === 'completed' && P.m === this && this.dernier === this.tour) { this.dernier = 0; surFin(); } });
  },
  bout() {}, pause() { tts.pause().catch(() => {}); }, reprendre() { if (this.etat === 'paused') tts.resume().catch(() => this.jouer(P.i)); else this.jouer(P.i); }, stop() { this.tour++; tts.stop().catch(() => {}); }, vitesse(v) { tts.setRate?.(v)?.catch?.(() => {}); }
};

// 3. Voix de l'appareil
const synth = window.speechSynthesis;
const voixFr = () => { const n = v => (/premium|enhanced|améliorée|natural|neural/i.test(v.name) ? 0 : /google|audrey|aurélie|marie|thomas|denise|siri/i.test(v.name) ? 1 : 2) + (/fr.FR/i.test(v.lang) ? 0 : .5); return (synth?.getVoices() || []).filter(v => /^fr/i.test(v.lang) && !/^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|jacques)\b/i.test(v.name)).sort((a, b) => n(a) - n(b)); };
const D = {
  tour: 0, s: 0,
  phrases: t => parler(t).match(/[^.!?;]+[.!?;]*(?:\s|$)/g)?.map(x => x.trim()).filter(Boolean) || [parler(t)],
  jouer(i, d, s = 0) {
    if (!synth) return surArret("Ce navigateur n'a pas de voix de synthèse.");
    synth.cancel(); const t = ++this.tour, vf = voixFr(), v1 = vf.find(x => x.name === regl.voix) || vf[0], v2 = vf.find(x => x !== v1 && x.lang === v1?.lang) || vf.find(x => x !== v1) || v1; let k = i, ph = this.phrases(P.lignes[k].t), av = ph.slice(0, s).reduce((a, x) => a + E.mots(x), 0), muet = 0;
    const dire = () => {
      if (t !== this.tour) return;
      if (s >= ph.length) { if (k + 1 >= P.lignes.length) return surFin(); k++; s = 0; av = 0; ph = this.phrases(P.lignes[k].t); surLigne(k); if (t !== this.tour) return; }
      this.s = s; const u = this.u = new SpeechSynthesisUtterance(ph[s]); const v = P.lignes[k].v === 'B' ? v2 : v1; u.lang = 'fr-FR'; if (v) u.voice = v; else if (P.lignes[k].v === 'B') u.pitch = .85; u.rate = regl.vit;
      const deb = Date.now(); u.onend = () => { if (t !== this.tour) return; if (Date.now() - deb < 80 && ph[s].length > 12) { if (++muet > 1) { this.tour++; return surArret('Cette voix ne répond pas dans ce navigateur. Choisis-en une autre dans le menu Voix.'); } } else muet = 0; av += E.mots(ph[s]); s++; P.dans = av / MOTS_MIN * 60; maj(); dire(); };
      u.onerror = e => { if (t === this.tour && !['interrupted', 'canceled'].includes(e.error)) surArret("La voix de l'appareil s'est interrompue. Appuie sur lecture pour reprendre."); };
      synth.speak(u);
    }; dire();
  },
  pause() { this.tour++; synth?.cancel(); }, reprendre() { this.jouer(P.i, 0, this.s); }, stop() { this.tour++; this.s = 0; synth?.cancel(); }, vitesse() { if (P.joue) this.jouer(P.i, 0, this.s); }
};
synth?.addEventListener?.('voiceschanged', () => P.ui && !$('lecteur').contains(document.activeElement) && lecteur());

function medias() {
  if (!navigator.mediaSession || P.m !== F) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.ep.chapitres[P.lignes[P.i].c].titre, artist: P.ep.origine || 'Bolus', album: P.ep.titre });
    for (const [k, f] of Object.entries({ play: () => P.joue || basculer(), pause: () => P.joue && basculer(), seekbackward: () => saut(-1), seekforward: () => saut(1), previoustrack: () => chapitre(-1), nexttrack: () => chapitre(1) })) navigator.mediaSession.setActionHandler(k, f);
    if (son.duration) navigator.mediaSession.setPositionState({ duration: son.duration, playbackRate: son.playbackRate, position: Math.min(son.currentTime, son.duration) });
  } catch {}
}

function lecteur() {
  const ep = P.ep, s = seringue(ep, { glisser: f => aller(f * P.total) }), ui = P.ui = { s };
  $('lecteur').className = theme(ep);
  s.graduer(ep.chapitres.map((_, c) => P.lignes.findIndex(l => l.c === c)).filter(k => k > 0).map(k => P.deb[k] / P.total));
  const fich = source() === F, vo = voixFr();
  const sel = (id, lab, opts, val, f) => { const e = h('select', { id, onchange: x => f(x.target.value) }, opts.map(([v, t]) => h('option', { value: String(v), selected: String(v) === String(val) }, t))); return h('label', {}, lab, e); };
  const voix = [P.fichierOk && ['fichier', 'Fichier'], tts && ['claude', 'Voix Claude'], ...(vo.length ? vo.map(v => ['a:' + v.name, v.name.replace(/\s*\(.*\)$/, '')]) : synth ? [['a:', "Voix de l'appareil"]] : [])].filter(Boolean);
  const act = source() === F ? 'fichier' : source() === C ? 'claude' : 'a:' + (vo.find(v => v.name === regl.voix)?.name || vo[0]?.name || '');
  const cmd = h('div', { class: 'cmd' },
    h('div', { class: 'tetiere' }, h('button', { class: 'sans', type: 'button', id: 'reduire', onclick: () => $('lecteur').close() }, ico('bas'), 'Réduire'), h('span', { style: 'font-weight:600' }, E.THEMES[ep.theme] || '')),
    h('div', { style: 'display:grid;gap:12px' }, h('h2', {}, ep.titre), ui.chap = h('p', { style: 'font-weight:600;font-size:18px' })),
    h('div', { style: 'display:grid;gap:6px' }, s, h('div', { class: 'temps' }, ui.t = h('span'), ui.r = h('span'))),
    h('div', { class: 'touches' }, h('button', { type: 'button', 'aria-label': 'Chapitre précédent', onclick: () => chapitre(-1) }, ico('re')), h('button', { type: 'button', 'aria-label': fich ? 'Reculer de 15 secondes' : 'Paragraphe précédent', onclick: () => saut(-1) }, ico('m15'), fich && h('small', {}, '15')), ui.b = h('button', { class: 'gros', type: 'button', id: 'lecture', onclick: basculer }), h('button', { type: 'button', 'aria-label': fich ? 'Avancer de 15 secondes' : 'Paragraphe suivant', onclick: () => saut(1) }, ico('p15'), fich && h('small', {}, '15')), h('button', { type: 'button', 'aria-label': 'Chapitre suivant', onclick: () => chapitre(1) }, ico('av'))),
    h('div', { class: 'regl' }, sel('r-vit', 'Vitesse', [.8, .9, 1, 1.1, 1.25, 1.5].map(v => [v, String(v).replace('.', ',') + ' ×']), regl.vit, v => { regl.vit = +v; garderRegl(); P.m?.vitesse(regl.vit); }),
      sel('r-voix', 'Voix', voix, act, v => { P.autre = v !== 'fichier'; if (v.startsWith('a:')) { regl.source = 'appareil'; regl.voix = v.slice(2); } else regl.source = v === 'fichier' ? 'auto' : v; garderRegl(); if (P.joue) jouer(P.i, 0); else { P.m?.stop(); P.m = null; } lecteur(); $('r-voix').focus(); }),
      sel('r-dodo', 'Arrêt', [['0', 'Jamais'], ['chap', 'Fin du chapitre'], ['10', '10 min'], ['20', '20 min'], ['30', '30 min'], ['45', '45 min']], P.dodoChap != null ? 'chap' : P.dodoMin || '0', v => { P.dodoChap = v === 'chap' ? P.lignes[P.i].c : null; P.dodoMin = v === 'chap' ? 0 : +v; P.dodo = P.dodoMin ? Date.now() + P.dodoMin * 6e4 : 0; })));
  ui.p = []; const suivi = h('div', { class: 'suivi', tabindex: '-1' }); let c = -1;
  P.lignes.forEach((l, k) => { if (l.c !== c) { c = l.c; suivi.append(h('h3', {}, ep.chapitres[c].titre)); } suivi.append(ui.p[k] = h('p', { class: ep.format === 'duo' ? 'rep' + (l.v === 'B' ? ' b' : '') : null, onclick: () => { if (!String(getSelection())) jouer(k); } }, l.t)); });
  suivi.addEventListener('wheel', () => { ui.libre = Date.now(); }, { passive: true }); suivi.addEventListener('touchmove', () => { ui.libre = Date.now(); }, { passive: true });
  $('lecteur-corps').replaceChildren(cmd, suivi); maj(true);
}
function maj(ligne) {
  if (P.dodo && Date.now() > P.dodo && P.joue) { P.dodo = P.dodoMin = 0; P.joue = false; P.m?.pause(); noter(true); avis('Minuteur : lecture arrêtée.'); if (P.ui && $('r-dodo')) $('r-dodo').value = '0'; }
  if (!P.id || !P.lignes.length) return mini(); const t = temps(), u = P.ui;
  if (u) {
    if (!u.s.enCours()) u.s.mettre(t / P.total); u.s.setAttribute('aria-valuenow', Math.round(t / P.total * 100)); u.s.setAttribute('aria-valuetext', `${horloge(t)} sur ${horloge(P.total)}`);
    u.t.textContent = horloge(t); u.r.textContent = '−' + horloge(P.total - t);
    if (u.j !== P.joue) { u.j = P.joue; u.b.replaceChildren(ico(P.joue ? 'pause' : 'play')); u.b.setAttribute('aria-label', P.joue ? 'Pause' : 'Lecture'); }
    if (ligne) {
      const l = P.lignes[P.i]; u.chap.textContent = `${l.c + 1}. ${P.ep.chapitres[l.c].titre}`; u.p.forEach((p, k) => p.classList.toggle('la', k === P.i));
      const bo = u.p[P.i]?.parentNode; if (bo && matchMedia('(min-width:821px)').matches && Date.now() - (u.libre || 0) > 6000) bo.scrollTo({ top: u.p[P.i].offsetTop - bo.offsetTop - bo.clientHeight * .3, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  if (ligne) medias(); mini();
}
let miniEtat = '';
function mini() {
  const m = $('mini'), on = !!P.id; m.hidden = !on; document.body.classList.toggle('mini', on); if (!on) { miniEtat = ''; return; }
  const l = P.lignes[P.i], cle = [P.id, P.joue, l?.c].join(); if (cle === miniEtat) return; miniEtat = cle; m.className = theme(P.ep);
  m.replaceChildren(h('button', { class: 'ouvrir', type: 'button', onclick: () => { lecteur(); $('lecteur').showModal(); maj(true); } }, h('b', {}, P.ep.titre), h('span', {}, P.ep.chapitres[l.c].titre)), h('button', { class: 'rond', type: 'button', 'aria-label': P.joue ? 'Pause' : 'Lecture', onclick: basculer }, ico(P.joue ? 'pause' : 'play')), h('button', { class: 'sans', type: 'button', 'aria-label': 'Fermer la lecture', onclick: () => { fermerLecture(); dessiner(); } }, ico('x')));
}
setInterval(() => { if (P.joue && P.dodo) maj(); }, 1000);

/* ---------- progression ---------- */
let noteT = 0, noteF = Promise.resolve();
function noter(force, fini) {
  if (!P.id || !P.lignes.length || (!force && Date.now() - noteT < 15000)) return; noteT = Date.now();
  const l = P.lignes[P.i], v = { c: l.c, p: l.p, t: Math.round(fini ? P.total : temps()), d: Math.round(P.total), fini: !!fini, le: new Date().toISOString() }, id = P.id; S.prog.set(id, v);
  if (db && uid) noteF = noteF.then(() => db.doc(`data/users/${uid}/${id}`).set(v)).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden && P.joue) noter(true); });

/* ---------- démarrage ---------- */
$('ouvrir-ajout').onclick = () => ajouter(); $('fichier').onchange = e => { const L = [...e.target.files]; e.target.value = ''; if (LOCAL) importer(L); else recevoir(L[0]); };
async function importer(L) {
  let n = 0; const refus = [];
  for (const f of L) try { await LOCAL.importer(f); n++; } catch (e) { refus.push(e?.m || `« ${f.name} » n'a pas pu être ajouté.`); }
  if (n) LOCAL.place().then(p => { $('place').textContent = p; });
  const ok = n > 1 ? `${n} podcasts ajoutés, écoutables sans réseau.` : n ? 'Podcast ajouté, écoutable sans réseau.' : '';
  if (ok || refus.length) avis([ok, ...refus].filter(Boolean).join(' '), refus.length ? 9000 : undefined);
}
$('cherche').oninput = e => { S.q = e.target.value; liste(); };
$('ajout').addEventListener('close', () => A.ctl?.abort()); $('lecteur').addEventListener('close', () => { P.ui = null; dessiner(); });
const route = () => { S.vue = (location.hash.match(/^#e-([a-z0-9-]+)$/i) || [])[1] || ''; dessiner(); scrollTo(0, 0); };
addEventListener('hashchange', route);
document.addEventListener('dragover', e => e.preventDefault()); document.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f && LOCAL) importer([...e.dataTransfer.files]); else if (f && !$('ajout').open) { ajouter(); recevoir(f); } });

if (LOCAL) { const c = $('menage'); c.checked = regl.menage; c.onchange = () => { regl.menage = c.checked; garderRegl(); }; LOCAL.place().then(p => { $('place').textContent = p; }); }
function proposer(ins, e) {
  const z = $('installer'), la = e === 'installed'; z.hidden = false;
  z.replaceChildren(h('div', { class: 'note', style: 'border-color:var(--ink);margin-top:24px' }, h('p', {}, h('b', {}, la ? 'Bolus est installé sur ce Mac. ' : 'Installe Bolus sur ce Mac. '), la ? "Ouvre l'application pour créer les voix naturelles." : "Il aura sa propre fenêtre et son icône, et créera lui-même les voix naturelles."), (!la || ins.open) && h('button', { class: 'plein', type: 'button', id: 'installer-bouton', onclick: async () => { const r = await ins[la ? 'open' : 'request']().catch(() => 'failed'); if (r === 'installed') proposer(ins, r); else if (r === 'failed' || r === 'unavailable') avis("L'installation n'a pas abouti. Dans Claude, ouvre le menu de cette page puis « Installer comme application ».", 9000); } }, la ? 'Ouvrir Bolus' : 'Installer Bolus')));
}
async function demarrer(d) {
  if (d?.q) { S.q = $('cherche').value = d.q; } route();
  const cap = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  cap('sample').then(x => { sample = x; dessiner(); }); cap('downloads').then(x => { downloads = x; dessiner(); }); cap('tts').then(x => { tts = x; if (x) C.brancher(); });
  if (!LOCAL) cap('desktop').then(async d => { if (MAC.brancher?.(d)) return dessiner(); const e = await d?.install?.state().catch(() => ''); if (e === 'available' || e === 'installed') proposer(d.install, e); });
  const [b, u] = await Promise.all([cap('db'), cap('user')]); db = b; uid = await u?.id?.() || null;
  if (!db) { S.erreur = 'Ouvre cette page dans Claude, avec ton compte, pour retrouver tes épisodes.'; return dessiner(); }
  const tard = setTimeout(() => { if (!S.pret) { S.erreur = 'Les épisodes ne répondent pas encore. La page réessaie toute seule.'; dessiner(); } }, 10000);
  db.collection('episodes').onSnapshot(s => {
    if (s.empty && s.metadata.fromCache) return; clearTimeout(tard); S.erreur = ''; S.pret = true;
    S.eps = new Map(s.docs.map(x => [x.id, { ...clone(x.data()), id: x.id }])); if (!$('lecteur').open) dessiner();
  }, () => { clearTimeout(tard); S.erreur = "La connexion à la bibliothèque a été coupée. Recharge la page."; dessiner(); });
  if (uid) db.collection('data/users/' + uid).onSnapshot(s => { s.docs.forEach(x => { if (x.id !== P.id) S.prog.set(x.id, x.data()); }); if (!$('lecteur').open) dessiner(); }, () => {});
}
window.claude?.hot?.snapshot?.(() => ({ q: S.q }));
if (window.claude?.hot?.ready) window.claude.hot.ready(demarrer); else demarrer(window.claude?.hot?.data);
}
